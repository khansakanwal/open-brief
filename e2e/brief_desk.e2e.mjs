// End-to-end check of Open Brief at its public addresses, run on this machine: Brief Desk
// (https://openbrief-desk.vercel.app) asks ZELVORAQ (https://agent.zelvoraq.com/zelvoraq)
// and the two kit-made demo nodes, Northpine Studio
// (https://northpine-studio-demo.vercel.app/northpine) and Kalam Copy
// (https://kalam-copy-demo.vercel.app/kalam), through the real pages, the real runtime and
// headless Chromium. production_routes.mjs maps each public origin to a local server and
// adds that site's vercel.json headers, so this runs the hosted configuration, including
// the pages' Content-Security-Policy, without the internet. The model is a local scripted
// stand-in (fake_llm.mjs, reached as https://llm.e2e.test/v1), so no real provider is
// called and no key is used.
//
// Run from the repository root:
//   node e2e/brief_desk.e2e.mjs
//
// It checks that the visitor's budget (800) never reaches the model endpoint or any
// node's server, that each consent card names its host before anything is fetched from
// it, that each node's own network runs and fills the comparison from its own answer
// (ZELVORAQ Good fit, both demos Not a fit), and that "Don't send" for Northpine only
// gives a "Not asked" row with no request to Northpine. It then asks ZELVORAQ for a
// discovery call: the request opens in ZELVORAQ's own window, the visitor types their
// details there, and the agents never see them. It checks that no page breaks its
// Content-Security-Policy and that nothing is fetched outside the mapped sites. It saves
// four screenshots: each whole page and a close-up of the assistant card, at 1280 px and
// 390 px.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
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
const BRIEF_DESK = `${ORIGINS.brief_desk}/`;
const LLM_ORIGIN = "https://llm.e2e.test";
const LLM_PORT = 8099;
const BUDGET = "800";
// The visitor's own details, typed only in ZELVORAQ's discovery-call window.
const VISITOR = {name: "Ada Example", email: "ada@example.com"};
const BRIEF = {
  description: "A WhatsApp assistant that answers appointment questions for our dental clinic and books visits after hours.",
  timeline: "within 6 weeks",
};

/**
 * Drives the check and keeps what it saw.
 */
class BriefDeskE2E {
  /**
   * Start a site server with a request log.
   *
   * :param folder: The site folder, relative to the repository root.
   * :param port: The port.
   * :param openAs: The host name it prints.
   * :param log: The request log file.
   * :return: The child process, once it prints its URL.
   */
  static serve(folder, port, openAs, log) {
    // A site opened as [::1] (linking.md's third host name) needs its server bound there.
    // This check runs every node on 127.0.0.1 or localhost, as the sandbox has no IPv6.
    const where = openAs === "[::1]" ? ["--host", "::1"] : ["--open-as", openAs];
    const child = spawn(process.execPath, [SERVE, path.join(ROOT, folder), "--port", String(port), ...where, "--log", log], {stdio: ["ignore", "pipe", "pipe"]});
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

  /**
   * Read a server's request log.
   *
   * :param log: The log file.
   * :return: The raw text and one object per line.
   */
  static async readLog(log) {
    let raw = "";
    try {
      raw = await readFile(log, "utf8");
    } catch (error) {
      return {raw: "", lines: []};
    }
    return {raw: raw, lines: raw.split("\n").filter(Boolean).map((line) => JSON.parse(line))};
  }

  /**
   * Open Brief Desk in a new browser context and set its model to the local stand-in
   * through ⚙ AI model settings, as a visitor would.
   *
   * :param browser: The browser.
   * :param viewport: The viewport size.
   * :param routes: The public-origin routes.
   * :return: The page, ready to use.
   */
  static async open(browser, viewport, routes) {
    const context = await browser.newContext({viewport: viewport});
    await routes.attach(context);
    // Request ids come from crypto.randomUUID, whose random hex could hold "800" by
    // chance and fail the search below for a reason that is not the budget. Make them
    // fixed and digit-poor for this check only.
    await context.addInitScript(() => {
      let n = 0;
      crypto.randomUUID = () => `e2eaaaaa-bbbb-4ccc-addd-${(n++).toString(16).padStart(12, "e")}`;
    });
    const page = await context.newPage();
    page.on("pageerror", (error) => console.error("[page error]", error.message));
    await page.goto(BRIEF_DESK);
    await page.waitForSelector("#ns-key", {state: "attached"});
    await page.evaluate(() => {
      document.querySelector("#agent-app .ns-settings").open = true;
      document.querySelector("#agent-app .ns-settings-advanced").open = true;
    });
    await page.fill("#ns-key", "e2e-local-key-not-secret");
    await page.fill("#ns-router", `${LLM_ORIGIN}/v1`);
    await page.fill("#ns-model", FakeLlm.MODEL);
    await Promise.all([page.waitForEvent("load"), page.click("#ns-apply")]);
    await page.waitForFunction(() => /Assistant connected/.test(document.querySelector("#assistant-status")?.textContent || ""), null, {timeout: 15000});
    return page;
  }

  /**
   * Fill in the brief with the budget and press "Ask the freelancers".
   *
   * :param page: The page.
   */
  static async submitBrief(page) {
    await page.fill("#brief-description", BRIEF.description);
    await page.fill("#brief-timeline", BRIEF.timeline);
    await page.fill("#brief-budget", BUDGET);
    await page.click("#save-brief");
  }

  /**
   * Wait for the waiting consent card and return its text.
   *
   * :param page: The page.
   * :return: The card's text.
   */
  static async card(page) {
    const card = page.locator("#ns-msgs .ns-consent:has(.ns-consent-actions)").last();
    await card.waitFor({timeout: 20000});
    return card;
  }

  /**
   * Read the comparison's rows as shown.
   *
   * :param page: The page.
   * :return: One list of cell texts per row.
   */
  static rows(page) {
    // The identity line under a freelancer's name is checked on its own (identity()).
    return page.$$eval("#comparison-rows tr", (rows) => rows.map((row) => [...row.children].map((cell) => {
      const copy = cell.cloneNode(true);
      copy.querySelectorAll(".identity").forEach((node) => node.remove());
      return copy.textContent.trim();
    })));
  }

  /**
   * Run the whole check.
   */
  static async run() {
    const out = await mkdtemp(path.join(os.tmpdir(), "open-brief-e2e-"));
    const logs = {
      zelvoraq: path.join(out, "zelvoraq.jsonl"),
      northpine: path.join(out, "northpine.jsonl"),
      kalam: path.join(out, "kalam.jsonl"),
      brief_desk: path.join(out, "brief_desk.jsonl"),
    };
    const llm = new FakeLlm();
    await llm.listen(LLM_PORT);
    const servers = [
      await BriefDeskE2E.serve("sites/zelvoraq", 8080, "127.0.0.1", logs.zelvoraq),
      await BriefDeskE2E.serve("sites/demo_northpine", 8082, "127.0.0.1", logs.northpine),
      await BriefDeskE2E.serve("sites/demo_kalam", 8083, "127.0.0.1", logs.kalam),
      await BriefDeskE2E.serve("sites/brief_desk", 8081, "localhost", logs.brief_desk),
    ];
    const NODES = [
      {key: "zelvoraq", label: "ZELVORAQ", host: "agent.zelvoraq.com", network: "/zelvoraq.network.json"},
      {key: "northpine", label: "Northpine Studio (demo)", host: "northpine-studio-demo.vercel.app", network: "/northpine.network.json"},
      {key: "kalam", label: "Kalam Copy (demo)", host: "kalam-copy-demo.vercel.app", network: "/kalam.network.json"},
    ];
    const routes = new ProductionRoutes(ROOT, [
      {origin: ORIGINS.zelvoraq, port: 8080, folder: "sites/zelvoraq"},
      {origin: ORIGINS.northpine, port: 8082, folder: "sites/demo_northpine"},
      {origin: ORIGINS.kalam, port: 8083, folder: "sites/demo_kalam"},
      {origin: ORIGINS.brief_desk, port: 8081, folder: "sites/brief_desk"},
      ZELVORAQ_MAIN_IDENTITY,
      {origin: LLM_ORIGIN, port: LLM_PORT, folder: null},
    ]);
    await routes.load();
    const browser = await chromium.launch();
    const report = [];
    const count = async (key) => (await BriefDeskE2E.readLog(logs[key])).lines.length;
    try {
      // 1. Allow all three: desktop.
      const page = await BriefDeskE2E.open(browser, {width: 1280, height: 900}, routes);
      await BriefDeskE2E.submitBrief(page);
      for (const node of NODES) {
        const card = await BriefDeskE2E.card(page);
        const cardText = (await card.textContent()).replace(/\s+/g, " ");
        assert.ok(cardText.includes(node.label), `The card does not name ${node.label}: ${cardText}`);
        assert.ok(cardText.includes(node.host), `The card does not name ${node.host}: ${cardText}`);
        assert.ok(!cardText.includes(BUDGET), `The card shows the budget: ${cardText}`);
        assert.match(cardText, /Don't send/);
        // The card quotes the whole request, not the runtime's first 140 characters.
        assert.ok(cardText.includes(`Timeline: ${BRIEF.timeline}. Verdict, service, starting price, ways to work?\u201d`), `The card cuts the request: ${cardText}`);
        // Nothing was fetched from this node before the visitor answered.
        assert.equal(await count(node.key), 0, `${node.label} got requests before consent.`);
        report.push(`Consent card ${node.label}: "${cardText.slice(0, 400)}" — requests to ${node.host} before Allow: 0`);
        await card.getByRole("button", {name: "Allow", exact: true}).click();
        await page.waitForFunction((n) => document.querySelectorAll("#comparison-rows tr").length >= n, NODES.indexOf(node) + 1, {timeout: 30000});
      }
      await page.waitForFunction(() => document.querySelector("#ns-send")?.textContent === "Send", null, {timeout: 30000});
      const rows = await BriefDeskE2E.rows(page);
      report.push(`Allow-all rows: ${JSON.stringify(rows)}`);
      assert.equal(rows.length, 3);
      assert.deepEqual(rows[0].slice(0, 5), ["ZELVORAQ", "Good fit", "AI Agent Development", "$499", "Within your budget"]);
      assert.match(rows[0][5], /Direct agreement with the ZELVORAQ team/);
      assert.deepEqual(rows[1].slice(0, 6), ["Northpine Studio Demo", "Not a fit", "—", "—", "—", "—"]);
      assert.deepEqual(rows[2].slice(0, 6), ["Kalam Copy Demo", "Not a fit", "—", "—", "—", "—"]);
      assert.deepEqual(await page.$$eval("#comparison-rows tr a", (links) => links.map((a) => a.href)), [`${ORIGINS.zelvoraq}/`, `${ORIGINS.northpine}/`, `${ORIGINS.kalam}/`]);
      // Trust: the page's own code checked who answered. ZELVORAQ is confirmed by its main
      // website; the demos answer from their own domains and list no other sites.
      await page.waitForFunction(() => document.querySelectorAll("#comparison-rows .identity-domain").length === 3, null, {timeout: 15000});
      const identities = await page.$$eval("#comparison-rows tr th .identity", (boxes) => boxes.map((box) => box.textContent.replace(/\s+/g, " ").trim()));
      report.push(`Identity lines: ${JSON.stringify(identities)}`);
      assert.match(identities[0], /Answers from agent\.zelvoraq\.com, its own site.*Confirmed by www\.zelvoraq\.com/);
      assert.match(identities[1], /^Answers from northpine-studio-demo\.vercel\.app, its own site$/);
      const card = (await page.locator("#directory-list li").first().textContent()).replace(/\s+/g, " ");
      assert.match(card, /Profiles it lists: Website, Fiverr, LinkedIn, GitHub/);
      assert.match(card, /Brief Desk did not check these other sites\./);
      const answer = (await page.locator("#ns-msgs .ns-msg.bot").last().textContent()).trim();
      report.push(`Final chat answer: "${answer}"`);
      assert.match(answer, /within budget/);
      // Each node's own network ran in this browser on the stand-in model, with its bridge
      // reads, and the demos answered from their own profiles, with the demo note first.
      for (const node of NODES) {
        const calls = llm.bodies.filter((b) => b.agent === node.key);
        assert.ok(calls.length >= 2, `${node.label}'s agent instructions never reached the model.`);
        const offered = calls[0].body.tools.map((t) => t.function.name);
        assert.ok(offered.includes("website_get_agency_profile") && offered.includes("website_match_services"), `${node.label}'s bridge reads were not offered: ${offered}`);
        const paths = [...new Set((await BriefDeskE2E.readLog(logs[node.key])).lines.map((l) => l.path))];
        assert.ok(paths.includes(node.network) && paths.includes("/bridge/action-bridge.html"), `${node.label}: ${paths}`);
        report.push(`${node.label}: ${calls.length} model calls; tools ${offered.join(", ")}; server paths ${paths.length}`);
      }
      const demoReplies = await page.evaluate(() => [...document.querySelectorAll("#ns-msgs .ns-msg")].map((m) => m.textContent).join("\n"));
      report.push(`Demo note in a partner reply shown in the chat or trace: ${/Demo profile — not a real business/.test(demoReplies) || llm.bodies.some((b) => b.agent === "brief_desk" && b.raw.includes("Demo profile — not a real business"))}`);
      assert.ok(llm.bodies.some((b) => b.agent === "brief_desk" && b.raw.includes("Demo profile — not a real business. Prices are illustrative. Not a fit.")), "The demos' answers did not carry the demo note.");
      await mkdir(path.join(ROOT, "screens"), {recursive: true});
      await page.locator("#comparison").scrollIntoViewIfNeeded();
      await page.screenshot({path: path.join(ROOT, "screens/brief-desk-desktop.png"), fullPage: true});
      await page.locator("#agent-app").screenshot({path: path.join(ROOT, "screens/assistant-card-desktop.png")});
      // The visitor types the budget into the chat: the model gets the figure hidden.
      const typed = llm.bodies.length;
      await page.fill("#ns-input", "Is my budget of $800 enough for ZELVORAQ?");
      await page.click("#ns-send");
      await page.waitForFunction((n) => document.querySelectorAll("#ns-msgs .ns-msg.bot").length > n, await page.locator("#ns-msgs .ns-msg.bot").count(), {timeout: 20000});
      await page.waitForFunction(() => document.querySelector("#ns-send")?.textContent === "Send", null, {timeout: 30000});
      const typedBody = llm.bodies.slice(typed).find((b) => b.agent === "brief_desk");
      const typedUser = typedBody.body.messages.filter((m) => m.role === "user").at(-1).content;
      report.push(`Typed chat message as the model got it: "${typedUser}"`);
      assert.ok(typedUser.includes("[number hidden: it matches your budget]"));
      // The visitor asks for a discovery call with ZELVORAQ. Brief Desk asks ZELVORAQ's
      // network after a consent card; its shared request opens ZELVORAQ's own window,
      // where the visitor types their details. No agent sees them.
      const beforeCall = llm.bodies.length;
      await page.fill("#ns-input", "Please request a discovery call with ZELVORAQ.");
      await page.click("#ns-send");
      const callCard = await BriefDeskE2E.card(page);
      assert.ok((await callCard.textContent()).includes("agent.zelvoraq.com"), "The discovery-call card does not name ZELVORAQ's host.");
      await callCard.getByRole("button", {name: "Allow", exact: true}).click();
      const prompt = page.locator("#ns-msgs .ns-action-window").last();
      await prompt.waitFor({timeout: 30000});
      report.push(`Action window prompt: "${(await prompt.textContent()).replace(/\s+/g, " ").trim().slice(0, 300)}"`);
      const [popup] = await Promise.all([page.waitForEvent("popup"), prompt.getByRole("button", {name: /^Open/}).click()]);
      await popup.waitForSelector("form input[name=name]", {timeout: 20000});
      assert.equal(new URL(popup.url()).origin, ORIGINS.zelvoraq, "The discovery-call window is not on ZELVORAQ's origin.");
      report.push(`ZELVORAQ window at ${new URL(popup.url()).host}: "${(await popup.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 300)}"`);
      await popup.fill("form input[name=name]", VISITOR.name);
      await popup.fill("form input[name=email]", VISITOR.email);
      await popup.getByRole("button", {name: "Send my request"}).click();
      await page.waitForFunction(() => /DEMO-001/.test([...document.querySelectorAll("#ns-msgs .ns-msg.bot")].map((m) => m.textContent).join(" ")), null, {timeout: 30000});
      await page.waitForFunction(() => document.querySelector("#ns-send")?.textContent === "Send", null, {timeout: 30000});
      const callAnswer = (await page.locator("#ns-msgs .ns-msg.bot").last().textContent()).trim();
      report.push(`Discovery-call answer: "${callAnswer}"`);
      assert.match(callAnswer, /DEMO-001/);
      const callBodies = llm.bodies.slice(beforeCall);
      assert.ok(callBodies.some((b) => b.agent === "zelvoraq" && FakeLlm.offers(b.body, "website_request_discovery_call")), "ZELVORAQ's shared discovery-call action was not offered to Brief Desk's visitor.");
      const leaked = callBodies.filter((b) => b.raw.includes(VISITOR.name) || b.raw.includes(VISITOR.email));
      report.push(`Model requests during the discovery call: ${callBodies.length}; containing the visitor's name or email: ${leaked.length}`);
      assert.equal(leaked.length, 0, "The model got the visitor's name or email.");
      const allowCalls = llm.bodies.length;
      await page.context().close();

      // 2. Don't send for Northpine only: 390 px phone.
      const before = {zelvoraq: await count("zelvoraq"), northpine: await count("northpine"), kalam: await count("kalam")};
      const phone = await BriefDeskE2E.open(browser, {width: 390, height: 844}, routes);
      await BriefDeskE2E.submitBrief(phone);
      for (const node of NODES) {
        const card = await BriefDeskE2E.card(phone);
        const label = node.key === "northpine" ? "Don't send" : "Allow";
        await card.getByRole("button", {name: label, exact: true}).click();
        await phone.waitForFunction((n) => document.querySelectorAll("#comparison-rows tr").length >= n, NODES.indexOf(node) + 1, {timeout: 30000});
      }
      await phone.waitForFunction(() => document.querySelector("#ns-send")?.textContent === "Send", null, {timeout: 30000});
      const declined = await BriefDeskE2E.rows(phone);
      report.push(`Northpine-declined rows: ${JSON.stringify(declined.map((r) => r.slice(0, 2)))}`);
      // Rows are shown best fit first, so the declined site comes after the answered ones.
      assert.deepEqual(declined.map((r) => r.slice(0, 2)), [["ZELVORAQ", "Good fit"], ["Kalam Copy Demo", "Not a fit"], ["Northpine Studio Demo", "Not asked"]]);
      const northpineDuring = (await count("northpine")) - before.northpine;
      report.push(`Northpine requests during its Don't send run: ${northpineDuring}; ZELVORAQ: ${(await count("zelvoraq")) - before.zelvoraq}; Kalam: ${(await count("kalam")) - before.kalam}`);
      assert.equal(northpineDuring, 0, "Northpine got requests after Don't send.");
      assert.equal(llm.bodies.slice(allowCalls).filter((b) => b.agent === "northpine").length, 0);
      assert.ok(llm.bodies.slice(allowCalls).filter((b) => b.agent === "kalam").length >= 2, "Kalam was not asked in the decline run.");
      const overflow = await phone.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      report.push(`390 px horizontal overflow: ${overflow}px`);
      assert.ok(overflow <= 0, `The page scrolls sideways at 390 px by ${overflow}px.`);
      await phone.context().close();

      // 3. Allow all again on the phone, for the phone screenshot with three filled rows.
      const phone2 = await BriefDeskE2E.open(browser, {width: 390, height: 844}, routes);
      await BriefDeskE2E.submitBrief(phone2);
      for (const node of NODES) {
        await (await BriefDeskE2E.card(phone2)).getByRole("button", {name: "Allow", exact: true}).click();
        await phone2.waitForFunction((n) => document.querySelectorAll("#comparison-rows tr").length >= n, NODES.indexOf(node) + 1, {timeout: 30000});
      }
      await phone2.waitForFunction(() => document.querySelector("#ns-send")?.textContent === "Send", null, {timeout: 30000});
      assert.deepEqual((await BriefDeskE2E.rows(phone2)).map((r) => r[1]), ["Good fit", "Not a fit", "Not a fit"]);
      await phone2.locator("#comparison").scrollIntoViewIfNeeded();
      await phone2.screenshot({path: path.join(ROOT, "screens/brief-desk-mobile-390.png"), fullPage: true});
      await phone2.locator("#agent-app").screenshot({path: path.join(ROOT, "screens/assistant-card-mobile-390.png")});
      await phone2.context().close();

      // The budget: never in a model request body, never at any node's server.
      const withBudget = llm.bodies.filter((b) => b.raw.includes(BUDGET));
      const byAgent = ["brief_desk", ...NODES.map((n) => n.key)].map((a) => `${a} ${llm.bodies.filter((b) => b.agent === a).length}`).join(", ");
      report.push(`Model requests: ${llm.bodies.length} (${byAgent}); containing "${BUDGET}": ${withBudget.length}`);
      assert.equal(withBudget.length, 0, `The model got "${BUDGET}": ${withBudget.map((b) => b.raw).join("\n").slice(0, 2000)}`);
      // The server's own "time" field (milliseconds) can hold the digits by chance, so
      // search every request field the browser sent: method, path, origin, cookies.
      const sentByBrowser = (log) => log.lines.map(({time, ...rest}) => JSON.stringify(rest)).filter((l) => l.includes(BUDGET));
      for (const key of Object.keys(logs)) {
        const log = await BriefDeskE2E.readLog(logs[key]);
        report.push(`${key} log lines: ${log.lines.length}; request fields containing "${BUDGET}": ${sentByBrowser(log).length}`);
        assert.deepEqual(sentByBrowser(log), [], `${key}'s server got the budget.`);
      }
      for (const node of NODES) {
        const requests = llm.bodies.filter((b) => b.agent === node.key).map((b) => b.body.messages.find((m) => m.role === "user")?.content);
        report.push(`Request ${node.label}'s agent got: "${[...new Set(requests)].join(" | ")}"`);
      }
      // The hosted configuration held: nothing outside the mapped sites was fetched, and
      // no page broke its Content-Security-Policy.
      report.push(`Requests outside the mapped sites: ${routes.blocked.length}; CSP violations: ${routes.violations.length}`);
      assert.deepEqual(routes.blocked, [], `Requests outside the mapped sites: ${routes.blocked.join(", ")}`);
      assert.deepEqual(routes.violations, [], `CSP violations: ${routes.violations.join(" | ")}`);
      await writeFile(path.join(out, "llm-bodies.json"), JSON.stringify(llm.bodies.map((b) => b.body), null, 2));
      report.push(`Logs and model request bodies: ${out}`);
      console.log(report.join("\n"));
      console.log("E2E PASS");
    } finally {
      await browser.close();
      for (const server of servers) {
        server.kill();
      }
      await llm.close();
    }
  }
}

await BriefDeskE2E.run();
