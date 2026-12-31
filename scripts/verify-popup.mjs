import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import os from "node:os";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "auto2fa-smoke-"));
fs.cpSync(".output/chrome-mv3", dir, { recursive: true });
const mf = dir + "/manifest.json";
const manifest = JSON.parse(fs.readFileSync(mf));
assert(!manifest.host_permissions);
manifest.host_permissions = ["https://sample.test/*"];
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

  await sw.evaluate(() => chrome.action.openPopup());
  await p.waitForTimeout(350);
  const cdp = await ctx.newCDPSession(p);

  const find = async () =>
    (await cdp.send("Target.getTargets")).targetInfos.find(
      (t) => t.url === origin + "/popup.html",
    );
  const target = await find();
  const { sessionId } = await cdp.send("Target.attachToTarget", {
    targetId: target.targetId,
    flatten: false,
  });
  let id = 0;
  function send(method, params) {
    return new Promise((resolve, reject) => {
      const sequence = ++id;
      function receive(ev) {
        const data = JSON.parse(ev.message);
        if (data.id !== sequence || ev.sessionId !== sessionId) return;
        cdp.off("Target.receivedMessageFromTarget", receive);
        if (data.error) reject(Error(data.error.message));
        else resolve(data.result);
      }
      cdp.on("Target.receivedMessageFromTarget", receive);
      cdp
        .send("Target.sendMessageToTarget", {
          sessionId,
          message: JSON.stringify({ method, id: sequence, params }),
        })
        .catch(reject);
    });
  }
  async function run(expression) {
    return (await send("Runtime.evaluate", { expression, returnByValue: true }))
      .result.value;
  }
  await run('document.querySelector(".qr-icon").click()');
  await p.waitForTimeout(180);
  assert(await run('!!document.querySelector("dialog[open] canvas")'));
  for (const type of ["rawKeyDown", "keyUp"]) {
    if (await find())
      await send("Input.dispatchKeyEvent", {
        type,
        key: "Escape",
        code: "Escape",
        windowsVirtualKeyCode: 27,
        nativeVirtualKeyCode: 53,
      });
  }
  await p.waitForTimeout(200);
  assert(await find(), "toolbar popup closed on first Escape");
  assert(
    await run(
      '!document.querySelector("dialog[open]") && !!document.querySelector(".account")',
    ),
  );
  console.log("toolbar popup stayed open and QR closed");
  void send("Input.dispatchKeyEvent", {
    type: "rawKeyDown",
    key: "Escape",
    code: "Escape",
    windowsVirtualKeyCode: 27,
    nativeVirtualKeyCode: 53,
  }).catch(() => {});
  await p.waitForTimeout(300);
  assert(!(await find()), "second Escape did not close toolbar popup");
  console.log("second Escape closed the toolbar popup");
} finally {
  await ctx.close();
  fs.rmSync(dir, { force: true, recursive: true });
}
