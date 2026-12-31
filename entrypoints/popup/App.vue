<script setup lang="ts">
import { t } from "../../lib/ui";
import { ref, computed, onMounted } from "vue";
import SiteAccess from "../../components/SiteAccess.vue";
import AccountList from "../../components/AccountList.vue";
import { accounts } from "../../lib/store";
import { type Account, code } from "../../lib/otp";
const rows = ref<Account[]>([]),
  codes = ref<Record<string, string>>({}),
  now = ref(0),
  site = ref(""),
  query = ref(""),
  note = ref("");
const filtered = computed(() =>
  rows.value.filter((a) =>
    (a.issuer + " " + a.name).toLowerCase().includes(query.value.toLowerCase()),
  ),
);
let previous = -1;
async function tick() {
  const t = Date.now();
  now.value = t / 1000;
  for (const a of rows.value)
    if (
      !codes.value[a.id] ||
      Math.floor(previous / a.period) !== Math.floor(now.value / a.period)
    )
      codes.value[a.id] = await code(a, t);
  previous = now.value;
}
onMounted(async () => {
  try {
    const [current] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });

    if (current?.url?.startsWith("https://"))
      site.value = new URL(current.url).origin;
    rows.value = await accounts();
    await tick();
    setInterval(tick, 100);
  } catch {
    note.value = t("readFailed");
  }
});
function manage(add = false) {
  chrome.tabs.create({
    url:
      chrome.runtime.getURL("options.html") +
      (add ? "#add=" + encodeURIComponent(site.value) : ""),
  });
}
async function scan() {
  if (
    !(await chrome.runtime
      .sendMessage({ type: "scan", site: site.value })
      .catch(() => false))
  )
    note.value = t("scanFailed");
}
function editAccount(id: string) {
  chrome.tabs.create({
    url:
      chrome.runtime.getURL("options.html") + "#edit=" + encodeURIComponent(id),
  });
}
const toast = ref("");
let dismiss: number | undefined;
async function copy(a: Account) {
  window.clearTimeout(dismiss);
  toast.value = "";
  try {
    await navigator.clipboard.writeText(await code(a));
    toast.value = t("copied");
  } catch {
    toast.value = t("copyFailed");
  }
  window.clearTimeout(dismiss);
  dismiss = window.setTimeout(() => {
    toast.value = "";
  }, 1800);
}
</script>
<template>
  <main class="w-[364px] p-5">
    <header>
      <h1>Auto 2FA</h1>
      <button @click="scan">{{ t("scan") }}</button><button
        class="primary"
        @click="manage(true)"
      >
        ＋ {{ t("add") }}
      </button>
    </header>
    <input v-if="rows.length" v-model="query" :placeholder="t('searchShort')" />
    <p v-if="site && rows.length" class="mb-2 break-all">{{ site }}</p>
    <SiteAccess :rows="rows" compact />
    <div v-if="note" class="notice" role="status">{{ note }}</div>
    <div v-if="!filtered.length" class="card text-center">
      {{ rows.length ? t("noMatches") : t("start") }}
    </div>
    <AccountList
      v-model="rows"
      :items="filtered"
      :disabled="!!query"
      compact
      @edit="editAccount($event.id)"
      @error="note = $event"
      v-slot="{ account: a }"
    >
      <div class="flex-1 min-w-0">
        <button
          class="copy-area"
          :aria-label="t('copyFor', a.name)"
          :title="t('copyTitle')"
          @click="copy(a)"
        ></button>
        <div class="pr-9">
          <b>{{ a.issuer || a.name }}</b><small v-if="a.issuer">
            · {{ a.name }}</small
          >
        </div>
        <div class="font-mono text-[25px] tracking-wider text-emerald-800">
          {{ codes[a.id]?.replace(/(.{3,4})(.{3,4})$/, "$1 $2") }}
        </div>
        <div
          class="h-1 mt-2 rounded-full overflow-hidden bg-slate-100"
          role="progressbar"
          :aria-label="t('remaining')"
          :aria-valuenow="Math.round(100 * (1 - (now % a.period) / a.period))"
        >
          <div
            class="h-full origin-left rounded-full"
            :class="
              (now % a.period) / a.period > 0.83
                ? 'bg-amber-500'
                : 'bg-emerald-600'
            "
            :style="{
              transform: 'scaleX(' + (1 - (now % a.period) / a.period) + ')',
            }"
          ></div>
        </div>
      </div>
    </AccountList>
    <div v-if="toast" role="status" class="copy-toast">{{ toast }}</div>
    <footer class="row justify-between">
      <small>{{
        rows.length === 1 ? t("oneAccount") : t("accountCount", rows.length)
      }}</small><button @click="manage(false)">{{ t("manage") }}</button>
    </footer>
  </main>
</template>

<style scoped>
main:has(dialog[open]) {
  min-height: 465px;
}
.copy-area {
  position: absolute;
  inset: 0;
  width: 100%;
  border: 0;
  border-radius: inherit;
  padding: 0;
  background: transparent;
  z-index: 1;
}
.copy-area:hover {
  border-radius: 15px;
  background: rgb(9 105 81 / 4%);
}
.copy-area:focus-visible {
  outline: 2px solid #096951;
}
.copy-toast {
  position: fixed;
  bottom: 12px;
  left: 50%;
  transform: translateX(-50%);
  background: #172f3b;
  color: white;
  border-radius: 20px;
  padding: 8px 16px;
  white-space: nowrap;
  pointer-events: none;
  z-index: 20;
}
</style>
