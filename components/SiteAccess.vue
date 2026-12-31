<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import type { Account } from "../lib/otp";
import { allHttps, grants, patterns, syncSites } from "../lib/sites";
import { t } from "../lib/ui";
import type { MessageKey } from "../lib/messages";

const props = defineProps<{ rows: Account[]; compact?: boolean }>();
const current = ref<string[]>();
const busy = ref(false);
const status = ref<MessageKey>();
const global = computed(() => current.value?.includes(allHttps));
const unlinked = computed(() => props.rows.some((a) => !a.sites.length));
const missing = computed(() =>
  !current.value || global.value
    ? []
    : patterns(props.rows).filter((p) => !current.value!.includes(p)),
);

async function refresh() {
  try {
    current.value = await grants();
  } catch {
    current.value = undefined;
    status.value = "accessError";
  }
}
function permissionChanged() {
  if (!busy.value) status.value = undefined;
  void refresh();
}
onMounted(() => {
  chrome.permissions.onAdded.addListener(permissionChanged);
  chrome.permissions.onRemoved.addListener(permissionChanged);
  void refresh();
});
onBeforeUnmount(() => {
  chrome.permissions.onAdded.removeListener(permissionChanged);
  chrome.permissions.onRemoved.removeListener(permissionChanged);
});
async function update(action: "enable" | "disable" | "restore") {
  if (busy.value) return;
  busy.value = true;
  status.value = undefined;
  try {
    // Keep requests directly in the click gesture. Never request access on a
    // permission event, refresh, or when turning discovery off.
    const ok =
      action === "disable"
        ? await chrome.permissions.remove({ origins: [allHttps] })
        : await chrome.permissions.request({
            origins: action === "restore" ? [...missing.value] : [allHttps],
          });
    if (!ok) {
      status.value = action === "enable" ? "denied" : "accessError";
      return;
    }
    await syncSites();
    status.value =
      action === "enable"
        ? "enabled"
        : action === "disable"
          ? "disabled"
          : "restored";
  } catch {
    status.value = "accessError";
  } finally {
    await refresh();
    busy.value = false;
  }
}
</script>
<template>
  <section
    v-if="status || (current && (global || unlinked || missing.length))"
    class="card access"
    :aria-label="t('siteAccess')"
  >
    <div v-if="global" class="row justify-between">
      <p class="flex-1 min-w-32">
        {{ t(compact ? "globalOn" : "disableHelp") }}
      </p>
      <button
        :disabled="busy"
        @click="update('disable')"
        :aria-label="t('disable')"
      >
        {{ t(compact ? "off" : "disable") }}
      </button>
    </div>
    <div v-else-if="current && unlinked" class="row justify-between">
      <p class="flex-1 min-w-56">{{ t("enableHelp") }}</p>
      <button :disabled="busy" @click="update('enable')">
        {{ t("enable") }}
      </button>
    </div>
    <div v-if="missing.length" class="mt-2">
      <p>{{ t("restoreHelp") }}</p>
      <ul class="text-sm my-2 max-h-24 overflow-auto">
        <li v-for="item in missing" :key="item">{{ item.slice(0, -2) }}</li>
      </ul>
      <button :disabled="busy" @click="update('restore')">
        {{ t("restore") }}
      </button>
    </div>
    <p v-if="status" role="status" class="mt-2">{{ t(status) }}</p>
  </section>
</template>
<style scoped>
.access {
  padding: 12px 14px;
}
</style>
