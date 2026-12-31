import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Simulate a permissions migration in a disposable profile. The first install
// grants the fixture hosts. The second install uses the unmodified release
// manifest, so permissions.remove is Chrome's real optional grant revocation.
const sample = "https://sample.test";
const fixture =
  "otpauth://totp/Example:Alice?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
async function withGrants(origins, check) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "auto2fa-permissions-"));
  const dir = path.join(tmp, "extension");
  const start = () =>
    chromium.launchPersistentContext(path.join(tmp, "profile"), {
      channel: "chromium",
      headless: true,
      args: ["--disable-extensions-except=" + dir, "--load-extension=" + dir],
    });
  try {
    fs.cpSync(".output/chrome-mv3", dir, { recursive: true });
    const mf = path.join(dir, "manifest.json");
    const original = fs.readFileSync(mf);
    const manifest = JSON.parse(original);
    assert(!manifest.host_permissions);
    assert.deepEqual(manifest.optional_host_permissions, ["https://*/*"]);
    assert.deepEqual(manifest.permissions.sort(), ["activeTab", "scripting"]);
    const seed = { ...manifest, version: "0.0.1", host_permissions: origins };
    delete seed.optional_host_permissions;
    fs.writeFileSync(mf, JSON.stringify(seed));
    const initial = await start();
    try {
      const sw =
        initial.serviceWorkers()[0] ||
        (await initial.waitForEvent("serviceworker"));
      assert.equal(
        await sw.evaluate(() => chrome.runtime.getManifest().version),
        seed.version,
      );
      const setup = await initial.newPage();
      await setup.goto(sw.url().replace("background.js", "options.html"));
      await actions(setup).add(fixture, sample);
      await setup.getByText(sample, { exact: true }).waitFor();
    } finally {
      await initial.close();
    }
    fs.writeFileSync(mf, original);
    const ctx = await start();
    try {
      ctx.setDefaultTimeout(5000);
      const sw =
        ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker"));
      assert.equal(
        await sw.evaluate(() => chrome.runtime.getManifest().version),
        manifest.version,
      );
      const actual = await sw.evaluate(
        async () => (await chrome.permissions.getAll()).origins,
      );
      assert.deepEqual(actual.sort(), origins.sort());
      const opt = await ctx.newPage();
      await opt.goto(sw.url().replace("background.js", "options.html"));
      const { btn, add } = actions(opt);
      const site = await ctx.newPage();
      await site.route("**/*", (r) =>
        /^(sample|other)\.test$/.test(new URL(r.request().url()).hostname)
          ? r.fulfill({
              contentType: "text/html",
              body: '<!doctype html><input autocomplete="one-time-code">',
            })
          : r.abort(),
      );
      await check({ site, sw, opt, btn, add });
    } finally {
      await ctx.close();
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
const menu = (p) => p.locator("html > div");
async function open(p, url) {
  await p.bringToFront();
  await p.goto(url);
  await p.locator("input").click();
  await menu(p).waitFor();
}
async function noChoice(p) {
  await p.bringToFront();
  await p.keyboard.press("Escape");
  await p.locator("input").click();
  await p.waitForTimeout(300);
  assert.equal(
    await menu(p).count(),
    0,
    "A page without access received account suggestions",
  );
  assert.equal(await p.locator("input").inputValue(), "");
}
await withGrants([sample + "/*"], async ({ site, sw }) => {
  await site.goto(sample + ":8443/");
  await noChoice(site);
  await open(site, sample);
  const bounds = await menu(site).boundingBox();
  assert(
    await sw.evaluate(
      (origin) => chrome.permissions.remove({ origins: [origin + "/*"] }),
      sample,
    ),
  );
  await site.mouse.click(bounds.x + 60, bounds.y + 53);
  await site.waitForTimeout(250);
  assert.equal(
    (await site.locator("input").inputValue()).length,
    0,
    "A stale menu filled a code after revocation",
  );
  await noChoice(site);
  await site.reload();
  await noChoice(site);
  console.log(
    "Per-site revocation blocks old selections, new lists and reloads.",
  );
});

function actions(opt) {
  const btn = (name) => opt.getByRole("button", { name });
  const add = async (uri, site) => {
    await opt.bringToFront();
    await opt.locator("textarea").fill(uri);
    await btn(/预览导入|Preview import/).click();
    if (site) await opt.getByPlaceholder("https://github.com").fill(site);
    await btn(/^保存$|^Save$/).click();
    await btn(/预览导入|Preview import/).waitFor();
    await opt.getByRole("status").waitFor();
  };
  return { btn, add };
}

await withGrants(
  [sample + "/*", "https://*/*"],
  async ({ site, sw, add, opt }) => {
    const scripts = () =>
      sw.evaluate(async () =>
        (await chrome.scripting.getRegisteredContentScripts()).flatMap(
          (s) => s.matches,
        ),
      );
    // Even with a global grant, no unbound accounts means no reason to visit new sites.
    await opt.waitForTimeout(240);
    assert.deepEqual(
      await scripts(),
      [sample + "/*"],
      "Discovery ran without an eligible account",
    );
    await add(fixture.replace("Alice", "Bob"));
    await site.bringToFront();
    await site.goto("https://other.test/");
    const input = site.locator("input");
    for (const label of [
      "Postal code",
      "Promo code",
      "Discount code",
      "ZIP code",
      "优惠码",
      "Card security code",
    ]) {
      await input.evaluate((el, label) => {
        el.removeAttribute("autocomplete");
        el.placeholder = label;
      }, label);
      await input.click();
      await site.waitForTimeout(100);
      assert.equal(
        await menu(site).count(),
        0,
        "No account list on unrelated fields",
      );
    }
    await input.evaluate((el) => {
      el.blur();
      el.placeholder = "";
      el.autocomplete = "one-time-code";
    });
    await input.focus();
    await site.waitForTimeout(250);
    assert.equal(
      await menu(site).count(),
      0,
      "Page focus alone exposed unbound choices",
    );
    await site.locator("input").click();
    await menu(site).waitFor();
    const bounds = await menu(site).boundingBox();
    assert(
      await sw.evaluate(() =>
        chrome.permissions.remove({ origins: ["https://*/*"] }),
      ),
    );
    await menu(site).waitFor({ state: "detached", timeout: 1200 });
    await site.mouse.click(bounds.x + 60, bounds.y + 53);
    await site.waitForTimeout(220);
    assert.equal(
      (await site.locator("input").inputValue()).length,
      0,
      "Revocation must block pending discovery",
    );
    await noChoice(site);
    await opt.reload();
    await opt.getByText("Example Bob").waitFor();
    assert.equal(
      await opt.getByText("https://other.test", { exact: true }).count(),
      0,
    );
    assert.deepEqual(await scripts(), []);
    console.log(
      "Discovery is limited to eligible accounts and user clicks. Global revocation prevents binding and removes scripts.",
    );
  },
);

await withGrants(
  [sample + "/*", "https://*/*"],
  async ({ site, sw, add, opt, btn }) => {
    await add(fixture.replace("Alice", "Bob"));
    await open(site, "https://other.test");
    await opt.bringToFront();
    await btn(/关闭新网站识别|Turn off site discovery/).click();
    await opt.getByText(/仅恢复下列网站|Restore access only/).waitFor();
    const after = await sw.evaluate(() => chrome.permissions.getAll());
    assert(!after.origins.includes("https://*/*"));
    assert(!after.origins.includes("https://other.test/*"));
    await noChoice(site);
    await site.goto(sample);
    await noChoice(site);
    await opt.bringToFront();
    await opt.reload();
    // The native Chrome grant prompt isn't a web dialog. Exercise a denial
    // at the permissions API boundary without accepting it on the user's behalf.
    await opt.evaluate(() => {
      chrome.permissions.request = async (request) => {
        window.attempt = request;
        return false;
      };
    });
    await btn(/恢复已绑定网站权限|Allow linked sites/).click();
    await opt.getByText(/检查 Chrome 网站权限|Check site access/).waitFor();
    assert.deepEqual(await opt.evaluate(() => window.attempt), {
      origins: [sample + "/*"],
    });
    assert.deepEqual(
      await sw.evaluate(
        async () => (await chrome.permissions.getAll()).origins,
      ),
      [],
    );
    await noChoice(site);
    console.log(
      "Opt-out persists. Restoration requests only linked hosts. Denial keeps access off.",
    );
  },
);
