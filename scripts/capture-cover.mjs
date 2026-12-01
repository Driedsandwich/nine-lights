import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const source = new URL("../media/cover.html", import.meta.url);
const output = fileURLToPath(new URL("../media/cover.png", import.meta.url));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(source.href);
  await page.screenshot({ path: output, animations: "disabled" });
  console.log("Captured media/cover.png (1600×900)");
} finally {
  await browser.close();
}
