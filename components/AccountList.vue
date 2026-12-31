<script setup lang="ts">
import { t } from "../lib/ui";
import { onMounted, onBeforeUnmount, ref, nextTick } from "vue";
import { accounts, change } from "../lib/store";
import type { Account } from "../lib/otp";
import AccountQR from "./AccountQR.vue";
const qr = ref<InstanceType<typeof AccountQR>>();
const props = defineProps<{
  items: Account[];
  disabled: boolean;
  compact?: boolean;
}>();
const rows = defineModel<Account[]>({ required: true });
const emit = defineEmits<{
  edit: [account: Account];
  error: [message: string];
}>();
const list = ref<HTMLElement>();
const channel = new BroadcastChannel("auto-2fa-order");
channel.onmessage = async () => {
  if (!session) rows.value = await accounts();
};
type Drag = {
  pointer: number;
  from: number;
  to: number;
  start: number;
  y: number;
  active: boolean;
  nodes: HTMLElement[];
  tops: number[];
  sizes: number[];
};
let session: Drag | undefined,
  frame = 0,
  blockClick = false;
function start(e: PointerEvent, index: number) {
  if (
    e.button !== 0 ||
    !e.isPrimary ||
    props.disabled ||
    props.items.length < 2 ||
    session
  )
    return;
  const target = e.target as HTMLElement;
  if (target.closest("button:not(.copy-area)")) return;
  const nodes = Array.from(list.value!.children) as HTMLElement[];
  const bounds = nodes.map((n) => n.getBoundingClientRect());
  session = {
    pointer: e.pointerId,
    from: index,
    to: index,
    start: e.clientY + scrollY,
    y: e.clientY,
    active: false,
    nodes,
    tops: bounds.map((r) => r.top + scrollY),
    sizes: bounds.map((r) => r.height),
  };
  blockClick = false;
}
function move(e: PointerEvent) {
  const d = session;
  if (!d || d.pointer !== e.pointerId) return;
  d.y = e.clientY;
  if (!d.active) {
    if (Math.abs(d.y + scrollY - d.start) < 5) return;
    d.active = true;
    list.value!.setPointerCapture(e.pointerId);
    d.nodes[d.from]!.classList.add("lifted");
    blockClick = true;
    frame = requestAnimationFrame(scroll);
  }
  position(d);
}
function scroll() {
  if (!session?.active) return;
  const y = session.y;
  const speed = Math.max(
    -14,
    Math.min(
      14,
      y < 40
        ? (y - 40) / 3
        : y > innerHeight - 40
          ? (y - innerHeight + 40) / 3
          : 0,
    ),
  );
  if (speed) {
    window.scrollBy(0, speed);
    position(session);
  }
  frame = requestAnimationFrame(scroll);
}
function position(d: Drag) {
  const delta = d.y + scrollY - d.start;
  const center = d.tops[d.from]! + d.sizes[d.from]! / 2 + delta;
  let to = d.from;
  for (let i = 0; i < d.nodes.length; i++) {
    const mid = d.tops[i]! + d.sizes[i]! / 2;
    // Swap as the dragged center crosses the gap, even if sizes differ.
    if (i < d.from && center <= mid + d.sizes[i]! / 2 + 5) to = Math.min(to, i);
    if (i > d.from && center >= mid - d.sizes[i]! / 2 - 5) to = i;
  }
  d.to = to;
  const step = d.sizes[d.from]! + 10;
  d.nodes.forEach((n, i) => {
    const offset =
      i === d.from
        ? delta
        : i > d.from && i <= to
          ? -step
          : i < d.from && i >= to
            ? step
            : 0;
    n.style.transform = "translateY(" + offset + "px)";
  });
}
function reorder(all: Account[], id: string, target: string) {
  const from = all.findIndex((a) => a.id === id),
    to = all.findIndex((a) => a.id === target);
  if (from >= 0 && to >= 0) all.splice(to, 0, all.splice(from, 1)[0]!);
  return all;
}
async function finish(commit = false) {
  const d = session;
  session = undefined;
  cancelAnimationFrame(frame);
  if (!d?.active) return;
  window.setTimeout(() => {
    blockClick = false;
  }, 0);
  const before = d.nodes.map((n) => n.getBoundingClientRect().top);
  for (const n of d.nodes) {
    n.style.transition = "none";
    n.style.transform = "";
    n.classList.remove("lifted");
  }
  const id = props.items[d.from]?.id,
    target = props.items[d.to]?.id;
  const save = commit && id && target && id !== target;
  if (save) rows.value = reorder([...rows.value], id!, target!);
  await nextTick();
  d.nodes.forEach((n, i) => {
    const diff = before[i]! - n.getBoundingClientRect().top;
    n.style.transition = "";
    if (diff && !matchMedia("(prefers-reduced-motion: reduce)").matches)
      n.animate(
        [
          { transform: "translateY(" + diff + "px)" },
          { transform: "translateY(0)" },
        ],
        { duration: 185, easing: "ease-out" },
      );
  });
  if (!save) return;
  try {
    await change((all) => reorder(all, id!, target!));
    channel.postMessage("order");
  } catch {
    emit("error", t("orderFailed"));
    rows.value = await accounts();
  }
}
function up(e: PointerEvent) {
  if (session?.pointer === e.pointerId) void finish(true);
}
function cancel() {
  void finish();
}
function key(e: KeyboardEvent) {
  if (e.key === "Escape") cancel();
}
function guard(e: MouseEvent) {
  if (blockClick) {
    e.preventDefault();
    e.stopPropagation();
  }
}
onMounted(() => {
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", cancel);
  window.addEventListener("keydown", key);
  window.addEventListener("blur", cancel);
});
onBeforeUnmount(() => {
  cancelAnimationFrame(frame);
  channel.close();
  window.removeEventListener("pointermove", move);
  window.removeEventListener("pointerup", up);
  window.removeEventListener("pointercancel", cancel);
  window.removeEventListener("keydown", key);
  window.removeEventListener("blur", cancel);
});
</script>
<template>
  <div ref="list" class="sort-list" @click.capture="guard">
    <div
      v-for="(a, i) in items"
      :key="a.id"
      class="card row sortable"
      :class="{ account: compact }"
      @pointerdown="start($event, i)"
    >
      <slot :account="a" />
      <div class="actions">
        <button
          type="button"
          class="qr-icon"
          :aria-label="t('showQR', a.name)"
          :title="t('qrTitle')"
          @click.stop="qr?.open(a)"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path
              d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 13v4h4v4h4M18 14h3v3M14 20v2"
            />
            <path stroke-width="2.5" d="M5.5 6.5h2M16.5 6.5h2M5.5 17.5h2" />
          </svg>
        </button>
        <span
          v-if="!disabled && items.length > 1"
          class="grip"
          :title="t('drag')"
          aria-hidden="true"
        >
          <svg width="16" height="20" viewBox="0 0 16 20" fill="currentColor">
            <g v-for="y in [4, 10, 16]" :key="y">
              <circle cx="5" :cy="y" r="1.6" />
              <circle cx="11" :cy="y" r="1.6" />
            </g>
          </svg>
        </span>
        <button
          class="edit-icon"
          :aria-label="t('edit')"
          :title="t('editName', a.name)"
          @click.stop="emit('edit', a)"
        >
          <svg
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.85"
            stroke-linejoin="round"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="M3 21l5-1 12.4-12.4a2.55 2.55 0 0 0-4-4L4 16zM14 6l4 4" />
          </svg>
        </button>
      </div>
    </div>
  </div>
  <AccountQR ref="qr" />
</template>
<style scoped>
.sort-list {
  display: grid;
  gap: 10px;
  margin: 10px 0;
}
.sortable {
  position: relative;
  isolation: isolate;
  margin: 0;
  user-select: none;
  transition: transform 175ms cubic-bezier(0.2, 0.75, 0.25, 1);
}
.account {
  padding: 13px 12px;
  gap: 8px;
}
.actions {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-self: stretch;
  position: relative;
  z-index: 2;
  margin: -6px -5px -6px 2px;
  gap: 6px;
}
.edit-icon {
  margin-top: auto;
}
.qr-icon,
.edit-icon,
.grip {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  background: transparent;
  color: #566872;
  border: 0;
  padding: 0;
  border-radius: 8px;
}
.grip {
  cursor: grab;
  touch-action: none;
  color: #809299;
}
.qr-icon {
  position: absolute;
  right: 34px;
  top: 0;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.14s;
  background: white;
}
.sortable:not(.lifted):is(:hover, :focus-within) .qr-icon {
  opacity: 1;
  pointer-events: auto;
}
@media (hover: none) {
  .qr-icon {
    opacity: 1;
    pointer-events: auto;
  }
}
.qr-icon:hover,
.edit-icon:hover,
.grip:hover {
  color: #142832;
  background: #eaf0f2;
}
.lifted {
  z-index: 15;
  cursor: grabbing;
  box-shadow: 0 10px 24px #123f3830;
  border-color: #389a82;
  background: #f1fcf8;
  transition: none;
}
@media (prefers-reduced-motion: reduce) {
  .sortable {
    transition: none;
  }
}
</style>
