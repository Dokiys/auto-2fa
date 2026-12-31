<script setup lang="ts">
import { t } from "../../lib/ui";
import { ref, onMounted, onUnmounted } from "vue";
import jsQR from "jsqr";
const emit = defineEmits<{
  result: [value: string];
  error: [msg: string];
  site: [site: string];
}>();
const src = ref(""),
  img = ref<HTMLImageElement>(),
  box = ref(""),
  tip = ref("");
let start: [number, number] | undefined;
function scan(x = 0, y = 0, w = 0, h = 0) {
  const image = img.value!;
  const canvas = document.createElement("canvas");
  w = w || image.naturalWidth;
  h = h || image.naturalHeight;
  const scale = Math.min(1, 1800 / Math.max(w, h));
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(image, x, y, w, h, 0, 0, canvas.width, canvas.height);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const qr = jsQR(data.data, data.width, data.height);
  if (!qr?.data.toLowerCase().startsWith("otpauth://totp/")) {
    tip.value = t("qrNotFound");
    return;
  }
  src.value = "";
  tip.value = "";
  emit("result", qr.data);
}
function point(e: PointerEvent): [number, number] {
  const r = img.value!.getBoundingClientRect();
  return [
    Math.max(0, Math.min(e.clientX - r.left, r.width)),
    Math.max(0, Math.min(e.clientY - r.top, r.height)),
  ];
}
function begin(e: PointerEvent) {
  start = point(e);
  img.value!.setPointerCapture(e.pointerId);
}
function move(e: PointerEvent) {
  if (!start) return;
  const [x, y] = point(e),
    [a, b] = start;
  const area: [number, number, number, number] = [
    Math.min(x, a),
    Math.min(y, b),
    Math.abs(x - a),
    Math.abs(y - b),
  ];
  box.value = ["left", "top", "width", "height"]
    .map((p, i) => p + ":" + area[i] + "px")
    .join(";");
  return area;
}
function end(e: PointerEvent) {
  const area = move(e);
  if (!area) return;
  start = undefined;
  box.value = "";
  const k = img.value!.naturalWidth / img.value!.getBoundingClientRect().width;
  if (area[2] > 6 && area[3] > 6)
    scan(area[0] * k, area[1] * k, area[2] * k, area[3] * k);
}
let auto = false;
function file(f?: File) {
  if (!f?.type.startsWith("image/")) return;
  const reader = new FileReader();
  reader.onload = () => {
    auto = true;
    src.value = String(reader.result);
  };
  reader.readAsDataURL(f);
}
function paste(e: ClipboardEvent) {
  file(e.clipboardData?.files[0]);
}
onUnmounted(() => document.removeEventListener("paste", paste));
onMounted(async () => {
  document.addEventListener("paste", paste);
  if (location.hash.startsWith("#scan=")) {
    const data = await chrome.runtime.sendMessage({
      type: "take",
      token: location.hash.slice(6),
    });
    history.replaceState(null, "", location.pathname);
    if (data) {
      src.value = data.image;
      emit("site", data.site);
    } else emit("error", t("scanExpired"));
  }
});
</script>
<template>
  <div
    class="card border-dashed text-center"
    @dragover.prevent
    @drop.prevent="file($event.dataTransfer?.files[0])"
  >
    <label class="btn inline-block"
      >{{ t("upload")
      }}<input
        style="display: none"
        type="file"
        accept="image/*"
        @change="
          file(($event.target as HTMLInputElement).files?.[0]);
          ($event.target as HTMLInputElement).value = '';
        "
    /></label>
    <p class="mt-2">{{ t("drop") }}</p>
    <div
      v-if="src"
      class="fixed inset-0 bg-slate-900/95 z-10 text-white p-5 overflow-auto"
    >
      <div class="row justify-center mb-4">
        {{ t("crop") }}
        <button @click="scan()">{{ t("wholeImage") }}</button><button
          @click="
            src = '';
            tip = '';
          "
        >
          {{ t("cancel") }}
        </button>
      </div>
      <div class="relative inline-block">
        <img
          ref="img"
          :alt="t('scanPreview')"
          :src="src"
          draggable="false"
          class="max-h-[75vh] cursor-crosshair touch-none"
          @load="
            if (auto) {
              auto = false;
              scan();
            }
          "
          @error="tip = t('imageFailed')"
          @pointerdown="begin"
          @pointermove="move"
          @pointerup="end"
        />
        <div
          v-if="box"
          class="absolute border-2 border-green-400 bg-green-400/20 pointer-events-none"
          :style="box"
        ></div>
      </div>
      <div>{{ tip }}</div>
    </div>
  </div>
</template>
