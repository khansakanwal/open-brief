// Brief Desk's one partner that is not a freelancer: Agent Customs, another team's
// inspection desk (https://montbaga.github.io/agent-customs/). These checks read the
// published files and the real runtime's tool table. They call no site and no model.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ActionRegistry } from "../runtime/actions.js";
import { AgentNetwork } from "../runtime/kernel.js";
import { buildToolTable } from "../runtime/runner.js";
import { TraceBus } from "../runtime/trace.js";

const AGENT_CUSTOMS = "https://montbaga.github.io/agent-customs/agent_customs";
const TOOL = "agent_customs_agent_customs";
const LABEL = "Agent Customs (site inspection)";
const BASE = "https://openbrief-desk.vercel.app";

/**
 * Read one of the site's published files.
 *
 * :param path: The path from the site's folder.
 * :return: The parsed JSON.
 */
async function json(path) {
  return JSON.parse(await readFile(new URL(`../${path}`, import.meta.url), "utf8"));
}

test("Agent Customs is a labelled, allowed partner tool with its own rules", async () => {
  const config = await json("brief_desk.network.json");
  const manifest = await json("agent-manifest.json");
  const front = config.tools.find((tool) => tool.name === "brief_desk");
  assert.ok(front.tools.includes(AGENT_CUSTOMS));
  assert.equal(config.link_labels[AGENT_CUSTOMS], LABEL);
  assert.ok(manifest.allowed_peers.includes(new URL(AGENT_CUSTOMS).origin));
  assert.equal(manifest.peer_policy.mode, "closed");
  // Asked only on request, with only the freelancer's URL, and never as a guarantee.
  assert.ok(front.instructions.includes(`If asked whether a freelancer's site is safe, offer ${TOOL}.`));
  assert.ok(front.instructions.includes("After its card, send only that freelancer's network URL."));
  assert.ok(front.instructions.includes("Its verdict is Agent Customs', not a guarantee."));
});

test("Agent Customs is not a freelancer, so it is never asked for a quote", async () => {
  const directory = await json("directory.json");
  assert.ok(!directory.freelancers.some((entry) => entry.networkUrl === AGENT_CUSTOMS));
});

test("the runtime gives Agent Customs its own consent label", async () => {
  const config = await json("brief_desk.network.json");
  const manifest = await json("agent-manifest.json");
  const network = new AgentNetwork(config, "brief_desk");
  const ctx = {
    network: network,
    manifest: manifest,
    actions: new ActionRegistry(),
    baseOrigin: BASE,
    displayOrigin: new URL(BASE).host,
    trace: new TraceBus(),
    isTop: true,
    frontMan: network.findFrontMan(),
    history: [],
  };
  const table = await buildToolTable(ctx, network.getAgentSpec(network.findFrontMan()), [], null);
  const tool = table.toolByName.get(TOOL);
  assert.ok(tool && tool.kind === "remote" && tool.url === AGENT_CUSTOMS, `The runtime has no ${TOOL} tool.`);
  assert.equal(tool.label, LABEL);
});

test("the pages may load Agent Customs' bridge frame, and nothing else changes", async () => {
  const hosting = await json("vercel.json");
  const policies = hosting.headers.flatMap((rule) => rule.headers).filter((header) => header.key === "Content-Security-Policy");
  const pages = policies.filter((header) => header.value.includes("frame-src"));
  assert.ok(pages.length >= 3);
  for (const header of pages) {
    const frames = header.value.split(";").map((part) => part.trim()).find((part) => part.startsWith("frame-src"));
    assert.ok(frames.split(/\s+/).includes("https://montbaga.github.io"), frames);
    assert.ok(!frames.includes("*"), frames);
  }
});
