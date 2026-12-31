<script setup lang="ts">
import { ref, computed, onMounted } from "vue";
import { accounts, change } from "../../lib/store";
import { type Account, parse, validate, serialize } from "../../lib/otp";
import { requestSites, syncSites } from "../../lib/sites";
import AccountList from "../../components/AccountList.vue";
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
    msg.value = "该账号已不存在。";
  }
}
function openEditor(a: Account) {
  history.pushState({ editor: true }, "", "#edit=" + encodeURIComponent(a.id));
  begin(a);
}
onMounted(async () => {
  if (location.hash.startsWith("#add="))
    suggest.value = decodeURIComponent(location.hash.slice(5));
  try {
    await refresh();
    window.addEventListener("popstate", renderRoute);
    if (location.hash.startsWith("#edit=") && !history.state?.editor) {
      // Leave a list entry behind a direct link opened from the toolbar.
      const hash = location.hash;
      history.replaceState(null, "", location.pathname);
      history.pushState({ editor: true }, "", hash);
    }
    renderRoute();
  } catch {
    msg.value = "无法读取本地存储。";
  }
});
function closeEditor() {
  draft.value = [];
  edit.value = false;
  if (location.hash.startsWith("#edit=")) history.back();
}
function begin(a?: Account) {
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
function preview(s: string) {
  const lines = s
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) {
    msg.value = "请先输入 OTPAuth URI。";
    return;
  }
  const batch: Account[] = [];
  for (const [i, line] of lines.entries()) {
    try {
      batch.push(parse(line));
    } catch {
      msg.value = "第 " + (i + 1) + " 条记录无效，请检查 TOTP 地址及密钥。";
      return;
    }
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
  return suggest.value || known[a.issuer.toLowerCase()] || "";
}
async function importQR(value: string) {
  let account: Account;
  try {
    account = parse(value);
  } catch {
    msg.value = "二维码中的 TOTP 记录无效。";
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
    msg.value = duplicate
      ? "账号已存在，未重复添加。"
      : "已添加 " +
        account.name +
        "。开启新网站识别后，在验证码框选中账号即可绑定。";
    window.scrollTo(0, 0);
  } catch {
    msg.value = "二维码保存失败，请检查本地存储。";
  }
}
async function save() {
  try {
    const incoming = draft.value.map((a) =>
      validate({ ...a, sites: a.sites.filter(Boolean) }),
    );
    if (!(await requestSites(incoming))) {
      msg.value = "未获网站授权，请授权或清空绑定后再保存。";
      return;
    }
    let added = 0;
    await change((all) => {
      if (edit.value) {
        if (!all.some((a) => a.id === incoming[0]!.id)) throw Error();
        return all.map((a) => (a.id === incoming[0]!.id ? incoming[0]! : a));
      }
      for (const a of incoming) {
        if (all.some((b) => serialize(a) === serialize(b))) continue;
        all.push(a);
        added++;
      }
      return all;
    });
    msg.value = edit.value
      ? "已保存"
      : "已导入 " +
        added +
        " 个账号，跳过 " +
        (incoming.length - added) +
        " 个重复项。";
    closeEditor();
    query.value = "";
    await refresh();
    await syncSites(rows.value);
    if (incoming.some((a) => a.sites.length)) msg.value += " 已更新网站绑定。";
  } catch {
    msg.value =
      "保存失败，请检查名称、Base32 密钥、周期和网站地址（仅 HTTPS，不含路径）。";
  }
}
async function removeAccount() {
  const a = rows.value.find((row) => row.id === draft.value[0]?.id);
  if (!a || !edit.value) return;
  if (!confirm("删除 " + a.name + "？请确保你已备份密钥。")) return;
  try {
    await change((all) => all.filter((row) => row.id !== a.id));
    closeEditor();
    await refresh();
    await syncSites(rows.value);
    msg.value = "已删除";
  } catch {
    msg.value = "删除失败。";
  }
}
async function backup() {
  if (
    !confirm(
      "标准备份包含全部明文密钥，持有文件的人可以生成验证码。请妥善保管。备份不包含网站绑定，恢复后需重新设置。",
    )
  )
    return;
  const data = (await accounts()).map(serialize).join("\n") + "\n";
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([data], { type: "text/plain" }));
  link.download = "auto-2fa-" + new Date().toISOString().slice(0, 10) + ".txt";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
async function read(e: Event) {
  const el = e.target as HTMLInputElement;
  if (el.files?.length) preview(await el.files[0]!.text());
  el.value = "";
}
</script>
<template>
  <main class="max-w-[840px] mx-auto p-6">
    <header>
      <h1>Auto 2FA</h1>
      <button v-if="!draft.length" :disabled="!rows.length" @click="backup">
        导出标准备份</button
      ><button v-if="!draft.length" class="primary" @click="begin()">
        ＋ 手动添加
      </button>
    </header>
    <div v-if="msg" class="notice" role="status" @click="msg = ''">
      {{ msg }}
    </div>
    <form v-if="draft.length" @submit.prevent="save">
      <h2>
        {{ edit ? "编辑账号" : "确认添加 · " + draft.length + " 个账号" }}
      </h2>
      <section v-for="a in draft" :key="a.id" class="card">
        <div class="grid sm:grid-cols-2 gap-3">
          <label
            >服务商<input v-model.trim="a.issuer" placeholder="GitHub" /></label
          ><label>账号<input v-model.trim="a.name" required /></label>
        </div>
        <label
          >Base32 密钥<input
            type="password"
            autocomplete="new-password"
            v-model.trim="a.secret"
            required
        /></label>
        <label
          >绑定网站（多个地址用空格隔开）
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
        <p class="my-2">请核对网站后再绑定。留空时仅可在插件内查看和复制。</p>
        <details>
          <summary class="cursor-pointer">高级设置</summary>
          <div class="grid grid-cols-3 gap-3 mt-2">
            <label
              >算法<select v-model="a.algorithm">
                <option>SHA1</option>
                <option>SHA256</option>
                <option>SHA512</option>
              </select></label
            >
            <label
              >位数<select v-model.number="a.digits">
                <option>6</option>
                <option>7</option>
                <option>8</option>
              </select></label
            >
            <label
              >周期（秒）<input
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
        <button class="primary">保存</button
        ><button
          type="button"
          @click="
            closeEditor();
            msg = '';
          "
        >
          取消
        </button>
        <button
          v-if="edit"
          class="ml-auto text-red-800! border-red-200!"
          type="button"
          @click="removeAccount"
        >
          删除账号
        </button>
      </div>
    </form>
    <div v-if="!draft.length">
      <section class="card">
        <h2>添加账号或恢复标准备份</h2>
        <textarea
          v-model="raw"
          rows="3"
          spellcheck="false"
          placeholder="粘贴 otpauth://totp/…，每行一条"
        ></textarea>
        <div class="row">
          <button class="primary" @click="preview(raw)">预览导入</button
          ><label class="btn"
            >打开标准备份<input
              type="file"
              style="display: none"
              @change="read"
          /></label>
        </div>
        <Scanner
          @site="suggest = $event"
          @result="importQR"
          @error="msg = $event"
        />
        <p>
          仅在本机处理。没有主密码，使用此 Chrome
          配置的人也能查看验证码。卸载前请备份。
        </p>
      </section>
      <h2 class="mt-6">本地账号 · {{ rows.length }}</h2>
      <input
        v-if="rows.length"
        v-model="query"
        placeholder="搜索账号、服务商或网站"
      />
      <p v-if="rows.length > 1">
        {{
          query ? "清空搜索后可排序" : "拖动账号卡片调整顺序，松开后自动保存。"
        }}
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
          <p>{{ a.sites.join(" · ") || "未绑定网站" }}</p>
        </div>
      </AccountList>
    </div>
  </main>
</template>
