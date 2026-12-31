<script setup lang="ts">
import { ref, computed, onMounted } from "vue";
import { allHttps, discoveryEnabled, syncSites } from "../../lib/sites";
import AccountList from "../../components/AccountList.vue";
import { accounts } from "../../lib/store";
import { type Account, code } from "../../lib/otp";
const rows = ref<Account[]>([]),
  codes = ref<Record<string, string>>({}),
  now = ref(0),
  site = ref(""),
  query = ref(""),
  note = ref("");
const discovery = ref(false);
async function enable() {
  try {
    if (!(await chrome.permissions.request({ origins: [allHttps] }))) {
      note.value = "未开启，可在编辑中绑定网站。";
      return;
    }
    await syncSites(await accounts());
    discovery.value = true;
    note.value = "已开启新网站识别。请核对域名后再选择账号。";
  } catch {
    note.value = "无法开启，请检查网站权限。";
  }
}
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
    discovery.value = await discoveryEnabled();
    await tick();
    setInterval(tick, 100);
  } catch {
    note.value = "读取账号失败，请检查扩展存储。";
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
    note.value = "无法截取此页面，请在管理页上传二维码。";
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
    toast.value = "已复制验证码";
  } catch {
    toast.value = "复制失败，请检查剪贴板权限";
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
      <button @click="scan">扫码</button
      ><button class="primary" @click="manage(true)">＋ 添加</button>
    </header>
    <input v-if="rows.length" v-model="query" placeholder="搜索服务商或账号" />
    <p v-if="site && rows.length" class="mb-2 break-all">{{ site }}</p>
    <div v-if="!discovery && rows.some((a) => !a.sites.length)" class="card">
      <button @click="enable">开启新网站识别</button>
      <p class="mt-2">
        允许访问 HTTPS 网站。无匹配时可选择未绑定账号，选中后绑定并填充。
      </p>
    </div>
    <div v-if="note" class="notice" role="status">{{ note }}</div>
    <div v-if="!filtered.length" class="card text-center">
      {{
        rows.length ? "没有匹配的账号" : "添加账号或导入标准备份，开始使用。"
      }}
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
          :aria-label="'复制 ' + a.name + ' 的验证码'"
          title="点击复制验证码"
          @click="copy(a)"
        ></button>
        <div class="pr-9">
          <b>{{ a.issuer || a.name }}</b
          ><small v-if="a.issuer"> · {{ a.name }}</small>
        </div>
        <div class="font-mono text-[25px] tracking-wider text-emerald-800">
          {{ codes[a.id]?.replace(/(.{3,4})(.{3,4})$/, "$1 $2") }}
        </div>
        <div
          class="h-1 mt-2 rounded-full overflow-hidden bg-slate-100"
          role="progressbar"
          aria-label="验证码剩余时间"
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
      <small>共 {{ rows.length }} 个账号</small
      ><button @click="manage(false)">管理与备份</button>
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
