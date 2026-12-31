<script setup lang="ts">
import { ref } from "vue";
import { type Account, serialize } from "../../lib/otp";
import { accounts } from "../../lib/store";
import { t } from "../../lib/ui";
import type { MessageKey } from "../../lib/messages";

const props = defineProps<{ rows: Account[] }>();
const emit = defineEmits<{ result: [message: MessageKey] }>();
const dialog = ref<HTMLDialogElement>();
const accepted = ref(false),
  busy = ref(false),
  count = ref(0);
let snapshot: Account[] = [];

type PickerWindow = Window & {
  showSaveFilePicker?: (options: {
    suggestedName: string;
    types: { description: string; accept: Record<string, string[]> }[];
  }) => Promise<FileSystemFileHandle>;
};
const pickerWindow: PickerWindow = window;
const canChoose = typeof pickerWindow.showSaveFilePicker === "function";
function open() {
  if (!props.rows.length || busy.value) return;
  snapshot = [...props.rows];
  count.value = snapshot.length;
  accepted.value = false;
  dialog.value?.showModal();
}
function reset() {
  snapshot = [];
  accepted.value = false;
}
function unchanged(latest: Account[]) {
  return (
    latest.length === snapshot.length &&
    latest.every((a, i) => {
      const b = snapshot[i]!;
      return (
        a.id === b.id &&
        a.name === b.name &&
        a.issuer === b.issuer &&
        a.secret === b.secret &&
        a.algorithm === b.algorithm &&
        a.digits === b.digits &&
        a.period === b.period
      );
    })
  );
}
async function save() {
  if (!dialog.value?.open || !accepted.value || busy.value || !snapshot.length)
    return;
  busy.value = true;
  const suggestedName =
    "auto-2fa-plaintext-" + new Date().toISOString().slice(0, 10) + ".txt";
  try {
    // Pick the destination before assembling any plaintext. Dismissing a picker
    // or encountering a write error must never fall through to a download.
    const handle = canChoose
      ? await pickerWindow.showSaveFilePicker!({
          suggestedName,
          types: [
            {
              description: t("backupType"),
              accept: { "text/plain": [".txt"] },
            },
          ],
        })
      : undefined;
    const latest = await accounts();
    if (!unchanged(latest)) {
      emit("result", "backupChanged");
      return;
    }
    const data = latest.map(serialize).join("\n") + "\n";
    if (handle) {
      const stream = await handle.createWritable();
      try {
        await stream.write(data);
        await stream.close();
      } catch (error) {
        await stream.abort().catch(() => {});
        throw error;
      }
      emit("result", "backupSaved");
    } else {
      // For browsers without the picker, the dialog warns about Downloads.
      const link = document.createElement("a");
      const url = URL.createObjectURL(
        new Blob([data], { type: "text/plain;charset=utf-8" }),
      );
      try {
        link.href = url;
        link.download = suggestedName;
        link.click();
        emit("result", "backupStarted");
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    }
  } catch (error) {
    if (!(error instanceof DOMException && error.name === "AbortError"))
      emit("result", "backupFailed");
  } finally {
    busy.value = false;
    reset();
    dialog.value?.close();
  }
}
</script>
<template>
  <button :disabled="!rows.length || busy" @click="open">
    {{ t("backup") }}
  </button>
  <dialog
    ref="dialog"
    aria-labelledby="export-title"
    aria-describedby="export-risk"
    @cancel="busy && $event.preventDefault()"
    @close="reset"
  >
    <h2 id="export-title">{{ t("backupTitle") }}</h2>
    <p id="export-risk" class="risk">
      {{ t(count === 1 ? "backupOne" : "backupWarning", count) }}
    </p>
    <p class="my-3">
      {{ t(canChoose ? "backupLocation" : "backupDownloads") }}
    </p>
    <p>{{ t("backupExcludes") }}</p>
    <label class="flex items-start gap-2 my-5 cursor-pointer">
      <input type="checkbox" v-model="accepted" :disabled="busy" />
      {{ t("backupAccept") }}
    </label>
    <div class="row justify-end">
      <button autofocus :disabled="busy" @click="dialog?.close()">
        {{ t("cancel") }}
      </button>
      <button class="export" :disabled="!accepted || busy" @click="save">
        {{ t("backupConfirm") }}
      </button>
    </div>
  </dialog>
</template>
<style scoped>
dialog {
  margin: auto;
  padding: 22px;
  max-width: min(430px, calc(100vw - 32px));
  border: 0;
  border-radius: 16px;
  color: inherit;
}
dialog::backdrop {
  background: rgb(11 28 39 / 55%);
}
input[type="checkbox"] {
  flex: none;
  width: 16px;
  height: 16px;
  accent-color: #096951;
  margin: 3px 1px;
}
.risk {
  padding: 12px;
  color: #823f1b;
  background: #fff4df;
  border-radius: 9px;
  font-weight: 550;
}
.export {
  background: #a23025;
  border-color: #a23025;
  color: #fff;
}
.export:not(:disabled):hover {
  background: #84231a;
}
</style>
