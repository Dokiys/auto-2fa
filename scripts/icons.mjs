import { chromium } from "playwright";
import fs from "node:fs";
const browser = await chromium.launch({ channel: "chromium", headless: true });
try {
  const page = await browser.newPage();
  const src =
    "data:image/svg+xml;base64," +
    fs.readFileSync("public/lock.svg").toString("base64");
  for (const size of [16, 32, 48, 128]) {
    const data = await page.evaluate(
      async ({ src, size }) => {
        const image = new Image();
        image.src = src;
        await image.decode();
        const c = document.createElement("canvas");
        c.width = c.height = size;
        c.getContext("2d").drawImage(image, 0, 0, size, size);
        return c.toDataURL().split(",")[1];
      },
      { src, size },
    );
    fs.writeFileSync("public/" + size + ".png", Buffer.from(data, "base64"));
  }
} finally {
  await browser.close();
}
