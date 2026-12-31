import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import QRCode from "qrcode";
import jsQR from "jsqr";
import assert from "node:assert/strict";
import os from "node:os";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "auto2fa-smoke-"));
fs.cpSync(".output/chrome-mv3", dir, { recursive: true });
const mf = dir + "/manifest.json";
const manifest = JSON.parse(fs.readFileSync(mf));
assert(!manifest.host_permissions);
// Pre-grant only a synthetic test host in this temporary copy.
const discovery =
  process.argv.includes("--discovery") || process.env.DISCOVERY === "1";
manifest.host_permissions = [
  discovery ? "https://*/*" : "https://sample.test/*",
];
if (discovery) delete manifest.optional_host_permissions;
fs.writeFileSync(mf, JSON.stringify(manifest));
const ctx = await chromium.launchPersistentContext("", {
  headless: true,
  channel: "chromium",
  args: ["--disable-extensions-except=" + dir, "--load-extension=" + dir],
});
try {
  ctx.setDefaultTimeout(4500);
  let sw = ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker"));
  const origin = sw.url().split("/").slice(0, 3).join("/");
  const p = await ctx.newPage();
  p.on("pageerror", (e) => console.log("error", e.message));
  p.on("dialog", (d) => d.accept());
  await p.goto(origin + "/options.html");
  await p.locator("#language").selectOption("zh-CN");
  await p.getByText("预览导入", { exact: true }).waitFor();
  const uri =
    "otpauth://totp/Example:Alice?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=Example";
  const btn = (name) => p.getByRole("button", { name, exact: true });
  async function checkQR(popup) {
    const card = p.locator(".sortable").first();
    await p.mouse.move(1, 1);
    await p.waitForTimeout(180);
    const icon = card.locator(".qr-icon");
    assert.equal(
      await icon.evaluate((el) => getComputedStyle(el).opacity),
      "0",
    );
    await card.hover();
    await p.waitForTimeout(180);
    assert.equal(
      await icon.evaluate((el) => getComputedStyle(el).opacity),
      "1",
    );
    assert.equal(await p.locator("dialog canvas").count(), 0);
    const qrBox = await icon.boundingBox(),
      gripBox = await card.locator(".grip").boundingBox();
    assert(
      qrBox.x + qrBox.width <= gripBox.x && Math.abs(qrBox.y - gripBox.y) < 1,
    );
    if (popup && process.env.QR_PREVIEW)
      await p.screenshot({ path: process.env.QR_PREVIEW });
    await icon.click();
    const canvas = p.locator("dialog[open] canvas");
    await canvas.waitFor();
    const data = await canvas.evaluate((c) => ({
      pixels: Array.from(
        c.getContext("2d").getImageData(0, 0, c.width, c.height).data,
      ),
      w: c.width,
      h: c.height,
    }));
    const result = jsQR(new Uint8ClampedArray(data.pixels), data.w, data.h);
    assert(
      result && result.data === uri + "&algorithm=SHA1&digits=6&period=30",
      "QR round trip failed",
    );
    if (popup) await p.keyboard.press("Escape");
    else await btn("关闭二维码").click();
    await p.locator("dialog canvas").waitFor({ state: "detached" });
    console.log(popup ? "popup QR passed" : "management QR passed");
  }
  async function save() {
    await p.getByPlaceholder("https://github.com").fill("https://sample.test");
    await btn("保存").click();
    await btn("预览导入").waitFor();
    await p.waitForFunction(() =>
      document.body.innerText.includes("已更新网站绑定"),
    );
  }
  const site = await ctx.newPage();
  await ctx.route("https://*.test/**", (r) =>
    r.fulfill({
      contentType: "text/html; charset=utf-8",
      body:
        '<input placeholder="6 位动态码"><section>' +
        '<input maxlength="1">'.repeat(6) +
        "</section>",
    }),
  );
  await site.goto("https://sample.test/login");
  await p.locator("textarea").fill(uri);
  await btn("预览导入").click();
  await save();
  console.log("single import ok");
  async function choose(split = false, index = 0, firstVisit = false) {
    await site.bringToFront();
    await site.waitForTimeout(250);
    const el = site.locator("input").nth(split ? 1 : 0);
    if (split || firstVisit) await el.click();
    else await el.focus();
    await site.waitForTimeout(200);
    assert.equal(await el.inputValue(), "");
    const menu = site.locator("html > div").last();
    const box = await menu.boundingBox({ timeout: 1500 });
    assert(box.height > 60 + 45 * index);
    await site.mouse.click(box.x + 60, box.y + 53 + index * 56);
    await site.waitForTimeout(200);
    const values = await site
      .locator("input")
      .evaluateAll((inputs) => inputs.map((i) => i.value));
    assert.match(split ? values.slice(1).join("") : values[0], /^\d{6}$/);
  }
  await choose();
  console.log("single click selection ok");
  await p.bringToFront();
  const qr = await QRCode.toBuffer(uri.replace("Alice", "Bob"));
  await p
    .locator('input[accept="image/*"]')
    .setInputFiles({ name: "qr.png", mimeType: "image/png", buffer: qr });
  await p.getByText(/已添加 Bob/).waitFor();
  assert.equal(await btn("保存").count(), 0);
  await site.bringToFront();
  if (discovery) {
    await p.bringToFront();
    await p.locator("textarea").fill(uri.replace("Alice", "Cara"));
    await btn("预览导入").click();
    await btn("保存").click();
    await p.getByText("Example Cara", { exact: true }).waitFor();
    const handles = p.locator(".grip");
    await handles.last().dragTo(handles.first());
    const names = p.locator(".card.row b");
    await p.waitForFunction(() =>
      document.querySelector(".card.row b")?.textContent.includes("Cara"),
    );
    assert.equal((await btn("下移").count()) + (await btn("上移").count()), 0);
    await p.waitForTimeout(250);
    await p.reload();
    assert.match(await names.first().innerText(), /Cara/);
    await p.goto(origin + "/popup.html");
    assert.match(await p.locator(".account").first().innerText(), /Cara/);
    await p.setViewportSize({ width: 364, height: 600 });
    await p.evaluate(() =>
      Object.defineProperty(navigator.clipboard, "writeText", {
        value: async () => {
          window.accidentalCopy = true;
        },
      }),
    );
    const cards = p.locator(".account");
    const r1 = await cards.first().boundingBox(),
      r2 = await cards.nth(1).boundingBox();
    await p.mouse.move(r1.x + 90, r1.y + 40);
    await p.mouse.down();
    await p.mouse.move(r2.x + 90, r2.y + 50, { steps: 10 });
    assert.equal(await p.locator(".lifted").count(), 1);
    assert.notEqual(
      await cards.nth(1).evaluate((el) => el.style.transform),
      "translateY(0px)",
    );
    await p.mouse.up();
    await p.waitForTimeout(260);
    assert.match(await cards.first().innerText(), /Alice/);
    assert(!(await p.evaluate(() => window.accidentalCopy)));
    await p.reload();
    assert.match(await cards.first().innerText(), /Alice/);
    await handles.nth(1).dragTo(handles.first());
    await p.waitForTimeout(280);
    assert.match(await cards.first().innerText(), /Cara/);
    await site.goto("https://other.test/login");
    await site.bringToFront();
    await site.locator("input").first().click();
    await site.locator("html > div").waitFor();
    await site.keyboard.press("Escape");
    await p.goto(origin + "/options.html");
    await p.locator(".card.row").first().getByText("未绑定网站").waitFor();
    await site.reload();
    await choose(false, 0, true);
    await p.goto(origin + "/options.html");
    const first = p.locator(".card.row").first();
    await first.getByText("https://other.test").waitFor();
    assert.match(await first.innerText(), /Cara/);
    await site.reload();
    await choose();
    await site.goto("https://third.test/login");
    await choose(false, 0, true);
    await p.reload();
    await p
      .locator(".card.row")
      .last()
      .getByText("https://third.test")
      .waitFor();
    await site.goto("https://empty.test/login");
    await site.locator("input").first().click();
    await site.waitForTimeout(250);
    assert.equal(await site.locator("html > div").count(), 0);
    console.log(
      "animated drag in both views, persisted order, fallback, binding, site isolation and empty list ok",
    );
  } else {
    await p.goto(origin + "/popup.html");
    await btn("编辑").last().waitFor();
    assert.equal(
      (await btn("绑定本站").count()) + (await btn("填充").count()),
      0,
    );
    const next = ctx.waitForEvent("page");
    await btn("编辑").last().click();
    const editor = await next;
    await editor.waitForURL(origin + "/options.html#edit=*");
    await editor.getByLabel("账号", { exact: true }).waitFor();
    assert.equal(
      await editor.getByLabel("账号", { exact: true }).inputValue(),
      "Bob",
    );
    const remove = editor.getByRole("button", {
      name: "删除账号",
      exact: true,
    });
    await remove.waitFor();
    await editor.goBack();
    const editButtons = editor.getByRole("button", {
      name: "编辑",
      exact: true,
    });
    await editButtons.first().waitFor();
    assert.equal(await remove.count(), 0);
    assert.equal(editor.url(), origin + "/options.html");
    await editor.goForward();
    await remove.waitFor();
    await editor.goBack();
    await editButtons.first().click();
    await remove.waitFor();
    await editor.goBack();
    await editButtons.last().click();
    await remove.waitFor();
    console.log(
      "back from toolbar and list, forward and editor-only deletion control ok",
    );
    await editor
      .getByPlaceholder("https://github.com")
      .fill("https://sample.test");
    await editor.getByRole("button", { name: "保存", exact: true }).click();
    await editor.getByText(/已更新网站绑定/).waitFor();
    await editor.close();
    console.log("direct account editor ok");
    await p.goto(origin + "/options.html");
    await site.reload();
    await site.bringToFront();
    await choose(true, 1);
    console.log("QR, multiple accounts and split fields ok");
    await site.goto("https://other.test/");
    await site.locator("input").first().click();
    await site.waitForTimeout(200);
    assert.equal(await site.locator("html > div").count(), 0);
    console.log("unbound site ok");
    await p.bringToFront();
    // Exercise the disclosed fallback used if a browser has no file picker.
    await p.addInitScript(() => {
      window.showSaveFilePicker = undefined;
    });
    await p.reload();
    const dl = p.waitForEvent("download");
    await btn("导出标准备份").click();
    await p.getByText(/下载目录/).waitFor();
    assert(await btn("导出明文").isDisabled());
    await p.getByRole("checkbox").check();
    await btn("导出明文").click();
    const download = await dl;
    assert.match(download.suggestedFilename(), /^auto-2fa-plaintext-/);
    const file = await download.path();
    const lines = fs.readFileSync(file, "utf8").trim().split("\n");
    assert.equal(lines.length, 2);
    assert(!lines.join("").includes("sample.test"));
    await p.locator("input[type=file]:not([accept])").setInputFiles(file);
    await btn("保存").click();
    await p.getByText(/跳过 2 个重复项/).waitFor();
    console.log("backup and duplicate recovery ok");
    await checkQR(false);
    await p.goto(origin + "/popup.html");
    await p.getByRole("progressbar").first().waitFor();
    assert.equal(await btn("复制").count(), 0);
    // Keep test codes off the host clipboard.
    await p.evaluate(() =>
      Object.defineProperty(navigator.clipboard, "writeText", {
        value: async (value) => {
          window.testCopy = value;
        },
      }),
    );
    await p.setViewportSize({ width: 364, height: 520 });
    await checkQR(true);
    assert(!(await p.evaluate(() => window.testCopy)));
    const card = p.locator(".account").first();
    await card.click({ position: { x: 95, y: 30 } });
    await p.getByText("已复制验证码").waitFor();
    assert.match(await p.evaluate(() => window.testCopy), /^\d{6}$/);
    await p.getByText("已复制验证码").waitFor({ state: "hidden" });
    assert.match(await p.locator("main").innerText(), /\d{3} \d{3}/);
    assert.equal(await p.getByRole("progressbar").count(), 2);
    assert(!(await p.locator("main").innerText()).includes("秒后更新"));
    console.log("popup ok");
    await p.goto(origin + "/options.html");
    await btn("编辑").first().click();
    await btn("删除账号").click();
    await p.getByText("已删除", { exact: true }).waitFor();
    assert.equal(await btn("编辑").count(), 1);
    await p.reload();
    await btn("编辑").first().waitFor();
    assert.equal(await btn("编辑").count(), 1);
    console.log("confirmed removal of one test account ok");
  }
} finally {
  await ctx.close();
  fs.rmSync(dir, { recursive: true, force: true });
}
