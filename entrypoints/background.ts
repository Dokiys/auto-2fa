import { syncSites, allHttps, discoveryEnabled } from "../lib/sites";
import { accounts, change } from "../lib/store";
import { code } from "../lib/otp";
export default defineBackground(() => {
  // Restore dynamically registered scripts when Chrome reloads the extension.
  const restore = () => {
    void accounts()
      .then(syncSites)
      .catch(() => {});
  };
  chrome.runtime.onInstalled.addListener(restore);
  chrome.runtime.onStartup.addListener(restore);
  chrome.permissions.onAdded.addListener((p) => {
    if (p.origins?.includes(allHttps)) restore();
  });
  chrome.permissions.onRemoved.addListener((p) => {
    if (p.origins?.includes(allHttps)) restore();
  });
  let capture: { image: string; site: string; token: string } | undefined;
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    async function handle() {
      if (sender.id !== chrome.runtime.id) return null;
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
      if (sender.frameId !== 0 || !sender.origin?.startsWith("https://"))
        return null;
      const site = sender.origin;
      if (!sender.url || new URL(sender.url).origin !== site) return null;
      const all = await accounts();
      const bound = all.filter((a) => a.sites.includes(site));
      if (msg.type === "list") {
        const first = !bound.length;
        const rows =
          first && (await discoveryEnabled())
            ? all.filter((a) => a.sites.length === 0)
            : bound;
        return rows.map(({ id, name, issuer, digits }) => ({
          id,
          name,
          issuer,
          digits,
          first,
        }));
      }
      if (msg.type === "fill") {
        const a = bound.find((a) => a.id === msg.id);
        if (a) return code(a);
        if (!msg.first || bound.length || !(await discoveryEnabled()))
          return null;
        // Recheck both conditions inside the write lock: another tab may have bound the account.
        const selected = all.find((a) => a.id === msg.id && !a.sites.length);
        if (!selected) return null;
        const value = await code(selected);
        await change((latest) => {
          const row = latest.find((a) => a.id === selected.id);
          if (
            !row ||
            row.sites.length ||
            row.secret !== selected.secret ||
            latest.some((a) => a.sites.includes(site))
          )
            throw Error("候选已变化");
          row.sites = [site];
          return latest;
        });
        return value;
      }
      return null;
    }
    handle().then(reply, () => reply(null));
    return true;
  });
});
