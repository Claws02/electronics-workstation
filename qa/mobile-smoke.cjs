/**
 * Mobile smoke test: serves dist/ under /electronics-workstation/ (like GitHub Pages)
 * and drives the app on phone and desktop viewports with Playwright.
 *
 *   npm run build && npm run qa:mobile
 *
 * Requires the `playwright` package and a Chromium build (locally: `npx playwright install chromium`).
 * Screenshots go to qa/shots/ (git-ignored).
 */
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium, devices } = require("playwright");

const ROOT = path.resolve(__dirname, "..", "dist");
const BASE = "/electronics-workstation/";
const SHOTS = path.join(__dirname, "shots");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };

function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = decodeURIComponent(req.url.split("?")[0]);
      if (!url.startsWith(BASE)) { res.writeHead(404); return res.end(); }
      let file = path.join(ROOT, url.slice(BASE.length) || "index.html");
      if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
      if (fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
      res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, () => resolve(server));
  });
}

const failures = [];
const check = (cond, msg) => { if (!cond) failures.push(msg); };

const PHONES = [
  ["small-320", { viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }],
  ["iphone-13", devices["iPhone 13"]],
  ["pixel-7", devices["Pixel 7"]]
];

async function overflowing(page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const bad = [];
    if (document.documentElement.scrollWidth > vw + 1) bad.push(`document scrollWidth ${document.documentElement.scrollWidth} > ${vw}`);
    for (const el of document.querySelectorAll(".main button, .main input, .main select, .main a, .mobile-header *")) {
      const r = el.getBoundingClientRect();
      if (r.width && (r.right > vw + 1 || r.left < -1)) bad.push(`${el.tagName}.${el.className} spans ${Math.round(r.left)}–${Math.round(r.right)} (vw ${vw})`);
    }
    return bad;
  });
}

async function smallTargets(page) {
  return page.evaluate(() => [...document.querySelectorAll(".main button, .mobile-header button")]
    .filter((el) => el.offsetParent !== null)
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .filter(({ r }) => r.height < 40)
    .map(({ el, r }) => `${el.className || el.tagName} ${Math.round(r.height)}px`));
}

async function phoneRun(browser, origin, name, device) {
  const ctx = await browser.newContext(device);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const tag = (msg) => `[${name}] ${msg}`;
  await page.goto(origin + BASE, { waitUntil: "networkidle" });

  // Layout
  check(await page.locator(".mobile-header").isVisible(), tag("mobile header not visible"));
  check(!(await page.locator(".topbar").isVisible()), tag("desktop top bar should be hidden"));
  check(!(await page.locator("#app-drawer").isVisible()), tag("drawer should start closed"));
  for (const o of await overflowing(page)) failures.push(tag(`discover overflow: ${o}`));
  for (const t of await smallTargets(page)) failures.push(tag(`tap target < 40px: ${t}`));
  const inputSize = await page.locator(".searchbox input").evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  check(inputSize >= 16, tag(`search input font ${inputSize}px (<16px zooms on iOS)`));
  await page.screenshot({ path: path.join(SHOTS, `${name}-discover.png`), fullPage: true });

  // Every candidate card exposes its Compare button on screen, and toggling updates the header badge
  const buttons = page.locator(".select-button");
  const count = await buttons.count();
  check(count >= 4, tag(`expected >= 4 compare buttons, found ${count}`));
  const badge = page.locator(".mobile-compare span");
  const before = Number(await badge.innerText());
  const addBtn = page.locator(".select-button:not(.selected)").first();
  await addBtn.scrollIntoViewIfNeeded();
  await addBtn.tap();
  check(Number(await badge.innerText()) === before + 1, tag("compare badge did not increment after tap"));

  // Drawer: open, Escape closes and returns focus
  const menu = page.getByRole("button", { name: "Open navigation menu" });
  await menu.tap();
  await page.waitForTimeout(300);
  check(await page.locator("#app-drawer").isVisible(), tag("drawer did not open"));
  check(await page.locator(".drawer-close").isVisible(), tag("drawer close button not visible"));
  check((await menu.getAttribute("aria-expanded")) === "true", tag("aria-expanded not true when open"));
  check(await page.evaluate(() => document.body.classList.contains("drawer-open")), tag("page scroll not locked while drawer open"));
  await page.screenshot({ path: path.join(SHOTS, `${name}-drawer.png`) });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  check(!(await page.locator("#app-drawer").isVisible()), tag("Escape did not close drawer"));
  check(await menu.evaluate((el) => el === document.activeElement), tag("focus not returned to menu button"));

  // Drawer: scrim tap closes
  await menu.tap();
  await page.waitForTimeout(300);
  await page.mouse.click(device.viewport.width - 10, device.viewport.height / 2);
  await page.waitForTimeout(300);
  check(!(await page.locator("#app-drawer").isVisible()), tag("scrim tap did not close drawer"));

  // Navigate every page through the drawer
  for (const [label, title, shot] of [["Component library", "Library", "library"], ["Development roadmap", "Roadmap", "roadmap"], ["Compare components", "Comparison", "compare"]]) {
    await menu.tap();
    await page.waitForTimeout(300);
    await page.locator("#app-drawer").getByRole("button", { name: new RegExp(label) }).tap();
    await page.waitForTimeout(300);
    check((await page.locator(".mobile-title").innerText()) === title, tag(`title not '${title}' after navigating`));
    check(!(await page.locator("#app-drawer").isVisible()), tag(`drawer stayed open after choosing ${label}`));
    for (const o of await overflowing(page)) failures.push(tag(`${shot} overflow: ${o}`));
    for (const t of await smallTargets(page)) failures.push(tag(`${shot} tap target < 40px: ${t}`));
    await page.screenshot({ path: path.join(SHOTS, `${name}-${shot}.png`), fullPage: true });
  }

  // Comparison cards label each value with its part number, all on screen
  const labels = await page.locator(".comparison-table tbody tr").first().locator("td[data-label]").evaluateAll((tds) => tds.map((td) => td.dataset.label));
  check(labels.length >= 2 && labels.every(Boolean), tag(`comparison values missing part labels: ${JSON.stringify(labels)}`));

  check(errors.length === 0, tag(`console errors: ${errors.join(" | ")}`));
  await ctx.close();
}

async function desktopRun(browser, origin) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(origin + BASE, { waitUntil: "networkidle" });
  check(await page.locator("#app-drawer").isVisible(), "[desktop] sidebar not visible");
  check(!(await page.locator(".mobile-header").isVisible()), "[desktop] mobile header should be hidden");
  check(!(await page.locator(".drawer-close").isVisible()), "[desktop] drawer close button should be hidden");
  check(await page.locator(".table-wrap thead").isVisible(), "[desktop] explorer should still be a table");
  await page.screenshot({ path: path.join(SHOTS, "desktop-discover.png") });

  // Home-screen install assets resolve under the Pages sub-path
  const manifestHref = await page.locator('link[rel="manifest"]').getAttribute("href");
  const manifestUrl = new URL(manifestHref, page.url()).href;
  const res = await page.request.get(manifestUrl);
  check(res.ok(), `[install] manifest ${manifestUrl} -> ${res.status()}`);
  if (res.ok()) {
    const manifest = await res.json();
    for (const icon of manifest.icons) {
      const r = await page.request.get(new URL(icon.src, manifestUrl).href);
      check(r.ok(), `[install] icon ${icon.src} -> ${r.status()}`);
    }
    check(manifest.display === "standalone", "[install] manifest display should be standalone");
  }
  const touch = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
  check((await page.request.get(new URL(touch, page.url()).href)).ok(), "[install] apple-touch-icon missing");
  await page.close();
}

(async () => {
  if (!fs.existsSync(path.join(ROOT, "index.html"))) { console.error("dist/ not found. Run `npm run build` first."); process.exit(2); }
  fs.mkdirSync(SHOTS, { recursive: true });
  const server = await serve();
  const origin = `http://localhost:${server.address().port}`;
  const browser = await chromium.launch();
  try {
    for (const [name, device] of PHONES) await phoneRun(browser, origin, name, device);
    await desktopRun(browser, origin);
  } finally {
    await browser.close();
    server.close();
  }
  if (failures.length) {
    console.error(`FAIL (${failures.length})\n` + failures.map((f) => "  - " + f).join("\n"));
    process.exit(1);
  }
  console.log(`PASS: ${PHONES.length} phone viewports + desktop. Screenshots in qa/shots/.`);
})();
