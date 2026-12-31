import { ref } from "vue";
import { type Preference, resolveLanguage } from "./language";
import { readLanguage, saveLanguage } from "./store";
import { translate, type MessageKey } from "./messages";

const browser = chrome.i18n.getUILanguage();
export const preference = ref<Preference>("auto");
const language = ref(resolveLanguage("auto", browser));
const updates = new BroadcastChannel("auto-2fa-language");
export function t(key: MessageKey, ...values: (string | number)[]) {
  return translate(language.value, key, ...values);
}
function apply(value: Preference) {
  preference.value = value;
  language.value = resolveLanguage(value, browser);
  document.documentElement.lang = language.value;
}
export async function initializeLanguage() {
  apply(await readLanguage().catch(() => "auto" as const));
}
updates.onmessage = initializeLanguage;
export async function setLanguage(value: Preference) {
  await saveLanguage(value);
  apply(value);
  updates.postMessage("changed");
}
