import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "auto2fa-locales-"));
fs.cpSync(".output/chrome-mv3", dir, { recursive: true });
const manifestFile = path.join(dir, "manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestFile));
assert.equal(manifest.default_locale, "en");
assert.match(manifest.name, /^__MSG_\w+__$/);
assert.match(manifest.description, /^__MSG_\w+__$/);
for (const locale of ["en", "zh_CN"]) {
  const translations = JSON.parse(
    fs.readFileSync(path.join(dir, "_locales", locale, "messages.json")),
  );
  assert.equal(translations.extensionName.message, "Auto 2FA");
  assert(translations.extensionDescription.message.length <= 132);
}
assert(!manifest.host_permissions);
manifest.host_permissions = ["https://example.test/*"];
fs.writeFileSync(manifestFile, JSON.stringify(manifest));
const ctx = await chromium.launchPersistentContext("", {
  headless: true,
  channel: "chromium",
  args: ["--disable-extensions-except=" + dir, "--load-extension=" + dir],
});
try {
  ctx.setDefaultTimeout(4500);
  const sw =
    ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker"));
  const origin = new URL(sw.url()).protocol + "//" + new URL(sw.url()).host;
  const browserUI = await sw.evaluate(() => chrome.i18n.getUILanguage());
  const metadata = await sw.evaluate(() => chrome.runtime.getManifest());
  assert.equal(metadata.name, "Auto 2FA");
  assert(!metadata.description.includes("__MSG_"));
  const p = await ctx.newPage();
  await p.goto(origin + "/options.html");
  const lang = p.locator("select#language");
  await lang.waitFor();
  assert.equal(
    await p.locator("html").getAttribute("lang"),
    /^zh/i.test(browserUI) ? "zh-CN" : "en",
  );
  await lang.selectOption("en");
  await p.getByRole("button", { name: "Preview import" }).waitFor();
  await p.reload();
  await p.getByPlaceholder(/one per line/).waitFor();
  assert.equal(await lang.inputValue(), "en");
  assert.equal(await p.locator("html").getAttribute("lang"), "en");
  const inEnglish = async (page) => {
    assert.doesNotMatch(
      (await page.locator("body").innerText()).replace("简体中文", ""),
      /[\p{Script=Han}]|__MSG_|\$\d/u,
    );
    for (const attr of ["placeholder", "aria-label", "title"]) {
      const text = await page
        .locator("[" + attr + "]")
        .evaluateAll(
          (els, a) => els.map((el) => el.getAttribute(a)).join(" "),
          attr,
        );
      assert.doesNotMatch(text, /[\p{Script=Han}]|__MSG_|\$\d/u);
    }
  };
  await inEnglish(p);
  await p.locator("textarea").fill("invalid");
  await p.getByRole("button", { name: "Preview import" }).click();
  await p.getByText(/Invalid.*1/i).waitFor();
  await p
    .locator("textarea")
    .fill(
      "otpauth://totp/Example:Alice?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
    );
  await p.getByRole("button", { name: "Preview import" }).click();
  await p.locator("summary").click();
  await inEnglish(p);
  await p.getByPlaceholder("https://github.com").fill("https://example.test");
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await p.locator(".sortable").waitFor();
  const popup = await ctx.newPage();
  await popup.setViewportSize({ width: 364, height: 550 });
  await popup.goto(origin + "/popup.html");
  await popup.getByRole("button", { name: "Copy code for Alice" }).waitFor();
  assert.equal(await popup.locator("html").getAttribute("lang"), "en");
  await inEnglish(popup);
  assert(
    await popup.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        document.querySelector("header").offsetHeight < 55,
    ),
  );
  await popup.locator(".account").hover();
  await popup.locator(".qr-icon").click();
  await popup.getByText("Account QR code", { exact: true }).waitFor();
  await inEnglish(popup);
  await popup.keyboard.press("Escape");
  const site = await ctx.newPage();
  const cdp = await ctx.newCDPSession(site);
  await site.route("https://example.test/**", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: '<input autocomplete="one-time-code">',
    }),
  );
  async function checkMenu(label) {
    await site.bringToFront();
    await site.goto("https://example.test/");
    await site.locator("input").click();
    await site.locator("html > div").waitFor();
    const { nodes } = await cdp.send("Accessibility.getFullAXTree");
    const text = nodes.map((n) => n.name?.value).join(" ");
    assert(text.includes(label) && text.includes("example.test"));
    assert(!text.includes("GEZDGNBV"));
    assert.equal(await site.locator("input").inputValue(), "");
    assert(!(await site.locator("body").innerText()).includes("Alice"));
    await site.keyboard.press("Escape");
  }
  await checkMenu("6-digit code");
  await p.bringToFront();
  await lang.selectOption("zh-CN");
  await p.getByText("预览导入", { exact: true }).waitFor();
  await popup.getByText("管理与备份", { exact: true }).waitFor();
  await checkMenu("6 位验证码");
  await p.bringToFront();
  await p.reload();
  await p.getByText("预览导入", { exact: true }).waitFor();
  assert.equal(await lang.inputValue(), "zh-CN");
  await lang.selectOption("auto");
  await p.waitForFunction(
    (ui) => document.documentElement.lang === ui,
    /^zh/i.test(browserUI) ? "zh-CN" : "en",
  );
  console.log(
    "Chrome locale, fallback, saved English and Chinese choices, validation, QR, bilingual page menus and 364px popup passed.",
  );
} finally {
  await ctx.close();
  fs.rmSync(dir, { recursive: true, force: true });
}
