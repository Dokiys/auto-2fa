<script setup lang="ts">
import { t, preference, setLanguage } from "../../lib/ui";
import type { Preference } from "../../lib/language";
import { ref, computed, onMounted, onBeforeUnmount } from "vue";
import { accounts, change } from "../../lib/store";
import { type Account, parse, validate, serialize } from "../../lib/otp";
import { requestSites, syncSites, patterns } from "../../lib/sites";
import SiteAccess from "../../components/SiteAccess.vue";
import AccountList from "../../components/AccountList.vue";
import Backup from "./Backup.vue";
import type { MessageKey } from "../../lib/messages";
import Scanner from "./Scanner.vue";
const rows = ref<Account[]>([]),
  draft = ref<Account[]>([]),
  raw = ref(""),
  msg = ref(""),
  query = ref(""),
  suggest = ref(""),
  edit = ref(false);
const list = computed(() =>
  rows.value.filter((a) =>
    [a.issuer, a.name, ...a.sites]
      .join(" ")
      .toLowerCase()
      .includes(query.value.toLowerCase()),
  ),
);
async function languageChanged(event: Event) {
  const el = event.target as HTMLSelectElement;
  try {
    await setLanguage(el.value as Preference);
    msg.value = "";
  } catch {
    el.value = preference.value;
    msg.value = t("languageFailed");
  }
}
async function refresh() {
  rows.value = await accounts();
}
function renderRoute() {
  if (!location.hash.startsWith("#edit=")) {
    if (edit.value) {
      draft.value = [];
      edit.value = false;
    }
    return;
  }
  const item = rows.value.find((a) => a.id === location.hash.slice(6));
  if (item) begin(item);
  else {
    history.replaceState(null, "", location.pathname);
    draft.value = [];
    edit.value = false;
    msg.value = t("missing");
  }
}
function openEditor(a: Account) {
  history.pushState({ editor: true }, "", "#edit=" + encodeURIComponent(a.id));
  begin(a);
}
function onFocus() {
  if (!draft.value.length && !document.querySelector("dialog[open]"))
    void refresh().catch(() => {
      msg.value = t("readFailed");
    });
}
onBeforeUnmount(() => {
  window.removeEventListener("popstate", renderRoute);
  window.removeEventListener("focus", onFocus);
});
onMounted(async () => {
  if (location.hash.startsWith("#add=")) {
    try {
      suggest.value = decodeURIComponent(location.hash.slice(5));
    } catch {
      suggest.value = "";
    }
  }
  try {
    await refresh();
    window.addEventListener("popstate", renderRoute);
    window.addEventListener("focus", onFocus);
    if (location.hash.startsWith("#edit=") && !history.state?.editor) {
      // Leave a list entry behind a direct link opened from the toolbar.
      const hash = location.hash;
      history.replaceState(null, "", location.pathname);
      history.pushState({ editor: true }, "", hash);
    }
    renderRoute();
  } catch {
    msg.value = t("readFailed");
  }
});
function closeEditor() {
  draft.value = [];
  edit.value = false;
  if (location.hash.startsWith("#edit=")) history.back();
}
function begin(a?: Account) {
  raw.value = "";
  edit.value = !!a;
  draft.value = [
    a
      ? { ...a, sites: [...a.sites] }
      : {
          id: crypto.randomUUID(),
          issuer: "",
          name: "",
          secret: "",
          algorithm: "SHA1",
          digits: 6,
          period: 30,
          sites: [],
        },
  ];
  msg.value = "";
  window.scrollTo(0, 0);
}
// Bound both the decoded input and the number of full editor forms rendered.
const maxBytes = 4 * 1024 * 1024;
const maxAccounts = 1000;
function preview(s: string) {
  if (s.length > maxBytes || new Blob([s]).size > maxBytes) {
    msg.value = t("oversized");
    return;
  }
  const batch: Account[] = [];
  let number = 0;
  for (const match of s.matchAll(/[^\r\n]*(?:\r\n?|\n|$)/g)) {
    number++;
    const line = match[0].trim();
    if (!line) continue;
    if (batch.length === maxAccounts) {
      msg.value = t("oversized");
      return;
    }
    try {
      batch.push(parse(line));
    } catch {
      msg.value = t("invalidLine", number);
      return;
    }
  }
  if (!batch.length) {
    msg.value = t("needUri");
    return;
  }
  edit.value = false;
  draft.value = batch;
  raw.value = "";
  msg.value = "";
  window.scrollTo(0, 0);
}
function recommendation(a: Account) {
  const known: Record<string, string> = {
    github: "https://github.com",
    gitlab: "https://gitlab.com",
    google: "https://accounts.google.com",
  };
  const key = a.issuer.toLowerCase();
  return suggest.value || (Object.hasOwn(known, key) ? known[key]! : "");
}
async function importQR(value: string) {
  let account: Account;
  try {
    account = parse(value);
  } catch {
    msg.value = t("invalidQR");
    return;
  }
  let duplicate = false;
  try {
    await change((all) => {
      duplicate = all.some((a) => serialize(a) === serialize(account));
      return duplicate ? all : [...all, account];
    });
    query.value = "";
    await refresh();
    await syncSites();
    msg.value = duplicate ? t("duplicate") : t("qrAdded", account.name);
    window.scrollTo(0, 0);
  } catch {
    msg.value = t("qrSaveFailed");
  }
}
async function save() {
  try {
    const incoming = draft.value.map((a) =>
      validate({ ...a, sites: a.sites.filter(Boolean) }),
    );
    if (!(await requestSites(incoming))) {
      msg.value = t("permissionMissing");
      return;
    }
    let added = 0;
    await change((all) => {
      if (edit.value) {
        if (!all.some((a) => a.id === incoming[0]!.id)) throw Error();
        return all.map((a) => (a.id === incoming[0]!.id ? incoming[0]! : a));
      }
      const seen = new Set(all.map(serialize));
      for (const a of incoming) {
        const key = serialize(a);
        if (seen.has(key)) continue;
        seen.add(key);
        all.push(a);
        added++;
      }
      return all;
    });
    msg.value = edit.value
      ? t("saved")
      : t(
          incoming.length - added === 1 ? "importedOneSkipped" : "imported",
          added,
          incoming.length - added,
        );
    closeEditor();
    query.value = "";
    await syncSites(patterns([...rows.value, ...incoming]));
    await refresh();
    if (incoming.some((a) => a.sites.length))
      msg.value += " " + t("sitesSaved");
  } catch {
    msg.value = t("saveFailed");
  }
}
async function removeAccount() {
  const a = rows.value.find((row) => row.id === draft.value[0]?.id);
  if (!a || !edit.value) return;
  if (!confirm(t("confirmDelete", a.name))) return;
  try {
    await change((all) => all.filter((row) => row.id !== a.id));
    closeEditor();
    await syncSites(patterns([a]));
    await refresh();
    msg.value = t("deleted");
  } catch {
    msg.value = t("deleteFailed");
  }
}
async function backupResult(message: MessageKey) {
  msg.value = t(message);
  if (message === "backupChanged") {
    try {
      await refresh();
    } catch {
      msg.value = t("readFailed");
    }
  }
}
async function read(e: Event) {
  const el = e.target as HTMLInputElement;
  const file = el.files?.[0];
  el.value = "";
  if (!file) return;
  if (file.size > maxBytes) {
    msg.value = t("oversized");
    return;
  }
  try {
    preview(
      new TextDecoder("utf-8", { fatal: true }).decode(
        await file.arrayBuffer(),
      ),
    );
  } catch {
    msg.value = t("readBackupFailed");
  }
}
</script>
<template>
  <main class="max-w-[840px] mx-auto p-6">
    <header>
      <h1>Auto 2FA</h1>
      <label class="row">
        <span class="sr-only">{{ t("language") }}</span>
        <select
          id="language"
          :value="preference"
          @change="languageChanged"
          :aria-label="t('language')"
          class="m-0! w-auto! py-[7px]!"
        >
          <option value="auto">{{ t("auto") }}</option>
          <option value="en" lang="en">English</option>
          <option value="zh-CN" lang="zh-CN">简体中文</option>
        </select>
      </label>
      <Backup v-if="!draft.length" :rows="rows" @result="backupResult" />
      <button v-if="!draft.length" class="primary" @click="begin()">
        ＋ {{ t("manual") }}
      </button>
    </header>
    <div v-if="msg" class="notice" role="status" @click="msg = ''">
      {{ msg }}
    </div>
    <form autocomplete="off" v-if="draft.length" @submit.prevent="save">
      <h2>
        {{ edit ? t("editAccount") : t("importTitle", draft.length) }}
      </h2>
      <section v-for="a in draft" :key="a.id" class="card">
        <div class="grid sm:grid-cols-2 gap-3">
          <label
            >{{ t("issuer")
            }}<input v-model.trim="a.issuer" placeholder="GitHub" /></label
          ><label
            >{{ t("account") }}<input v-model.trim="a.name" required
          /></label>
        </div>
        <label
          >{{ t("secret")
          }}<input
            type="password"
            autocomplete="new-password"
            spellcheck="false"
            autocapitalize="off"
            translate="no"
            v-model.trim="a.secret"
            required
        /></label>
        <label
          >{{ t("sites") }}
          <input
            placeholder="https://github.com"
            :value="a.sites.join(' ')"
            @input="
              a.sites = ($event.target as HTMLInputElement).value.split(/\s+/)
            "
        /></label>
        <button
          type="button"
          v-if="recommendation(a) && !a.sites.includes(recommendation(a))"
          @click="a.sites.push(recommendation(a))"
        >
          ＋ {{ recommendation(a) }}
        </button>
        <p class="my-2">{{ t("siteHelp") }}</p>
        <details>
          <summary class="cursor-pointer">{{ t("advanced") }}</summary>
          <div class="grid grid-cols-3 gap-3 mt-2">
            <label
              >{{ t("algorithm")
              }}<select v-model="a.algorithm">
                <option>SHA1</option>
                <option>SHA256</option>
                <option>SHA512</option>
              </select></label
            >
            <label
              >{{ t("digits")
              }}<select v-model.number="a.digits">
                <option>6</option>
                <option>7</option>
                <option>8</option>
              </select></label
            >
            <label
              >{{ t("period")
              }}<input
                type="number"
                v-model.number="a.period"
                min="1"
                max="86400"
                required
            /></label>
          </div>
        </details>
      </section>
      <div class="row">
        <button class="primary">{{ t("save") }}</button><button
          type="button"
          @click="
            closeEditor();
            msg = '';
          "
        >
          {{ t("cancel") }}
        </button>
        <button
          v-if="edit"
          class="ml-auto text-red-800! border-red-200!"
          type="button"
          @click="removeAccount"
        >
          {{ t("deleteAccount") }}
        </button>
      </div>
    </form>
    <div v-if="!draft.length">
      <section class="card">
        <h2>{{ t("importHeading") }}</h2>
        <textarea
          v-model="raw"
          rows="3"
          spellcheck="false"
          autocapitalize="off"
          autocorrect="off"
          autocomplete="off"
          translate="no"
          :placeholder="t('paste')"
          :aria-label="t('paste')"
        ></textarea>
        <div class="row">
          <button class="primary" @click="preview(raw)">
            {{ t("preview") }}</button><label class="btn"
            >{{ t("openBackup")
            }}<input type="file" style="display: none" @change="read"
          /></label>
        </div>
        <Scanner
          @site="suggest = $event"
          @result="importQR"
          @error="msg = $event"
        />
        <p>
          {{ t("localNotice") }}
        </p>
      </section>
      <SiteAccess :rows="rows" />
      <h2 class="mt-6">{{ t("localAccounts", rows.length) }}</h2>
      <input v-if="rows.length" v-model="query" :placeholder="t('search')" />
      <p v-if="rows.length > 1">
        {{ query ? t("clearSearch") : t("reorder") }}
      </p>
      <AccountList
        v-model="rows"
        :items="list"
        @edit="openEditor"
        :disabled="!!query"
        @error="msg = $event"
        v-slot="{ account: a }"
      >
        <div class="flex-1 min-w-0 pr-9">
          <b>{{ a.issuer }} {{ a.name }}</b>
          <p>{{ a.sites.join(" · ") || t("unlinked") }}</p>
        </div>
      </AccountList>
    </div>
  </main>
</template>
