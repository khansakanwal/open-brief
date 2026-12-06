// End-to-end check of the browser-based Open Brief Kit page (sites/kit/) in headless
// Chromium: load an example, check it, preview it, download the .zip, unzip it, and run
// the downloaded site's own build check and tests. Also checks that a bad profile is
// refused with field-level messages, and that the page fits a 390 px phone. The page is
// opened at its public address (https://openbrief-kit.vercel.app) with the headers its
// vercel.json sets there, including the Content-Security-Policy, through
// production_routes.mjs, and no page may break that policy.
//
// Run from the repository root:
//   node e2e/kit_page.e2e.mjs
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { ORIGINS, ProductionRoutes } = await import("./production_routes.mjs");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SKILL = path.join(ROOT, "vendor-agentic-web/skills/agentify-website");
const KIT = `${ORIGINS.kit}/`;

/**
 * Start the kit page's static server.
 *
 * :return: The child process, once it prints its URL.
 */
function serve() {
  const child = spawn(process.execPath, [path.join(SKILL, "scripts/serve_site.mjs"), path.join(ROOT, "sites/kit"), "--port", "8090"], {stdio: ["ignore", "pipe", "pipe"]});
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("The kit page server did not start")), 10000);
    child.stdout.on("data", (data) => {
      if (/http:\/\//.test(String(data))) {
        clearTimeout(timer);
        resolve(child);
      }
    });
    child.stderr.on("data", (data) => process.stderr.write(`[kit] ${data}`));
  });
}

/**
 * Run a command and return its exit code and output.
 *
 * :param args: The node arguments.
 * :param cwd: The working folder.
 * :return: {status, output}.
 */
function run(args, cwd = ROOT) {
  const result = spawnSync(process.execPath, args, {cwd: cwd, encoding: "utf8"});
  return {status: result.status, output: `${result.stdout}${result.stderr}`};
}

/**
 * Run the whole check.
 */
async function main() {
  const out = await mkdtemp(path.join(os.tmpdir(), "open-brief-kit-e2e-"));
  const server = await serve();
  const routes = new ProductionRoutes(ROOT, [{origin: ORIGINS.kit, port: 8090, folder: "sites/kit"}]);
  await routes.load();
  const browser = await chromium.launch();
  const report = [];
  try {
    const context = await browser.newContext({viewport: {width: 1280, height: 900}, acceptDownloads: true});
    await routes.attach(context);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(KIT);
    await page.waitForSelector("#example-choice option", {state: "attached"});

    // A bad profile: "*" as a write caller and a price written as text.
    await page.click("#clear-profile");
    await page.fill("#f-name", "Test Studio");
    await page.fill("#f-allowedWriteCallers", "*");
    await page.click("#validate");
    await page.waitForSelector("#error-summary:not([hidden])");
    const summary = await page.locator("#error-list").innerText();
    assert.match(summary, /allowedWriteCallers can never be "\*"/);
    assert.match(summary, /tagline is empty/);
    assert.equal(await page.getAttribute("#f-allowedWriteCallers", "aria-invalid"), "true");
    report.push(`Bad profile: ${await page.locator("#error-list li").count()} fixes listed, including: "${summary.split("\n").find((l) => l.includes("*"))}"`);
    // Its download is refused: no file.
    let refusedDownload = false;
    page.once("download", () => {
      refusedDownload = true;
    });
    await page.click("#download");
    await page.waitForTimeout(500);
    assert.equal(refusedDownload, false, "A bad profile was downloaded.");

    // The example: load, check, preview, download.
    await page.selectOption("#example-choice", "northpine.json");
    await page.click("#load-example");
    assert.equal(await page.inputValue("#f-name"), "Northpine Studio");
    assert.ok((await page.locator("#profile-json").textContent()).includes("\"networkName\": \"northpine\""));
    await page.click("#validate");
    await page.waitForFunction(() => /ready: no fixes needed/.test(document.querySelector("#build-status").textContent));
    report.push(`Check: "${await page.locator("#build-status").innerText()}"`);
    await page.click("#preview");
    await page.waitForFunction(() => /Preview ready/.test(document.querySelector("#build-status").textContent), null, {timeout: 20000});
    const frame = page.frameLocator("#preview-frame");
    await frame.locator("#services-list .service").first().waitFor({timeout: 10000});
    const services = await frame.locator("#services-list .service h3").allInnerTexts();
    const prices = await frame.locator(".tier-price").allInnerTexts();
    const banner = await frame.locator("#demo-banner").innerText();
    assert.deepEqual(services, ["Logo Design", "Brand Identity"]);
    assert.deepEqual(prices, ["$250", "$450", "$700", "$1,200"]);
    assert.match(banner, /Demo profile — not a real business\. Prices are illustrative\./);
    report.push(`Preview: services ${JSON.stringify(services)}, prices ${JSON.stringify(prices)}, banner "${banner.trim()}"`);
    const [download] = await Promise.all([page.waitForEvent("download"), page.click("#download")]);
    const zipFile = path.join(out, download.suggestedFilename());
    await download.saveAs(zipFile);
    report.push(`Download: ${download.suggestedFilename()} — "${await page.locator("#build-status").innerText()}"`);
    assert.equal(download.suggestedFilename(), "northpine-front-door.zip");
    // Screenshots, desktop and phone, with the example and its preview.
    await mkdir(path.join(ROOT, "screens"), {recursive: true});
    await page.screenshot({path: path.join(ROOT, "screens/kit-desktop.png"), fullPage: true});
    const phone = await browser.newContext({viewport: {width: 390, height: 844}});
    await routes.attach(phone);
    const phonePage = await phone.newPage();
    phonePage.on("pageerror", (error) => errors.push(error.message));
    await phonePage.goto(KIT);
    await phonePage.waitForSelector("#example-choice option", {state: "attached"});
    await phonePage.selectOption("#example-choice", "northpine.json");
    await phonePage.click("#load-example");
    await phonePage.click("#preview");
    await phonePage.waitForFunction(() => /Preview ready/.test(document.querySelector("#build-status").textContent), null, {timeout: 20000});
    await phonePage.frameLocator("#preview-frame").locator("#services-list .service").first().waitFor({timeout: 10000});
    const overflow = await phonePage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    report.push(`390 px horizontal overflow: ${overflow}px`);
    assert.ok(overflow <= 0, `The kit page scrolls sideways at 390 px by ${overflow}px.`);
    await phonePage.screenshot({path: path.join(ROOT, "screens/kit-mobile-390.png"), fullPage: true});
    await phone.close();
    assert.deepEqual(errors, [], `Page errors: ${errors.join("; ")}`);
    report.push(`Requests outside the kit site: ${routes.blocked.length}; CSP violations: ${routes.violations.length}`);
    assert.deepEqual(routes.blocked, [], `Requests outside the kit site: ${routes.blocked.join(", ")}`);
    assert.deepEqual(routes.violations, [], `CSP violations: ${routes.violations.join(" | ")}`);

    // Unzip and check the downloaded site.
    const unzip = spawnSync("unzip", ["-q", zipFile, "-d", path.join(out, "site")], {encoding: "utf8"});
    assert.equal(unzip.status, 0, unzip.stderr);
    const site = path.join(out, "site", "northpine-front-door");
    const listed = await readdir(site, {recursive: true});
    report.push(`Unzipped: ${listed.length} entries, including ${[".nojekyll", "_headers", "vercel.json", ".well-known/nsdeploy.json", "northpine.network.json", "bridge/action-bridge.html"].filter((f) => listed.includes(f)).join(", ")}`);
    const check = run([path.join(SKILL, "scripts/build_network.mjs"), path.join(site, "northpine.hocon"), "--manifest", path.join(site, "agent-manifest.json"), "--check"]);
    report.push(`Downloaded site build --check: exit ${check.status}; ${check.output.trim().split("\n").filter((l) => /^(OK|ERROR|WARNING|FAILED)/.test(l)).join(" | ")}`);
    assert.equal(check.status, 0, check.output);
    const tests = run(["--test", "tests/front-door.test.mjs"], site);
    const summaryLines = tests.output.split("\n").filter((l) => /^# (tests|pass|fail)/.test(l)).join(", ");
    report.push(`Downloaded site tests: exit ${tests.status}; ${summaryLines}`);
    assert.equal(tests.status, 0, tests.output.slice(-3000));
    // The CLI makes the same files from the same profile.
    const cli = run([path.join(ROOT, "kit/create-front-door.mjs"), path.join(ROOT, "kit/examples/northpine.json"), "--out", path.join(out, "cli")]);
    assert.equal(cli.status, 0, cli.output);
    const diff = spawnSync("diff", ["-r", site, path.join(out, "cli")], {encoding: "utf8"});
    report.push(`Downloaded site vs CLI output: ${diff.status === 0 ? "identical" : diff.stdout.slice(0, 500)}`);
    assert.equal(diff.status, 0, diff.stdout);
    report.push(`Files: ${out}`);
    console.log(report.join("\n"));
    console.log("KIT E2E PASS");
  } finally {
    await browser.close();
    server.kill();
  }
}

await main();
