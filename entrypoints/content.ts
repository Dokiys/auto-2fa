import { type Language, choiceText, digitsText } from "../lib/language";
type Field = HTMLInputElement;
type Choice = {
  first: boolean;
  id: string;
  name: string;
  issuer: string;
  digits: number;
};
export default defineContentScript({
  registration: "runtime",
  main() {
    if (window.top !== window || location.protocol !== "https:") return;
    // Both dynamic registration and live injection can reach the same document.
    const state = globalThis as typeof globalThis & { auto2faLoaded?: boolean };
    if (state.auto2faLoaded) return;
    state.auto2faLoaded = true;
    let menu: HTMLElement | undefined,
      channel: chrome.runtime.Port | undefined,
      sequence = 0;
    function close() {
      sequence++;
      channel?.disconnect();
      channel = undefined;
      menu?.remove();
      menu = undefined;
    }
    function usable(el: Field) {
      return (
        el.isConnected &&
        !el.readOnly &&
        !el.disabled &&
        ["text", "tel", "number", "password"].includes(el.type) &&
        el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
        el.getBoundingClientRect().width > 4
      );
    }
    function group(el: Field) {
      if (el.maxLength !== 1) return [el];
      for (let p = el.parentElement; p; p = p.parentElement) {
        const inputs = Array.from(p.querySelectorAll("input")).filter(
          (i) => i.maxLength === 1 && usable(i),
        );
        if (inputs.length >= 6) return inputs;
        if (p.tagName === "FORM" || p === document.body) break;
      }
      return [];
    }
    function isOtp(el: Field) {
      if (!usable(el)) return false;
      const hint = [
        el.autocomplete,
        el.id,
        el.name,
        el.placeholder,
        el.getAttribute("aria-label"),
        el.labels?.[0]?.textContent,
      ].join(" ");
      // "Code" and numeric length alone also match checkout and address forms.
      if (/\b(?:cc-csc|postal-code)\b/i.test(el.autocomplete)) return false;
      if (el.autocomplete === "one-time-code") return true;
      if (
        /(?:zip|postal|post|promo(?:tional)?|discount|coupon|gift|referral|invitation|invite|redeem|voucher|card[ _-]*(?:security|verification))[ _-]*code|\b(?:cvv|cvc|csc)\d?\b|邮编|邮政编码|优惠码|折扣码|邀请码|兑换码|卡安全码/i.test(
          hint,
        )
      )
        return false;
      if (
        /one.time|otp|2fa|mfa|authenticat.*code|verification|security.code|verify.code|two.factor|passcode|验证码|动态\s*码|动态口令|口令/i.test(
          hint,
        )
      )
        return true;
      if (el.type === "password") return false;
      if (el.maxLength === 1) return [6, 7, 8].includes(group(el).length);
      return (
        /\bcode\b/i.test(hint) ||
        ([6, 7, 8].includes(el.maxLength) &&
          ["numeric", "decimal"].includes(el.inputMode))
      );
    }
    async function fill(el: Field, id: string, first = false, digits = 0) {
      close();
      const seq = sequence;
      if (!isOtp(el)) return false;
      if (first) {
        const fields = group(el);
        if (
          fields.length === 1
            ? el.maxLength > 0 && el.maxLength < digits
            : fields.length !== digits
        )
          return false;
      }
      const value = await chrome.runtime.sendMessage({
        type: "fill",
        id,
        first,
      });
      if (
        seq !== sequence ||
        typeof value !== "string" ||
        !/^\d{6,8}$/.test(value) ||
        !document.hasFocus() ||
        !isOtp(el)
      )
        return false;
      const inputs = group(el);
      if (inputs.length !== 1 && inputs.length !== value.length) return false;
      if (
        inputs.length === 1 &&
        el.maxLength > 0 &&
        el.maxLength < value.length
      )
        return false;
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!;
      for (const [i, input] of inputs.entries()) {
        if (!usable(input)) return false;
        input.focus();
        setter.call(input, inputs.length === 1 ? value : value[i]);
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      }
      return true;
    }
    async function show(el: Field, allowNew = false) {
      close();
      const seq = sequence;
      const result: { rows: Choice[]; language: Language } | null =
        await chrome.runtime.sendMessage({ type: "list", allowNew });
      if (!result) return;
      const { rows, language } = result;
      if (seq !== sequence || !rows?.length || !usable(el)) return;
      const port = chrome.runtime.connect({ name: "choices" });
      channel = port;
      port.onDisconnect.addListener(() => {
        if (port === channel) close();
      });
      const host = document.createElement("div");
      const root = host.attachShadow({ mode: "closed" });
      const rect = el.getBoundingClientRect(),
        w = Math.min(310, innerWidth - 16);
      host.style.cssText =
        "all:initial!important;position:fixed!important;z-index:2147483647!important;width:" +
        w +
        "px!important;left:" +
        Math.max(8, Math.min(rect.left, innerWidth - w - 8)) +
        "px!important;";
      const below =
        innerHeight - rect.bottom > Math.min(300, 48 + rows.length * 56) ||
        rect.top < innerHeight / 2;
      host.style.setProperty(
        below ? "top" : "bottom",
        (below ? rect.bottom : innerHeight - rect.top) + 5 + "px",
        "important",
      );
      const style = document.createElement("style");
      style.textContent =
        "section{direction:ltr;overflow-wrap:anywhere;background:white;color:#126655;font:600 12px system-ui;padding:12px;border-radius:14px;border:1px solid #dce6e5;box-shadow:0 8px 26px #162e3930;max-height:min(285px,43vh);overflow:auto}button{font:600 14px system-ui;color:#162e39;display:block;width:100%;background:white;border:0;text-align:left;border-radius:8px;padding:9px;overflow-wrap:anywhere;cursor:pointer}button:hover,button:focus{background:#e6f7f0}small{display:block;font-weight:400;color:#516772}";
      const panel = document.createElement("section");
      const first = rows[0]!.first;
      panel.lang = language;
      panel.textContent = choiceText(language, first, location.host);
      if (first) {
        host.popover = "manual";
        host.style.setProperty("margin", "0", "important");
        host.style.setProperty("height", "fit-content", "important");
        host.style.setProperty("overflow", "visible", "important");
      }
      for (const row of rows) {
        const btn = document.createElement("button"),
          sub = document.createElement("small");
        btn.textContent = row.issuer || row.name;
        sub.textContent =
          (row.issuer ? row.name + "  ·  " : "") +
          digitsText(language, row.digits);
        btn.append(sub);
        btn.onmousedown = (e) => e.preventDefault();
        btn.onclick = (e) => {
          if (
            e.isTrusted &&
            host === menu &&
            document.hasFocus() &&
            (document.activeElement === el ||
              document.activeElement === host) &&
            (!first || host.matches(":popover-open"))
          )
            void fill(el, row.id, first, row.digits).catch(close);
        };
        panel.append(btn);
      }
      root.append(style, panel);
      menu = host;
      document.documentElement.append(host);
      if (first) host.showPopover();
    }
    function focused() {
      const el = document.activeElement;
      if (
        el instanceof HTMLInputElement &&
        isOtp(el) &&
        !el.value &&
        document.hasFocus()
      ) {
        void show(el).catch(close);
      }
    }
    document.addEventListener(
      "focusin",
      (e) => {
        if (e.target === menu) return;
        close();
        focused();
      },
      true,
    );
    window.addEventListener("focus", focused);
    focused();
    document.addEventListener(
      "click",
      (e) => {
        if (!e.isTrusted || e.target === menu) return;
        close();
        const input = e.composedPath()[0];
        if (input instanceof HTMLInputElement && isOtp(input)) {
          void show(input, true).catch(close);
        }
      },
      true,
    );
    document.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "Escape") close();
      },
      true,
    );
    document.addEventListener("input", close, true);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    window.addEventListener("blur", close);
  },
});
