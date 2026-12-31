import { syncSites, canFill } from "../lib/sites";
import { resolveLanguage } from "../lib/language";
import { accounts, change, readLanguage } from "../lib/store";
import { code } from "../lib/otp";
export default defineBackground(() => {
  // Restore dynamically registered scripts when Chrome reloads the extension.
  const restore = () => {
    void syncSites().catch(() => {});
  };
  chrome.runtime.onInstalled.addListener(restore);
  chrome.runtime.onStartup.addListener(restore);
  chrome.permissions.onAdded.addListener((p) => {
    if (p.origins?.length) restore();
  });
  // Only an open menu keeps a port. Revocation dismisses visible account
  // labels without enumerating browsing history or messaging unrelated tabs.
  const menus = new Set<chrome.runtime.Port>();
  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== "choices" || port.sender?.id !== chrome.runtime.id)
      return;
    menus.add(port);
    port.onDisconnect.addListener(() => menus.delete(port));
  });
  chrome.permissions.onRemoved.addListener((p) => {
    if (!p.origins?.length) return;
    for (const port of menus) port.disconnect();
    menus.clear();
    restore();
  });
  let capture: { image: string; site: string; token: string } | undefined;
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    async function handle() {
      if (sender.id !== chrome.runtime.id || !msg || typeof msg !== "object")
        return null;
      if (sender.url?.startsWith(chrome.runtime.getURL(""))) {
        if (msg.type === "scan") {
          const token = crypto.randomUUID();
          const image = await chrome.tabs.captureVisibleTab({ format: "png" });
          capture = { image, site: msg.site, token };
          setTimeout(() => {
            if (capture?.token === token) capture = undefined;
          }, 15000);
          await chrome.tabs.create({
            url: chrome.runtime.getURL("options.html#scan=" + token),
          });
          return true;
        }
        if (msg.type === "take" && capture && msg.token === capture.token) {
          const data = capture;
          capture = undefined;
          return data;
        }
        return null;
      }
      const site = sender.origin;
      const tabId = sender.tab?.id;
      if (
        sender.frameId !== 0 ||
        tabId === undefined ||
        !site?.startsWith("https://") ||
        !sender.url ||
        new URL(sender.url).origin !== site ||
        (msg.type !== "list" && msg.type !== "fill") ||
        !(await canFill(site, tabId))
      )
        return null;
      const all = await accounts();
      const bound = all.filter((a) => a.sites.includes(site));
      const first = bound.length === 0;
      if (msg.type === "list") {
        const language = resolveLanguage(
          await readLanguage(),
          chrome.i18n.getUILanguage(),
        );
        if (
          (first && msg.allowNew !== true) ||
          !(await canFill(site, tabId, first))
        )
          return null;
        const rows = first ? all.filter((a) => !a.sites.length) : bound;
        return {
          language,
          rows: rows.map(({ id, name, issuer, digits }) => ({
            id,
            name,
            issuer,
            digits,
            first,
          })),
        };
      }
      if (typeof msg.id !== "string" || msg.first !== first) return null;
      if (!first) {
        const row = bound.find((a) => a.id === msg.id);
        if (!row) return null;
        const value = await code(row);
        return (await canFill(site, tabId)) ? value : null;
      }
      const selected = all.find((a) => a.id === msg.id && !a.sites.length);
      if (!selected || !(await canFill(site, tabId, true))) return null;
      const value = await code(selected);
      // Concurrent tabs can bind this account or revoke discovery while waiting.
      await change(async (latest) => {
        const row = latest.find((a) => a.id === selected.id);
        if (
          !row ||
          row.sites.length ||
          row.secret !== selected.secret ||
          latest.some((a) => a.sites.includes(site)) ||
          !(await canFill(site, tabId, true))
        )
          throw Error("Selection expired");
        row.sites = [site];
        return latest;
      });
      restore();
      return (await canFill(site, tabId, true)) ? value : null;
    }
    handle().then(reply, () => reply(null));
    return true;
  });
});
