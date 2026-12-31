import type { Account } from "./otp";
export const allHttps = "https://*/*";
export const discoveryEnabled = () =>
  chrome.permissions.contains({ origins: [allHttps] });
export function patterns(rows: Account[]) {
  return [
    ...new Set(
      rows.flatMap((row) =>
        row.sites.map((site) => "https://" + new URL(site).hostname + "/*"),
      ),
    ),
  ];
}
// Chrome permissions cover all ports. The background checks the full origin again.
export async function requestSites(rows: Account[]) {
  const origins = patterns(rows);
  if (!origins.length) return true;
  return chrome.permissions.request({ origins });
}
export async function syncSites(rows: Account[]) {
  return navigator.locks.request("auto2fa-scripts", () => register(rows));
}
async function register(rows: Account[]) {
  const wanted = patterns(rows);
  const granted = (await chrome.permissions.getAll()).origins || [];
  const discover = granted.includes(allHttps);
  const matches = discover
    ? [allHttps]
    : wanted.filter((p) => granted.includes(p));
  const id = "auto-2fa";
  const existing = await chrome.scripting.getRegisteredContentScripts({
    ids: [id],
  });
  const script = { id, matches, js: ["content-scripts/content.js"] };
  if (!matches.length) {
    if (existing.length)
      await chrome.scripting.unregisterContentScripts({ ids: [id] });
  } else if (existing.length)
    await chrome.scripting.updateContentScripts([script]);
  else await chrome.scripting.registerContentScripts([script]);
  // Registration only affects future navigations. Attach to existing login tabs too.
  if (matches.length) {
    const tabs = await chrome.tabs.query({
      url: matches,
      ...(discover ? { active: true } : {}),
    });
    const sites = new Set(rows.flatMap((a) => a.sites));
    await Promise.allSettled(
      tabs.map(async (tab) => {
        if (
          !tab.id ||
          !tab.url ||
          (!discover && !sites.has(new URL(tab.url).origin))
        )
          return;
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: script.js,
        });
      }),
    );
  }
  if (discover) return;
  const unused = granted.filter(
    (p) => !wanted.includes(p) && p.startsWith("https://"),
  );
  if (unused.length) await chrome.permissions.remove({ origins: unused });
}
