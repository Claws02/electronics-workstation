/**
 * Mobile smoke test: serves dist/ under /electronics-workstation/ (like GitHub Pages)
 * and drives the real app on phone and desktop viewports with Playwright.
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
const pause = (page) => page.waitForTimeout(300);

const PHONES = [
  ["small-320", { viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }],
  ["iphone-13", devices["iPhone 13"]],
  ["pixel-7", devices["Pixel 7"]]
];

async function layoutProblems(page, label) {
  const problems = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const bad = [];
    if (document.documentElement.scrollWidth > vw + 1) bad.push(`document scrollWidth ${document.documentElement.scrollWidth} > ${vw}`);
    for (const el of document.querySelectorAll(".main button, .main input, .main select, .main textarea, .main a, .mobile-header *")) {
      const r = el.getBoundingClientRect();
      if (r.width && (r.right > vw + 1 || r.left < -1)) bad.push(`overflow ${el.tagName}.${el.className} spans ${Math.round(r.left)}–${Math.round(r.right)} (vw ${vw})`);
    }
    for (const el of document.querySelectorAll(".main button, .mobile-header button")) {
      const r = el.getBoundingClientRect();
      if (el.offsetParent !== null && r.width && r.height < 40) bad.push(`tap target ${el.className || el.tagName} "${el.textContent.trim().slice(0, 24)}" ${Math.round(r.height)}px`);
    }
    for (const el of document.querySelectorAll(".main input:not([type=checkbox]), .main select, .main textarea")) {
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if (el.offsetParent !== null && fs < 16) bad.push(`input font ${fs}px (<16px zooms on iOS): ${el.id || el.className}`);
    }
    return bad;
  });
  for (const p of problems) failures.push(`${label} ${p}`);
}

async function openDrawerAndGo(page, label) {
  await page.getByRole("button", { name: "Open navigation menu" }).tap();
  await pause(page);
  await page.locator("#app-drawer").getByRole("button", { name: new RegExp(label) }).tap();
  await pause(page);
}

async function phoneRun(browser, origin, name, device) {
  const ctx = await browser.newContext(device);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const tag = (msg) => `[${name}] ${msg}`;
  const title = () => page.locator(".mobile-title").innerText();
  await page.goto(origin + BASE, { waitUntil: "networkidle" });

  // 1. Home: describe an idea, get a matched reference design, start a project
  check((await title()) === "Projects", tag("home title should be Projects"));
  check(!(await page.locator(".topbar").isVisible()), tag("desktop top bar should be hidden"));
  check(!(await page.locator("#app-drawer").isVisible()), tag("drawer should start closed"));
  await layoutProblems(page, tag("home"));
  await page.screenshot({ path: path.join(SHOTS, `${name}-1-home.png`), fullPage: true });
  await page.getByRole("button", { name: /FPV quadcopter/ }).tap();
  await page.locator(".match.top").waitFor();
  check((await page.locator(".match.top strong").innerText()) === "Multirotor drone", tag("idea should match Multirotor drone"));
  await layoutProblems(page, tag("home+matches"));
  await page.screenshot({ path: path.join(SHOTS, `${name}-2-matches.png`), fullPage: true });
  await page.locator(".match.top").getByRole("button", { name: /Start project/ }).tap();
  await pause(page);

  // 2. Project page: building blocks + regulator sizing wizard
  check(/^#\/projects\/.+/.test(new URL(page.url()).hash), tag("should navigate to the project"));
  check((await page.locator(".block-card").count()) >= 8, tag("drone project should list its building blocks"));
  await layoutProblems(page, tag("project"));
  const wizard = page.locator(".block-card", { hasText: "Electronics power rail" }).locator(".wizard");
  await wizard.getByLabel("Cells in series").fill("6");
  await wizard.getByLabel("Rail voltage you need (V)").fill("5");
  await wizard.getByLabel("Continuous load (A)").fill("2");
  check(/18–25\.2 V/.test(await wizard.locator(".derived").innerText()), tag("6S input range should be 18–25.2 V"));
  check(/2\.5 A/.test(await wizard.locator(".derived").innerText()), tag("2 A + 25% should require 2.5 A"));
  check(/still open/.test(await wizard.locator(".input-checklist summary").innerText()), tag("checklist should show open inputs"));
  await wizard.getByLabel("Efficiency target (%, optional)").fill("88");
  await wizard.getByLabel("Hottest ambient (°C, optional)").fill("60");
  check(/Efficiency at least\s*88%/.test(await wizard.locator(".derived").innerText()), tag("efficiency target should become a requirement"));
  await page.screenshot({ path: path.join(SHOTS, `${name}-3-project.png`), fullPage: true });
  await wizard.getByRole("button", { name: /Use these requirements/ }).tap();
  check(await wizard.getByRole("button", { name: /Saved/ }).isVisible(), tag("wizard should confirm save"));

  // 3. Find parts from the project: derived requirements, why-breakdown, shortlist
  await page.locator(".block-card", { hasText: "Electronics power rail" }).getByRole("button", { name: /Find parts/ }).tap();
  await pause(page);
  check(/DC-DC converter/.test(await title()), tag(`parts title should be the DC-DC category, got '${await title()}'`));
  check(await page.locator(".context-banner").isVisible(), tag("project context banner missing"));
  check(/From your regulator sizing/.test(await page.locator(".requirements-card").innerText()), tag("derived requirements not shown"));
  const card = page.locator(".part-card").first();
  await card.locator(".why summary").tap();
  check((await card.locator(".why-list li").count()) >= 3, tag("why-breakdown should list the checks"));
  await layoutProblems(page, tag("parts"));
  await page.screenshot({ path: path.join(SHOTS, `${name}-4-parts.png`), fullPage: true });
  // Styling guards (a CSS regression once dropped these silently)
  const styles = await page.evaluate(() => {
    const cs = (sel) => { const el = document.querySelector(sel); return el ? getComputedStyle(el) : null; };
    return {
      searchBg: cs(".searchbox input")?.backgroundColor,
      pillPad: cs(".why .status")?.paddingLeft,
      h1Size: cs(".page-section h1")?.fontSize,
      textareaFont: cs("textarea")?.fontFamily ?? "n/a"
    };
  });
  check(styles.searchBg !== "rgb(255, 255, 255)", tag(`search input lost its dark style (${styles.searchBg})`));
  check(parseFloat(styles.pillPad) > 0, tag("status pill lost its styling"));
  check(parseFloat(styles.h1Size) >= 28, tag(`page heading too small (${styles.h1Size})`));
  check(!/mono/i.test(styles.textareaFont), tag(`textarea uses a monospace font (${styles.textareaFont})`));
  await card.getByRole("button", { name: /Add to project/ }).tap();
  check(await card.getByRole("button", { name: /Shortlisted/ }).isVisible(), tag("add-to-project should toggle to Shortlisted"));
  await page.locator(".context-banner .back-link").tap();
  await pause(page);
  check((await page.locator(".block-card.done").count()) === 1, tag("project should show 1 completed building block"));

  // 4. Persistence: reload keeps the project and shortlist
  await page.reload({ waitUntil: "networkidle" });
  check((await page.locator(".block-card.done .shortlist li").count()) === 1, tag("shortlist lost after reload"));

  // 4a. Choose the shortlisted part with a note; the choice and its snapshot survive a reload
  const powerBlock = page.locator(".block-card", { hasText: "Electronics power rail" });
  await powerBlock.locator(".shortlist").getByRole("button", { name: /^Choose / }).tap();
  check(await powerBlock.locator(".choose-form .status").first().isVisible(), tag("choose form should preview the verdict"));
  await powerBlock.getByLabel(/Why this part/).fill("QA: wide input range");
  await layoutProblems(page, tag("choose form"));
  await powerBlock.getByRole("button", { name: /Save choice/ }).tap();
  await pause(page);
  check(/Chosen:/.test(await powerBlock.locator(".decision").innerText().catch(() => "")), tag("decision should show 'Chosen:'"));
  check(/QA: wide input range/.test(await powerBlock.locator(".decision-note").innerText().catch(() => "")), tag("decision note missing"));
  check(/1 chosen/.test(await page.locator(".progress").innerText()), tag("progress should count 1 chosen"));
  await page.reload({ waitUntil: "networkidle" });
  check(await page.locator(".block-card.chosen .decision").isVisible(), tag("decision lost after reload"));
  await layoutProblems(page, tag("decision"));
  await page.screenshot({ path: path.join(SHOTS, `${name}-4a-decision.png`), fullPage: true });

  // 4b. Regulator journey: add a part from its datasheet, see the thermal estimate, compare
  await page.locator(".block-card", { hasText: "Electronics power rail" }).getByRole("button", { name: /Find parts/ }).tap();
  await pause(page);
  await page.getByRole("button", { name: /Add a part from its datasheet/ }).tap();
  await pause(page);
  check((await title()) === "Add a part", tag(`part form title, got '${await title()}'`));
  await page.getByRole("button", { name: /Save part/ }).tap();
  await pause(page);
  check(/Datasheet link must be/.test(await page.locator(".form-errors").innerText()), tag("empty form should explain what's missing"));
  await page.getByLabel("Manufacturer").fill("Acme");
  check((await page.locator(".form-errors").count()) === 0, tag("errors should clear once the user edits the form"));
  await page.getByLabel("Part number").fill("AC5V3");
  await page.getByLabel("Datasheet link").fill("https://example.com/ac5v3.pdf");
  await page.getByLabel("Input voltage range, lowest", { exact: true }).fill("4.5");
  await page.getByLabel("Input voltage range, highest", { exact: true }).fill("60");
  await page.getByLabel("Output voltage range, lowest", { exact: true }).fill("0.8");
  await page.getByLabel("Output voltage range, highest", { exact: true }).fill("28");
  await page.getByLabel("Output current rating", { exact: true }).fill("3");
  await page.getByLabel("Efficiency", { exact: true }).fill("90");
  await page.getByLabel("Thermal resistance, junction to ambient", { exact: true }).fill("40");
  await page.getByLabel("Operating junction temperature, lowest", { exact: true }).fill("-40");
  await page.getByLabel("Operating junction temperature, highest", { exact: true }).fill("125");
  await layoutProblems(page, tag("part form"));
  await page.screenshot({ path: path.join(SHOTS, `${name}-4b-partform.png`), fullPage: true });
  await page.getByRole("button", { name: /Save part/ }).tap();
  await pause(page);
  check(/DC-DC converter/.test(await title()), tag("saving should return to the parts list"));
  const mine = page.locator(".part-card", { hasText: "AC5V3" });
  check(await mine.locator(".user-pill").isVisible(), tag("new part should be marked Entered by you"));
  await mine.locator(".why summary").tap();
  const why = await mine.locator(".why-list").innerText();
  check(/Estimated junction temperature/.test(why) && /≈ 104/.test(why), tag(`thermal estimate missing or wrong: ${why.slice(0, 200)}`));
  check(/Check conditions/i.test(await mine.locator(".status").first().innerText()), tag("typical efficiency should cap the verdict at Check conditions"));
  await page.screenshot({ path: path.join(SHOTS, `${name}-4c-mypart.png`), fullPage: true });
  await mine.getByRole("button", { name: /^Compare$/ }).tap();
  await page.locator(".part-card", { hasText: "TPS54360" }).getByRole("button", { name: /^Compare$/ }).tap();
  await page.locator(".mobile-compare").tap();
  await pause(page);
  check(/entered by you/.test(await page.locator(".comparison-table").innerText()) && /unverified/.test(await page.locator(".comparison-table").innerText()), tag("compare should show source confidence"));
  await layoutProblems(page, tag("compare (journey)"));
  await page.getByRole("button", { name: "Clear all" }).tap();
  await page.reload({ waitUntil: "networkidle" });
  await openDrawerAndGo(page, "Find parts");
  check((await page.locator(".part-card", { hasText: "AC5V3" }).count()) === 1, tag("entered part should persist after reload"));
  // Edit it and delete it again so later steps see the original catalog.
  await page.locator(".part-card", { hasText: "AC5V3" }).getByRole("button", { name: /Edit/ }).tap();
  await pause(page);
  check((await page.getByLabel("Input voltage range, highest", { exact: true }).inputValue()) === "60", tag("edit form should load saved values"));
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: /Delete/ }).tap();
  await pause(page);
  check((await page.locator(".part-card", { hasText: "AC5V3" }).count()) === 0, tag("delete should remove the part"));

  // 5. Drawer behaviour
  const menu = page.getByRole("button", { name: "Open navigation menu" });
  await menu.tap();
  await pause(page);
  check(await page.locator("#app-drawer").isVisible(), tag("drawer did not open"));
  check(await page.locator(".drawer-close").isVisible(), tag("drawer close button not visible"));
  check((await menu.getAttribute("aria-expanded")) === "true", tag("aria-expanded not true when open"));
  check(await page.evaluate(() => document.body.classList.contains("drawer-open")), tag("page scroll not locked while drawer open"));
  await page.screenshot({ path: path.join(SHOTS, `${name}-5-drawer.png`) });
  await page.keyboard.press("Escape");
  await pause(page);
  check(!(await page.locator("#app-drawer").isVisible()), tag("Escape did not close drawer"));
  check(await menu.evaluate((el) => el === document.activeElement), tag("focus not returned to menu button"));
  await menu.tap();
  await pause(page);
  await page.mouse.click(device.viewport.width - 10, device.viewport.height / 2);
  await pause(page);
  check(!(await page.locator("#app-drawer").isVisible()), tag("scrim tap did not close drawer"));

  // 6. Compare: add two parts from Find parts, remove one, back button works
  await openDrawerAndGo(page, "Find parts");
  check((await title()) === "Find parts", tag("Find parts title"));
  const compareButtons = page.locator(".part-card").getByRole("button", { name: /^Compare$/ });
  await compareButtons.nth(0).tap();
  await compareButtons.nth(0).tap(); // list re-renders: next un-added part is now first
  await page.locator(".mobile-compare").tap();
  await pause(page);
  check((await page.locator(".compare-chip").count()) === 2, tag("compare should have 2 parts"));
  await layoutProblems(page, tag("compare"));
  await page.screenshot({ path: path.join(SHOTS, `${name}-6-compare.png`), fullPage: true });
  await page.locator(".compare-chip").first().getByRole("button").tap();
  check((await page.locator(".compare-chip").count()) === 1, tag("remove-from-compare failed"));
  await page.goBack();
  await pause(page);
  check((await title()) === "Find parts", tag("phone back button should return to Find parts"));

  // 6b. Unit-aware requirements: typed units, bare numbers, live verdict change
  await page.locator(".tile", { hasText: "MOSFET" }).tap();
  await pause(page);
  const vds = page.getByLabel("Drain-source voltage rating", { exact: true });
  const vdsUnit = page.getByLabel("Drain-source voltage rating, unit", { exact: true });
  const pill = () => page.locator(".part-card", { hasText: "IRLZ44N" }).locator(".status").first().innerText();
  check((await vds.inputValue()) === "30" && (await vdsUnit.inputValue()) === "V", tag("number box should hold just the number, unit on its own button"));
  // First tap lands in the number with it selected: typing replaces the old value.
  await vds.tap();
  await pause(page);
  await page.keyboard.type("60");
  await pause(page);
  check((await vds.inputValue()) === "60", tag(`first tap + typing should replace the value, got '${await vds.inputValue()}'`));
  check(/fails/i.test(await pill()), tag(`60 V should fail a 55 V abs-max part, got '${await pill()}'`));
  // Changing only the unit keeps the number: 60 mV no longer fails.
  await vdsUnit.selectOption("mV");
  await pause(page);
  check((await vds.inputValue()) === "60" && !/fails/i.test(await pill()), tag("changing the unit should keep the number and re-check"));
  await vdsUnit.selectOption("V");
  await vds.fill("40");
  await pause(page);
  check(!/fails/i.test(await pill()), tag("40 V should no longer fail"));
  // Typing a unit still works and moves to the unit button on blur.
  await vds.fill("45000mV");
  await vds.blur();
  await pause(page);
  check((await vds.inputValue()) === "45000" && (await vdsUnit.inputValue()) === "mV", tag(`typed unit should move to the unit button, got '${await vds.inputValue()}' ${await vdsUnit.inputValue()}`));
  const rds = page.getByLabel("On-resistance", { exact: true });
  await rds.fill("0.5 ma");
  await pause(page);
  check(/mA|current/.test(await rds.locator("xpath=../..").innerText()), tag("wrong-dimension unit should explain itself"));
  await page.getByLabel("On-resistance, unit", { exact: true }).selectOption("Ω");
  await rds.fill("50m");
  await pause(page);
  check(/50 mΩ/.test(await rds.locator("xpath=../..").innerText()), tag("bare prefix should read as 50 mΩ"));
  await layoutProblems(page, tag("requirement editor"));
  await page.screenshot({ path: path.join(SHOTS, `${name}-6b-requirements.png`), fullPage: true });
  await page.getByRole("button", { name: /Reset/ }).tap();
  await pause(page);
  check((await vds.inputValue()) === "30" && (await vdsUnit.inputValue()) === "V", tag(`reset should restore the 30 V template, got '${await vds.inputValue()}'`));

  // 6c. Guided intake: pick a use case, answer only its questions, get explained requirements
  const intake = page.locator(".intake-card");
  await intake.getByRole("button", { name: "Reverse-polarity protection" }).tap();
  await intake.getByRole("button", { name: /Use these requirements/ }).tap();
  await pause(page);
  check(/Highest supply voltage: needed/.test(await intake.locator("[role=alert]").innerText().catch(() => "")), tag("intake should list missing required inputs"));
  await intake.getByLabel("Highest supply voltage", { exact: true }).fill("14.4");
  await intake.getByLabel("Load current", { exact: true }).fill("5");
  await page.keyboard.press("Tab");
  await layoutProblems(page, tag("intake form"));
  await page.screenshot({ path: path.join(SHOTS, `${name}-6c-intake.png`), fullPage: true });
  await intake.getByRole("button", { name: /Use these requirements/ }).tap();
  await pause(page);
  check(/Reverse-polarity protection/.test(await intake.locator(".intake-chosen").innerText().catch(() => "")), tag("intake should show the chosen use case"));
  check(/2 of 4 given\s*· 1 assumed/.test(await intake.locator(".input-checklist summary").innerText().catch(() => "")), tag(`intake checklist should count given/assumed inputs: ${await intake.locator(".input-checklist summary").innerText().catch((e) => String(e).slice(0, 80))}`));
  check(await intake.locator(".notice-warn").isVisible(), tag("intake should show the preset's safety notes"));
  const pfet = page.locator(".part-card", { hasText: "CSD25402Q3A" });
  check(/fails/i.test(await pfet.locator(".status").first().innerText()), tag("14.4 V supply should fail a ±12 V gate rating"));
  check(await pfet.locator(".ds-pill").isVisible(), tag("datasheet part should be labelled Datasheet · unverified"));
  await pfet.locator(".why summary").tap();
  check(/Gate-source voltage rating/.test(await pfet.locator(".why-list").innerText()), tag("why list should name the gate rating"));
  await layoutProblems(page, tag("intake result"));
  await page.screenshot({ path: path.join(SHOTS, `${name}-6c-intake-result.png`), fullPage: true });
  await page.reload({ waitUntil: "networkidle" });
  check(/Reverse-polarity protection/.test(await page.locator(".intake-chosen").innerText().catch(() => "")), tag("intake answers lost after reload"));
  // Detail level: Simple hides engineering specs on cards, never the checks
  await page.getByRole("radio", { name: "Simple" }).tap();
  await pause(page);
  check(await page.locator(".part-card .more-specs").first().isVisible(), tag("Simple view should say how many specs are hidden"));
  await page.getByRole("radio", { name: "Engineering" }).tap();
  await page.getByRole("button", { name: /Reset/ }).tap();
  await pause(page);
  check(!(await page.locator(".intake-chosen").isVisible()), tag("Reset should clear the intake answers too"));

  // 7. Reference designs
  await openDrawerAndGo(page, "Reference designs");
  check((await page.locator(".reference-card").count()) >= 6, tag("reference designs list"));
  await layoutProblems(page, tag("references"));
  await page.locator(".reference-card", { hasText: "Smart relay" }).tap();
  await pause(page);
  check(/Mains voltage can kill/.test(await page.locator(".notice-warn").innerText()), tag("mains safety notice missing"));
  await layoutProblems(page, tag("reference"));
  await page.screenshot({ path: path.join(SHOTS, `${name}-7-reference.png`), fullPage: true });

  await openDrawerAndGo(page, "Roadmap");
  await layoutProblems(page, tag("roadmap"));

  // 8. Your data: export a backup, then import it back (merge) and see the preview + result
  await openDrawerAndGo(page, "Your data");
  check(/Projects\s*1/.test(await page.locator(".data-counts").first().innerText()), tag("data page should count 1 project"));
  await layoutProblems(page, tag("data"));
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Download backup/ }).tap()]);
  check(/^circuit-workstation-backup-\d{4}-\d{2}-\d{2}\.json$/.test(download.suggestedFilename()), tag(`backup file name ${download.suggestedFilename()}`));
  const file = path.join(SHOTS, `${name}-backup.json`);
  await download.saveAs(file);
  const backup = JSON.parse(fs.readFileSync(file, "utf8"));
  check(backup.format === "ciw-backup" && backup.data.projects.length === 1, tag("backup file content"));
  check(Object.keys(backup.data.projects[0].decisions || {}).length === 1, tag("backup should include the decision"));
  await page.getByLabel("Choose backup file").setInputFiles({ name: "not-a-backup.json", mimeType: "application/json", buffer: Buffer.from("{\"hello\":1}") });
  check(await page.locator(".data-card .banner-error").waitFor({ timeout: 3000 }).then(() => true, () => false), tag("a non-backup file should be refused"));
  await page.getByLabel("Choose backup file").setInputFiles(file);
  check(await page.locator(".import-preview").waitFor({ timeout: 3000 }).then(() => true, () => false), tag("import preview not shown"));
  await layoutProblems(page, tag("import preview"));
  await page.screenshot({ path: path.join(SHOTS, `${name}-8-data.png`), fullPage: true });
  await page.getByRole("button", { name: /Merge into this device/ }).tap();
  check(/Merged\. Added 0 project/.test(await page.locator(".data-card .banner[role=status]").innerText().catch(() => "")), tag("merge result should report nothing new"));
  fs.unlinkSync(file);

  // 9. Parts database: new parts with dated price and lead time, filter by group
  await openDrawerAndGo(page, "Parts database");
  check((await title()) === "Parts database", tag("parts database title"));
  check((await page.locator(".pdb-card").count()) >= 15, tag("parts database should list every part"));
  check((await page.locator(".pdb-origin.new").count()) >= 1, tag("watch-found parts should be marked New"));
  await page.locator(".pdb-card").first().locator(".pdb-more summary").tap();
  check((await page.locator(".pdb-card").first().locator(".lane").count()) >= 1, tag("specs should show where each value came from"));
  await page.locator(".tile", { hasText: "IMUs" }).tap();
  await pause(page);
  check((await page.locator(".pdb-card").count()) >= 1 && /grp=imu/.test(page.url()), tag("group filter should narrow the list"));
  await layoutProblems(page, tag("parts database"));
  await page.screenshot({ path: path.join(SHOTS, `${name}-9-partsdb.png`), fullPage: true });

  // 9b. LCSC catalog tier: loads on demand, group table with standard fields, class filter, unknowns shown as ?
  await page.getByRole("button", { name: "LCSC catalog" }).tap();
  await page.locator(".lcsc-table").waitFor({ timeout: 10000 });
  check(/tier=lcsc/.test(page.url()), tag("LCSC tier should be in the URL"));
  await page.locator(".tile", { hasText: "MOSFETs" }).tap();
  const vdsHead = page.locator(".lcsc-table thead th", { hasText: "Drain-source voltage" });
  await vdsHead.waitFor({ timeout: 5000 }).catch(() => {});
  check((await vdsHead.count()) === 1, tag("MOSFET table should show the standard fields"));
  await page.getByRole("button", { name: /^Basic/ }).tap();
  await pause(page);
  const basicRows = page.locator(".lcsc-table tbody tr");
  check((await basicRows.count()) >= 1 && (await page.locator(".lcsc-table .lcsc-cls:not(.cls-B)").count()) === 0, tag("Basic filter should leave only Basic parts"));
  check((await page.locator(".lcsc-table tbody th", { hasText: "AO3400A" }).count()) >= 1, tag("AO3400A (Basic) should be listed"));
  await page.getByLabel("Search the LCSC catalog").fill("C20917");
  await pause(page);
  check((await basicRows.count()) === 1, tag("searching an LCSC code should find that one part"));
  await layoutProblems(page, tag("lcsc catalog"));
  await page.screenshot({ path: path.join(SHOTS, `${name}-9b-lcsc.png`), fullPage: true });

  // 10. Learn: answer the quiz, add an idea, finish the card; the streak survives a reload
  await openDrawerAndGo(page, "Learn");
  check((await title()) === "Learn", tag("learn title"));
  const learn = page.locator(".learn-card");
  check(await learn.getByRole("button", { name: /Answer the quiz to finish/ }).isDisabled(), tag("finish should wait for the quiz"));
  const questions = learn.locator(".learn-quiz fieldset");
  for (let i = 0; i < await questions.count(); i++) await questions.nth(i).locator(".quiz-option").first().tap();
  check((await learn.locator(".quiz-option.right").count()) === await questions.count(), tag("each answered question should mark the right option"));
  await learn.getByLabel(/What would you build with it/).fill("QA: a tiny test rig");
  await learn.getByRole("button", { name: /Show some ideas/ }).tap();
  await layoutProblems(page, tag("learn"));
  await page.screenshot({ path: path.join(SHOTS, `${name}-10-learn.png`), fullPage: true });
  await learn.getByRole("button", { name: /Finish card/ }).tap();
  await pause(page);
  check(/^1\//.test(await page.locator(".learn-stats > div").nth(3).locator("strong").innerText()), tag("finishing a card should count it as learned"));
  await page.reload({ waitUntil: "networkidle" });
  check((await page.locator(".learn-stats > div").first().locator("strong").innerText()) === "1", tag("streak should survive a reload"));

  check(errors.length === 0, tag(`console errors: ${errors.join(" | ")}`));
  await ctx.close();
}

async function failurePaths(browser, origin) {
  // Storage blocked: a visible error, not silent data loss
  const blocked = await browser.newContext(devices["iPhone 13"]);
  await blocked.addInitScript(() => { Storage.prototype.setItem = () => { throw new Error("QuotaExceededError"); }; });
  const p1 = await blocked.newPage();
  await p1.goto(origin + BASE, { waitUntil: "networkidle" });
  check(await p1.locator(".banner-error[role=alert]").isVisible(), "[failure] storage-blocked banner not shown");
  check(await p1.locator(".banner-error").getByRole("button", { name: "Retry" }).isVisible(), "[failure] storage banner has no Retry");
  await blocked.close();

  // Corrupt saved data: start fresh, tell the user, keep a backup
  const corrupt = await browser.newContext(devices["iPhone 13"]);
  await corrupt.addInitScript(() => { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("ciw:state", "{not json"); sessionStorage.setItem("seeded", "1"); } });
  const p2 = await corrupt.newPage();
  await p2.goto(origin + BASE, { waitUntil: "networkidle" });
  check(/backup/.test(await p2.locator(".banner[role=status]").innerText().catch(() => "")), "[failure] corrupt-data notice not shown");
  const backups = await p2.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("ciw:state:backup:")));
  check(backups.length === 1, "[failure] corrupt data was not backed up");
  await corrupt.close();

  // Unknown project id: friendly empty state, no crash
  const p3 = await browser.newPage();
  await p3.goto(origin + BASE + "#/projects/does-not-exist", { waitUntil: "networkidle" });
  check(await p3.getByText("Project not found").isVisible(), "[failure] missing project should show not-found state");
  await p3.close();
}

async function desktopRun(browser, origin) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(origin + BASE + "#/parts?category=dc-dc-converter", { waitUntil: "networkidle" });
  check(await page.locator("#app-drawer").isVisible(), "[desktop] sidebar not visible");
  check(!(await page.locator(".mobile-header").isVisible()), "[desktop] mobile header should be hidden");
  check(!(await page.locator(".drawer-close").isVisible()), "[desktop] drawer close button should be hidden");
  check(await page.locator(".topbar").isVisible(), "[desktop] top bar should be visible");
  await page.screenshot({ path: path.join(SHOTS, "desktop-parts.png") });
  await page.goto(origin + BASE + "#/references/multirotor-drone", { waitUntil: "networkidle" });
  await page.screenshot({ path: path.join(SHOTS, "desktop-reference.png") });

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
    await failurePaths(browser, origin);
    await desktopRun(browser, origin);
  } finally {
    await browser.close();
    server.close();
  }
  if (failures.length) {
    console.error(`FAIL (${failures.length})\n` + failures.map((f) => "  - " + f).join("\n"));
    process.exit(1);
  }
  console.log(`PASS: ${PHONES.length} phone viewports (full idea → project → parts → shortlist flow), failure paths, desktop. Screenshots in qa/shots/.`);
})();
