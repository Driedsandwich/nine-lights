import { test, expect, devices } from "@playwright/test";
import { MsgSend } from "cosmjs-types/cosmos/bank/v1beta1/tx";
import { ADDRESS, CHAIN, MSG_SEND, chainMove, stubDiana, stubWallet } from "./fixture.mjs";

const connect = (page) => page.getByRole("button", { name: "Connect QoreX" }).click();
const tile = (page, name) => page.getByRole("button", { name: new RegExp(`^Tile ${name},`) });
const verifyCount = (page, count) => expect(page.getByText(`${count} / 3 verified`)).toBeVisible();

async function playMove(page, name) {
  await tile(page, name).click();
  await page.getByRole("button", { name: "Sign move" }).click();
}

test("signs one native self-send per move and shares an independently rebuilt board", async ({ page, browser }) => {
  const ledger = [];
  const outgoing = [];
  await stubDiana(page, ledger);
  await stubWallet(page, (request) => {
    outgoing.push(request);
    const record = chainMove({ memo: request.memo, number: 49 + outgoing.length });
    // The fixture includes several plausible-looking records that must never change the board.
    if (outgoing.length === 1) {
      const memo = request.memo.replace("tile A1", "tile A2");
      const otherAddress = ADDRESS.replace(/qq$/, "aa");
      const wrongRun = memo.replace(/[a-f0-9]{32}/, "f".repeat(32));
      const noise = Array.from({ length: 27 }, (_, index) =>
        chainMove({ memo: "an unrelated transfer", number: index, hash: (index + 100).toString(16).padStart(64, "0") }));
      ledger.push(
        ...noise,
        chainMove({ memo: wrongRun, number: 46 }),
        chainMove({ memo, number: 47, verified: false, extension: true }),
        chainMove({ memo, number: 44, extension: false }),
        chainMove({ memo, number: 48, signer: otherAddress }),
        chainMove({ memo, number: 49, amount: "2" }),
      );
    }
    ledger.push(record);
    return { code: 0, shield: "pending", txHash: record.tx_response.txhash };
  });
  // Start before the fixture's moves and still use a fixed latest height for pagination.
  await page.route("**/blocks/latest", (route) => route.fulfill({
    json: { sdk_block: { header: { chain_id: CHAIN, height: outgoing.length ? "11061054" : "11061000" } } },
    headers: { "access-control-allow-origin": "*" },
  }));

  await page.goto("./");
  await expect(page).toHaveURL(/\/nine-lights\/$/);
  await expect(page.getByText("4 / 9 lit")).toBeVisible();
  await expect(tile(page, "A1")).toBeDisabled();
  if (process.env.CAPTURE_MEDIA) await saveScreenshot(page, "01-puzzle.png");
  await connect(page);
  await expect(page.getByRole("heading", { name: "Choose tile 1 of 3" })).toBeVisible();
  expect(await page.evaluate(() => window.qorexCalls.slice(0, 2))).toEqual([["enable", CHAIN], ["getKey", CHAIN]]);

  for (const [index, name] of ["A1", "B2", "C2"].entries()) {
    await playMove(page, name);
    await verifyCount(page, index + 1);
    const request = outgoing[index];
    expect(request.chainId).toBe(CHAIN);
    expect(request.memo).toMatch(new RegExp(`^Nine Lights v1 \\| [0-9a-f]{32} \\| move ${index + 1} \\| tile ${name}$`));
    expect(request.messages).toHaveLength(1);
    expect(request.messages[0].typeUrl).toBe(MSG_SEND);
    expect(MsgSend.decode(Uint8Array.from(request.messages[0].value))).toEqual({
      fromAddress: ADDRESS, toAddress: ADDRESS, amount: [{ denom: "uqor", amount: "1" }],
    });
    if (index === 0) {
      await expect(page.getByText("5 / 9 lit")).toBeVisible();
      if (process.env.CAPTURE_MEDIA) await saveScreenshot(page, "02-verified-move.png", true);
      await page.reload();
      await connect(page);
      await verifyCount(page, 1);
    }
  }

  expect(outgoing).toHaveLength(3);
  await expect(page.getByRole("heading", { name: "All lights out." })).toBeVisible();
  await page.getByRole("button", { name: "Share solved board" }).click();
  const input = page.getByRole("textbox");
  const link = await input.inputValue();
  expect(new URL(link).pathname).toBe("/nine-lights/");
  expect(new URL(link).searchParams.get("through")).toBe("11061052");
  if (process.env.CAPTURE_MEDIA) await saveScreenshot(page, "03-solved.png", true);

  const spectator = await browser.newPage();
  const queries = [];
  await stubDiana(spectator, ledger, { queries });
  await spectator.goto(link);
  await expect(spectator.getByRole("heading", { name: "Replay solved board." })).toBeVisible();
  expect(await spectator.evaluate(() => window.qorex)).toBeUndefined();
  expect(queries.every((query) => query.includes("tx.height<=11061052"))).toBe(true);
  await expect(spectator.getByRole("link", { name: "Move 3 transaction in explorer (select Testnet)" })).toBeVisible();
  for (let index = 0; index < 3; index++) await spectator.getByRole("button", { name: "Previous" }).click();
  await expect(spectator.getByText("4 / 9 lit")).toBeVisible();
  await spectator.getByRole("button", { name: "Next move" }).click();
  await expect(spectator.getByText("5 / 9 lit")).toBeVisible();
  if (process.env.CAPTURE_MEDIA) await saveScreenshot(spectator, "04-public-replay.png", true);
  await spectator.close();
});

test("rejects a wallet's shielded claim when the Diana receipt has no hybrid verification", async ({ page }) => {
  const ledger = [];
  await stubDiana(page, ledger);
  await stubWallet(page, ({ memo }) => {
    const record = chainMove({ memo, number: 50, verified: false });
    ledger.push(record);
    return { code: 0, shield: "shielded", txHash: record.tx_response.txhash };
  });
  await page.goto("./");
  await connect(page);
  await playMove(page, "A1");
  await expect(page.getByRole("alert")).toContainText("did not contain a verified");
  await expect(page.getByText("4 / 9 lit")).toBeVisible();
  await verifyCount(page, 0);
});

test("keeps an ambiguous broadcast pending across reload until Diana indexes it", async ({ page }) => {
  const ledger = [];
  const waitForIndex = new Set();
  let requests = 0;
  await stubDiana(page, ledger, { waitForIndex });
  await stubWallet(page, ({ memo }) => {
    requests += 1;
    const record = chainMove({ memo, number: 50 });
    ledger.push(record);
    waitForIndex.add(record.tx_response.txhash);
    return { interrupted: true };
  });
  await page.goto("./");
  await connect(page);
  await playMove(page, "A1");
  await expect(page.getByRole("alert")).toContainText("Wallet connection interrupted");
  await page.reload();
  await connect(page);
  await expect(page.getByRole("heading", { name: "Move awaiting verification" })).toBeVisible();
  await verifyCount(page, 0);
  await expect(tile(page, "A1")).toBeDisabled();
  waitForIndex.clear();
  await page.getByRole("button", { name: "Check chain" }).click();
  await verifyCount(page, 1);
  expect(requests).toBe(1);
});

test("offers a wallet install path and validates replay parameters locally", async ({ page }) => {
  await page.goto("./");
  await connect(page);
  await expect(page.getByRole("alert")).toContainText("QoreX mobile dApp browser");
  await page.goto("./?replay=invalid&run=bad&from=1&through=5");
  await expect(page.getByRole("heading", { name: "Invalid replay link" })).toBeVisible();
});

test("ignores a declined approval and guards a mobile account change before signing", async ({ browser, baseURL }) => {
  const { defaultBrowserType, ...phoneOptions } = devices["iPhone 13"];
  const phone = await browser.newPage(phoneOptions);
  await stubDiana(phone, []);
  let sends = 0;
  await stubWallet(phone, () => { sends += 1; return { reject: true }; });
  await phone.goto(baseURL);
  const width = await phone.evaluate(() => ({ document: document.documentElement.scrollWidth, viewport: innerWidth }));
  expect(width.document).toBeLessThanOrEqual(width.viewport);
  await connect(phone);
  await playMove(phone, "A1");
  await expect(phone.getByRole("alert")).toContainText("declined");
  await verifyCount(phone, 0);
  await phone.evaluate(() => { window.fixtureAddress = window.fixtureAddress ?? "qor1other"; });
  await playMove(phone, "B2");
  await expect(phone.getByRole("alert")).toContainText("account changed");
  expect(sends).toBe(1);
  if (process.env.CAPTURE_MEDIA) {
    await phone.evaluate(() => { delete window.fixtureAddress; });
    await phone.reload();
    await connect(phone);
    await tile(phone, "A1").click();
    await saveMobileScreenshot(browser, phone);
  }
  await phone.close();
});

test("resumes the new attempt after a late wallet reply in another tab", async ({ page, context }) => {
  const ledger = [];
  const approval = Promise.withResolvers();
  await stubDiana(page, ledger);
  await stubWallet(page, () => approval.promise);
  await page.goto("./");
  await connect(page);
  await playMove(page, "A1");
  await expect(page.getByText("Approve the move in QoreX…")).toBeVisible();

  const next = await context.newPage();
  await stubDiana(next, ledger);
  await stubWallet(next, ({ memo }) => {
    const entry = chainMove({ memo, number: 50 });
    ledger.push(entry);
    return { code: 0, txHash: entry.tx_response.txhash };
  });
  await next.goto("./");
  await connect(next);
  await next.getByRole("button", { name: "Start a new attempt" }).click();
  await playMove(next, "B2");
  await verifyCount(next, 1);

  approval.resolve({ reject: true });
  await expect(page.getByRole("alert")).toContainText("declined");
  await next.reload();
  await connect(next);
  await verifyCount(next, 1);
  await expect(next.getByRole("listitem").first()).toContainText("Tile B2");
});

async function demoLabel(page) {
  await page.evaluate(() => {
    const label = document.createElement("aside");
    label.textContent = "SIMULATED QOREX & DIANA";
    label.style.cssText = "position:fixed;right:12px;bottom:12px;z-index:10;padding:7px 10px;background:#26382c;border:1px solid #658b72;border-radius:5px;color:#d5f3de;font:11px monospace";
    document.body.append(label);
  });
}

async function saveScreenshot(page, name, simulated = false) {
  if (simulated) await demoLabel(page);
  await page.screenshot({ path: `media/${name}`, animations: "disabled" });
  if (simulated) await page.locator("aside").evaluate((label) => label.remove());
}

async function saveMobileScreenshot(browser, phone) {
  const screen = await phone.screenshot({ animations: "disabled", fullPage: true, scale: "css" });
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
  // Capture a 16:9 frame around the actual phone viewport, without widening the app.
  await page.setContent(`
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <style>
      body{margin:0;background:#0b110e;color:#eef3eb;font-family:system-ui;display:grid;grid-template-columns:1fr 1fr;align-items:center;height:810px}
      main{padding:100px 0 100px 110px}
      p{color:#b9f0cc;font:16px monospace;letter-spacing:.13em}
      h1{font-size:88px;line-height:.95;letter-spacing:-.075em;margin:24px 0}
      img{height:735px;width:auto;justify-self:center;border:2px solid #4b6b56;border-radius:22px;box-shadow:0 18px 80px #0008}
    </style>
    <main><p>NINE LIGHTS</p><h1>QoreX on mobile.</h1><p>SIMULATED QOREX &amp; DIANA</p></main>
    <img alt="Nine Lights in a phone-sized browser" src="data:image/png;base64,${screen.toString("base64")}">
  `);
  await page.locator("img").evaluate((image) => image.decode());
  await page.screenshot({ path: "media/05-mobile.png", animations: "disabled", scale: "css" });
  await page.close();
}
