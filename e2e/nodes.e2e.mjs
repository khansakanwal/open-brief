// End-to-end check of each freelancer site's own page at its public address: ZELVORAQ
// (https://agent.zelvoraq.com) and the two kit-made demo nodes. For each, a visitor opens
// the page, sets the model through ⚙ AI model settings, and asks about a project in the
// page's own chat. production_routes.mjs maps each public origin to a local server and
// adds that site's vercel.json headers, so the page runs under its live
// Content-Security-Policy. The model is the local scripted stand-in (fake_llm.mjs, reached
// as https://llm.e2e.test/v1): no real provider, no key.
//
// It checks that each page's assistant answers from the site's own profile (ZELVORAQ
// Good fit with its listed price, both demos Not a fit with the demo note), that no page
// breaks its policy, and that nothing outside the mapped sites is fetched.
//
// Run from the repository root:
//   node e2e/nodes.e2e.mjs
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FakeLlm } from "./fake_llm.mjs";
import { ORIGINS, ProductionRoutes } from "./production_routes.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SERVE = path.join(ROOT, "vendor-agentic-web/skills/agentify-website/scripts/serve_site.mjs");
const LLM_ORIGIN = "https://llm.e2e.test";
const LLM_PORT = 8099;
const QUESTION = "Can you build a WhatsApp assistant that books appointments for our dental clinic?";
const NODES = [
  {key: "zelvoraq", folder: "sites/zelvoraq", port: 8080, expect: /Good fit\. Matching service: AI Agent Development\. Tiers: .*\$499/},
  {key: "northpine", folder: "sites/demo_northpine", port: 8082, expect: /^Demo profile — not a real business\. Prices are illustrative\. Not a fit\./},
  {key: "kalam", folder: "sites/demo_kalam", port: 8083, expect: /^Demo profile — not a real business\. Prices are illustrative\. Not a fit\./},
];

/**
 * Start a site server.
 *
 * :param folder: The site folder, relative to the repository root.
 * :param port: The port.
 * :return: The child process, once it prints its URL.
 */
function serve(folder, port) {
  const child = spawn(process.execPath, [SERVE, path.join(ROOT, folder), "--port", String(port)], {stdio: ["ignore", "pipe", "pipe"]});
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${folder} did not start`)), 10000);
    child.stdout.on("data", (data) => {
      if (/http:\/\//.test(String(data))) {
        clearTimeout(timer);
        resolve(child);
      }
    });
    child.stderr.on("data", (data) => process.stderr.write(`[${folder}] ${data}`));
  });
}

/**
 * Run the whole check.
 */
async function main() {
  const llm = new FakeLlm();
  await llm.listen(LLM_PORT);
  const servers = [];
  for (const node of NODES) {
    servers.push(await serve(node.folder, node.port));
  }
  const routes = new ProductionRoutes(ROOT, [
    ...NODES.map((node) => ({origin: ORIGINS[node.key], port: node.port, folder: node.folder})),
    {origin: LLM_ORIGIN, port: LLM_PORT, folder: null},
  ]);
  await routes.load();
  const browser = await chromium.launch();
  const report = [];
  try {
    for (const node of NODES) {
      const context = await browser.newContext({viewport: {width: 1280, height: 900}});
      await routes.attach(context);
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(`${ORIGINS[node.key]}/`);
      await page.waitForSelector("#ns-key", {state: "attached"});
      await page.evaluate(() => {
        document.querySelector("#agent-app .ns-settings").open = true;
        document.querySelector("#agent-app .ns-settings-advanced").open = true;
      });
      await page.fill("#ns-key", "e2e-local-key-not-secret");
      await page.fill("#ns-router", `${LLM_ORIGIN}/v1`);
      await page.fill("#ns-model", FakeLlm.MODEL);
      await Promise.all([page.waitForEvent("load"), page.click("#ns-apply")]);
      await page.waitForSelector("#ns-input");
      const before = await page.locator("#ns-msgs .ns-msg.bot").count();
      await page.fill("#ns-input", QUESTION);
      await page.click("#ns-send");
      await page.waitForFunction((n) => document.querySelectorAll("#ns-msgs .ns-msg.bot").length > n, before, {timeout: 30000});
      await page.waitForFunction(() => document.querySelector("#ns-send")?.textContent === "Send", null, {timeout: 30000});
      const answer = (await page.locator("#ns-msgs .ns-msg.bot").last().textContent()).trim();
      report.push(`${new URL(ORIGINS[node.key]).host}: "${answer.slice(0, 240)}"`);
      assert.match(answer, node.expect, `${node.key}'s page answered: ${answer}`);
      assert.deepEqual(errors, [], `${node.key} page errors: ${errors.join("; ")}`);
      await context.close();
    }
    report.push(`Requests outside the mapped sites: ${routes.blocked.length}; CSP violations: ${routes.violations.length}`);
    assert.deepEqual(routes.blocked, [], `Requests outside the mapped sites: ${routes.blocked.join(", ")}`);
    assert.deepEqual(routes.violations, [], `CSP violations: ${routes.violations.join(" | ")}`);
    console.log(report.join("\n"));
    console.log("NODES E2E PASS");
  } finally {
    await browser.close();
    for (const server of servers) {
      server.kill();
    }
    await llm.close();
  }
}

await main();
