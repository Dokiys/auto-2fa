export type Language = "en" | "zh-CN";
export type Preference = Language | "auto";

export function resolveLanguage(
  preference: Preference,
  browser: string,
): Language {
  if (preference !== "auto") return preference;
  return /^zh(?:[-_]|$)/i.test(browser) ? "zh-CN" : "en";
}

// Only the strings used inside a web page are bundled into the content script.
export function choiceText(language: Language, first: boolean, host: string) {
  return first
    ? (language === "zh-CN" ? "选择并绑定到 " : "Select and link to ") + host
    : "Auto 2FA  ·  " + host;
}
export function digitsText(language: Language, digits: number) {
  return digits + (language === "zh-CN" ? " 位验证码" : "-digit code");
}
