// End-to-end check of Brief Desk's free model (the publisher-funded router): a visitor
// with no AI key opens Brief Desk, the settings line says the site pays, and the whole
// "ask the freelancers" flow runs through https://openbrief-desk.vercel.app/api/v1.
//
// The router's real code (sites/brief_desk/api/v1/chat/completions.mjs) answers those
// requests in-process, and forwards them to the local scripted stand-in model
// (fake_llm.mjs) instead of OpenRouter, so no provider is called and no key is used.
// The check fails if the browser ever sends an Authorization header to the router, if the
// router forwards a model other than the one it is set to, or if the budget leaks.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FakeLlm } from "./fake_llm.mjs";
import { ORIGINS, ProductionRoutes, ZELVORAQ_MAIN_IDENTITY } from "./production_routes.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SERVE = path.join(ROOT, "vendor-agentic-web/skills/agentify-website/scripts/serve_site.mjs");
const LLM_PORT = 8099;
const BUDGET = "800";
const BRIEF = {
  description: "A WhatsApp assistant that answers appointment questions for our dental clinic and books visits after hours.",
  timeline: "within 6 weeks",
};

process.env.OPENROUTER_API_KEY = "e2e-server-key-not-secret";
process.env.OPENROUTER_BASE_URL = `http://127.0.0.1:${LLM_PORT}/v1`;
process.env.OPENROUTER_MODEL = FakeLlm.MODEL;
const router = await import("../sites/brief_desk/api/v1/chat/completions.mjs");

function serve(folder, port, openAs, log) {
  const child = spawn(process.execPath, [SERVE, path.join(ROOT, folder), "--port", String(port), "--open-as", openAs, "--log", log], {stdio: ["ignore", "pipe", "pipe"]});
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${folder} did not start`)), 10000);
    child.stdout.on("data", (data) => {
      if (/http:\/\//.test(String(data))) {
        clearTimeout(timer);
        resolve(child);
      }
    });
    child.stderr.on("data", (data) => process.stderr.write(`[${folder}] ${data}`));
    child.on("exit", (code) => reject(new Error(`${folder} exited with ${code}`)));
  });
}

const out = await mkdtemp(path.join(os.tmpdir(), "open-brief-free-e2e-"));
const llm = new FakeLlm();
await llm.listen(LLM_PORT);
const servers = [
  await serve("sites/zelvoraq", 8080, "127.0.0.1", path.join(out, "zelvoraq.jsonl")),
  await serve("sites/demo_northpine", 8082, "127.0.0.1", path.join(out, "northpine.jsonl")),
  await serve("sites/demo_kalam", 8083, "127.0.0.1", path.join(out, "kalam.jsonl")),
  await serve("sites/brief_desk", 8081, "localhost", path.join(out, "brief_desk.jsonl")),
];
const routes = new ProductionRoutes(ROOT, [
  {origin: ORIGINS.zelvoraq, port: 8080, folder: "sites/zelvoraq"},
  {origin: ORIGINS.northpine, port: 8082, folder: "sites/demo_northpine"},
  {origin: ORIGINS.kalam, port: 8083, folder: "sites/demo_kalam"},
  {origin: ORIGINS.brief_desk, port: 8081, folder: "sites/brief_desk"},
  ZELVORAQ_MAIN_IDENTITY,
]);
await routes.load();

const browser = await chromium.launch();
const routerCalls = [];
try {
  const context = await browser.newContext({viewport: {width: 1280, height: 900}});
  await routes.attach(context);
  // Registered after the site routes, so it wins for the router's path.
  await context.route(`${ORIGINS.brief_desk}/api/v1/**`, async (route) => {
    const req = route.request();
    const headers = await req.allHeaders();
    routerCalls.push({method: req.method(), url: req.url(), authorization: headers.authorization || null, origin: headers.origin || null});
    const request = new Request(req.url(), {method: req.method(), headers: headers, body: req.method() === "POST" ? req.postData() : undefined});
    const handler = req.method() === "OPTIONS" ? router.OPTIONS : router.POST;
    const response = await handler(request);
    await route.fulfill({status: response.status, headers: Object.fromEntries(response.headers.entries()), body: Buffer.from(await response.arrayBuffer())});
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => console.error("[page error]", error.message));
  await page.goto(`${ORIGINS.brief_desk}/`);
  await page.waitForSelector("#ns-in-use", {state: "attached"});
  await page.waitForFunction(() => /paid for by this site, no key needed/.test(document.querySelector("#ns-in-use")?.textContent || ""), null, {timeout: 15000});
  const inUse = await page.$eval("#ns-in-use", (el) => el.textContent.trim());

  await page.fill("#brief-description", BRIEF.description);
  await page.fill("#brief-timeline", BRIEF.timeline);
  await page.fill("#brief-budget", BUDGET);
  await page.click("#save-brief");
  for (let n = 1; n <= 3; n++) {
    const card = page.locator("#ns-msgs .ns-consent:has(.ns-consent-actions)").last();
    await card.waitFor({timeout: 20000});
    await card.getByRole("button", {name: "Allow", exact: true}).click();
    await page.waitForFunction((k) => document.querySelectorAll("#comparison-rows tr").length >= k, n, {timeout: 30000});
  }
  await page.waitForFunction(() => document.querySelector("#ns-send")?.textContent === "Send", null, {timeout: 30000});
  const rows = await page.$$eval("#comparison-rows tr", (trs) => trs.map((tr) => tr.textContent.replace(/\s+/g, " ").trim()));

  const posts = routerCalls.filter((c) => c.method === "POST");
  assert.ok(posts.length > 0, "The page never called the free model router.");
  assert.equal(posts.filter((c) => c.authorization).length, 0, "The browser sent an Authorization header to the router.");
  assert.ok(posts.every((c) => c.origin === ORIGINS.brief_desk), "A router call came from another origin.");
  assert.ok(llm.bodies.length > 0, "The router forwarded nothing to the model.");
  assert.ok(llm.bodies.every((b) => b.body.model === FakeLlm.MODEL), "The router forwarded another model.");
  assert.ok(llm.bodies.every((b) => !b.raw.includes(BUDGET)), "The budget reached the model.");
  assert.equal(routes.blocked.length, 0, `Requests outside the mapped sites: ${routes.blocked.join(", ")}`);
  assert.equal(routes.violations.length, 0, `CSP violations: ${routes.violations.join(" | ")}`);
  console.log(`In use line: "${inUse}"`);
  console.log(`Router calls: ${posts.length} POST, ${routerCalls.length - posts.length} other; with Authorization: 0`);
  console.log(`Model calls forwarded: ${llm.bodies.length}; budget in any: no`);
  console.log(`Comparison rows: ${rows.length}\n  ${rows.join("\n  ")}`);
  console.log("FREE MODEL E2E PASS");
} finally {
  await browser.close();
  for (const server of servers) server.kill();
  await llm.close();
}
