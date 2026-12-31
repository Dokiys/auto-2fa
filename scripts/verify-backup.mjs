import { chromium } from "playwright";
import assert from "node:assert/strict";
import path from "node:path";
const dir = path.resolve(".output/chrome-mv3");
const ctx = await chromium.launchPersistentContext("", {
  channel: "chromium",
  headless: true,
  args: ["--disable-extensions-except=" + dir, "--load-extension=" + dir],
});
try {
  ctx.setDefaultTimeout(3500);
  const sw =
    ctx.serviceWorkers()[0] || (await ctx.waitForEvent("serviceworker"));
  const manifest = await sw.evaluate(() => chrome.runtime.getManifest());
  assert.match(
    manifest.content_security_policy?.extension_pages ?? "",
    /connect-src 'none'/,
  );
  assert.deepEqual(
    await sw.evaluate(async () => (await chrome.permissions.getAll()).origins),
    [],
  );
  const p = await ctx.newPage();
  const url = sw.url().replace("background.js", "options.html");
  const downloads = [],
    online = [];
  ctx.on("request", (r) => {
    if (/^https?:/.test(r.url())) online.push(r.method());
  });
  p.on("download", (file) => downloads.push(file));
  p.on("dialog", (d) => d.dismiss());
  await p.goto(url);
  await p.locator("#language").selectOption("en");
  const btn = (name, page = p) =>
    page.getByRole("button", { name, exact: true });
  const uri =
    "otpauth://totp/Example:Alice?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=Example";
  async function add(page, name) {
    await page.locator("textarea").fill(uri.replace("Alice", name));
    await btn("Preview import", page).click();
    await btn("Save", page).click();
    await page.getByText("Example " + name, { exact: true }).waitFor();
  }
  await add(p, "Alice");
  assert.deepEqual(
    await sw.evaluate(async () => (await chrome.permissions.getAll()).origins),
    [],
  );
  await p.evaluate(() => {
    chrome.permissions.request = async (request) => {
      window.newSiteRequest = request;
      return false;
    };
  });
  await btn("Enable site discovery").click();
  await p.getByText(/Discovery is off/).waitFor();
  assert.deepEqual(await p.evaluate(() => window.newSiteRequest), {
    origins: ["https://*/*"],
  });
  assert.deepEqual(
    await sw.evaluate(
      async () => await chrome.scripting.getRegisteredContentScripts(),
    ),
    [],
  );
  await p.reload();
  await p.getByText("Example Alice", { exact: true }).waitFor();
  // Only the native picker is replaced. The browser supplies a real writable
  // file in this disposable profile's origin-private file system.
  await p.evaluate(() => {
    window.calls = 0;
    window.showSaveFilePicker = async ({ suggestedName }) => {
      window.calls++;
      if (window.abortSave) throw new DOMException("Cancelled", "AbortError");
      const root = await navigator.storage.getDirectory();
      window.backupFile = await root.getFileHandle(suggestedName, {
        create: true,
      });
      return window.backupFile;
    };
  });
  const show = async () => {
    await btn("Export standard backup").click();
    const dialog = p.getByRole("dialog");
    await dialog.waitFor();
    assert.match(await dialog.innerText(), /unencrypted/i);
    assert.doesNotMatch(await dialog.innerText(), /otpauth:|GEZDGNBV/);
    assert(await btn("Export plaintext").isDisabled());
    return dialog;
  };
  const dialog = await show();
  await p.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await show();
  await dialog.getByRole("checkbox").check();
  await btn("Cancel").click();
  assert.equal(await p.evaluate(() => window.calls), 0);
  assert.equal(downloads.length, 0);
  const confirm = async () => {
    await dialog.getByRole("checkbox").check();
    await btn("Export plaintext").click();
    await dialog.waitFor({ state: "hidden" });
  };
  await show();
  await p.evaluate(() => (window.abortSave = true));
  await confirm();
  assert.equal(await p.evaluate(() => window.calls), 1);
  assert.equal(downloads.length, 0);
  await p.evaluate(() => {
    window.abortSave = false;
    window.realPicker = window.showSaveFilePicker;
    window.showSaveFilePicker = async () => {
      throw new DOMException("test", "NotAllowedError");
    };
  });
  await show();
  await confirm();
  await p.getByText(/Could not write the backup/).waitFor();
  assert.equal(downloads.length, 0);
  await p.evaluate(() => (window.showSaveFilePicker = window.realPicker));
  await show();
  await confirm();
  await p.getByText(/Backup saved/).waitFor();
  assert(
    await p.evaluate(async () => {
      const file = await window.backupFile.getFile();
      return (
        /^auto-2fa-plaintext-\d{4}-\d{2}-\d{2}\.txt$/.test(file.name) &&
        (await file.text()) ===
          "otpauth://totp/Example:Alice?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=Example&algorithm=SHA1&digits=6&period=30\n"
      );
    }),
    "Export should contain only the standard OTPAuth record.",
  );
  await show();
  const peer = await ctx.newPage();
  await peer.goto(url);
  await add(peer, "Bob");
  await p.bringToFront();
  await confirm();
  await p.getByText(/accounts changed/i).waitFor();
  assert(
    await p.evaluate(
      async () =>
        !(await (await window.backupFile.getFile()).text()).includes("Bob"),
    ),
  );
  assert.equal(downloads.length, 0);
  await p.reload();
  const upload = p.locator("input[type=file]:not([accept])");
  const read = (buffer) =>
    upload.setInputFiles({
      name: "backup.txt",
      mimeType: "text/plain",
      buffer,
    });
  const raw = p.locator("textarea");
  assert.equal(await raw.getAttribute("autocomplete"), "off");
  assert.equal(await raw.getAttribute("spellcheck"), "false");
  await read(Buffer.alloc(4 * 1024 * 1024 + 1));
  await p.getByText(/4 MiB/).waitFor();
  await read(Buffer.from((uri + "\n").repeat(1001)));
  await p.getByText(/1,000/).waitFor();
  await read(
    Buffer.from(
      uri.replace("Alice", "Other") + "\r\n\r\n" + uri + "&secret=MY",
    ),
  );
  await p.getByText(/Invalid TOTP record on line 3/).waitFor();
  assert.equal(await btn("Save").count(), 0);
  assert.equal(await p.locator(".sortable").count(), 2);
  assert.doesNotMatch(await p.locator("body").innerText(), /GEZDGNBV/);
  await read(
    Buffer.from("\uFEFF" + uri + "\r\n" + uri.replace("Alice", "Bob") + "\n"),
  );
  await btn("Save").click();
  await p.getByText(/Skipped 2 duplicates/).waitFor();
  assert.equal(await p.locator(".sortable").count(), 2);
  console.log(
    "Size and count limits, invalid batch atomicity, CRLF, BOM, duplicate recovery and no HTTP requests passed.",
  );
  assert.deepEqual(online, []);
  console.log(
    "Export acknowledgement, Escape, cancel, picker dismissal, local file contents and concurrent account change passed.",
  );
} finally {
  await ctx.close();
}
