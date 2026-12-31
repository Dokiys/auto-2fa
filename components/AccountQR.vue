<script setup lang="ts">
import { t } from "../lib/ui";
import { ref, nextTick, onMounted, onBeforeUnmount } from "vue";
import QRCode from "qrcode";
import { serialize, type Account } from "../lib/otp";

const dialog = ref<HTMLDialogElement>();
const canvas = ref<HTMLCanvasElement>();
const label = ref("");
const failed = ref(false);
function clear() {
  if (canvas.value) canvas.value.width = 0;
  label.value = "";
}
async function open(account: Account) {
  failed.value = false;
  label.value = [account.issuer, account.name].filter(Boolean).join(" · ");
  await nextTick();
  const target = canvas.value;
  if (!target || !dialog.value) return;
  try {
    const uri = serialize(account).replaceAll("+", "%20");
    await QRCode.toCanvas(target, uri, {
      width: 272,
      margin: 4,
      errorCorrectionLevel: "M",
    });
  } catch {
    failed.value = true;
  }
  dialog.value?.showModal();
}
// Consume Escape before Chrome handles it as a request to close the toolbar.
let dismissing = false;
function escape(event: KeyboardEvent) {
  if (event.key !== "Escape") return;
  if (
    !dialog.value?.open &&
    !(dismissing && (event.repeat || event.type === "keyup"))
  )
    return;
  event.preventDefault();
  event.stopImmediatePropagation();
  dismissing = event.type === "keydown";
  if (dismissing) dialog.value?.close();
}
onMounted(() => {
  window.addEventListener("keydown", escape, true);
  window.addEventListener("keyup", escape, true);
});
onBeforeUnmount(() => {
  window.removeEventListener("keydown", escape, true);
  window.removeEventListener("keyup", escape, true);
  clear();
});
defineExpose({ open });
</script>
<template>
  <dialog
    ref="dialog"
    aria-labelledby="qr-heading"
    @close="clear"
    @click.self="dialog?.close()"
  >
    <section>
      <div class="row justify-between">
        <h2 id="qr-heading" class="mb-0!">{{ t("qrHeading") }}</h2>
        <button
          type="button"
          :aria-label="t('closeQR')"
          @click="dialog?.close()"
        >
          ✕
        </button>
      </div>
      <p class="mt-2 break-all">{{ label }}</p>
      <p v-if="failed" class="notice">{{ t("qrFailed") }}</p>
      <template v-else>
        <canvas v-if="label" ref="canvas" :aria-label="t('qrCanvas')"></canvas>
        <p class="text-amber-900! bg-amber-50 p-3 rounded-lg">
          {{ t("qrWarning") }}
        </p>
      </template>
    </section>
  </dialog>
</template>
<style scoped>
dialog {
  position: fixed;
  inset: 0;
  margin: auto;
  border: 0;
  padding: 0;
  border-radius: 18px;
  width: min(316px, calc(100vw - 24px));
  max-height: calc(100vh - 20px);
  color: #172f3b;
  background: #fff;
  box-shadow: 0 16px 48px #101d3340;
}
dialog::backdrop {
  background: rgb(11 28 39 / 55%);
}
section {
  padding: 16px 19px 18px;
}
button {
  padding: 4px 9px;
}
canvas {
  display: block;
  max-width: 100%;
  margin: 6px auto;
  image-rendering: pixelated;
}
</style>
