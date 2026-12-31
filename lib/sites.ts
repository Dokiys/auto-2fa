import type { Account } from "./otp";
import { accounts } from "./store";

export const allHttps = "https://*/*";
export const hostPattern = (site: string) =>
  "https://" + new URL(site).hostname + "/*";

export function patterns(rows: Account[]) {
  return [...new Set(rows.flatMap((row) => row.sites.map(hostPattern)))];
}

export async function grants() {
  return (await chrome.permissions.getAll()).origins || [];
}

// activeTab is for the toolbar and screenshots. It is never an autofill grant.
// An injected content script can outlive its host grant or registration.
export async function canFill(site: string, tabId: number, discovery = false) {
  const pattern = hostPattern(site);
  const [origins, tab] = await Promise.all([grants(), chrome.tabs.get(tabId)]);
  if (!tab.active || !tab.url || new URL(tab.url).origin !== site) return false;
  if (!origins.includes(allHttps) && (discovery || !origins.includes(pattern)))
    return false;
  return chrome.permissions.contains({
    origins: [discovery ? allHttps : pattern],
  });
}

// Chrome permissions cover all ports. The background separately matches the exact origin.
export function requestSites(rows: Account[]) {
  const origins = patterns(rows);
  return origins.length
    ? chrome.permissions.request({ origins })
    : Promise.resolve(true);
}

export function syncSites(releaseCandidates: string[] = []) {
  return navigator.locks.request("auto2fa-scripts", async () => {
    // Read inside the lock so a delayed registration cannot re-enable old matches.
    const rows = await accounts();
    const wanted = patterns(rows);
    const permitted = await grants();
    const global = permitted.includes(allHttps);
    const discover = global && rows.some((a) => !a.sites.length);
    const matches = discover
      ? [allHttps]
      : wanted.filter((p) => global || permitted.includes(p));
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

    // Never prune a concurrent grant just because its save has not committed yet.
    const unused = permitted.filter(
      (p) =>
        p !== allHttps && releaseCandidates.includes(p) && !wanted.includes(p),
    );
    if (unused.length) await chrome.permissions.remove({ origins: unused });
    if (!matches.length) return;
    // Registration affects future navigations. Also attach to open login tabs.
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
  });
}
