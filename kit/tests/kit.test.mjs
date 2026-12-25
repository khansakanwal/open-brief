// Tests for the Open Brief Kit: the profile schema (good and bad profiles), the
// generator's output, the command line, the zip writer, the kit page's copies, and the
// proof that the kit rebuilds the ZELVORAQ node with the same facts, actions and shares.
// Run from the repository root: node --test "kit/tests/*.test.mjs"
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { generateSite, publicJsonFiles, themeColors } from "../lib/generate.mjs";
import { DEFAULT_SKILL_DIR, nodeSources } from "../lib/node-sources.mjs";
import { DEMO_NOTE, contrast, normalizeProfile, validateProfile } from "../lib/schema.mjs";
import { crc32, makeZip } from "../lib/zip.mjs";

const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = path.resolve(KIT, "..");
const CLI = path.join(KIT, "create-front-door.mjs");
const readJson = async (file) => JSON.parse(await readFile(file, "utf8"));
const NORTHPINE = await readJson(path.join(KIT, "examples/northpine.json"));
const KALAM = await readJson(path.join(KIT, "examples/kalam.json"));
const ZELVORAQ = await readJson(path.join(KIT, "tests/fixtures/zelvoraq.json"));
const SOURCES = await nodeSources();

/**
 * A deep copy with one change.
 *
 * :param profile: The profile.
 * :param change: A function that edits the copy.
 * :return: The edited copy.
 */
function changed(profile, change) {
  const copy = JSON.parse(JSON.stringify(profile));
  change(copy);
  return copy;
}

/**
 * Run a node script.
 *
 * :param args: The arguments.
 * :param cwd: The working folder.
 * :return: {status, output}.
 */
function node(args, cwd = ROOT) {
  const result = spawnSync(process.execPath, args, {cwd: cwd, encoding: "utf8"});
  return {status: result.status, output: `${result.stdout}${result.stderr}`};
}

/**
 * Generate a profile into a new temporary folder with the CLI.
 *
 * :param profile: The profile.
 * :param name: A name for the folder.
 * :return: {status, output, out}.
 */
async function cli(profile, name) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "open-brief-kit-test-"));
  const file = path.join(dir, `${name}.json`);
  await writeFile(file, typeof profile === "string" ? profile : JSON.stringify(profile, null, 2));
  const out = path.join(dir, name);
  return {...node([CLI, file, "--out", out]), out: out};
}

test("the example profiles and the ZELVORAQ profile are valid", () => {
  for (const profile of [NORTHPINE, KALAM, ZELVORAQ]) {
    assert.deepEqual(validateProfile(profile), {ok: true, errors: []}, profile.name);
  }
  assert.equal(NORTHPINE.demo, true);
  assert.equal(KALAM.demo, true);
  assert.equal(ZELVORAQ.demo, false);
});

test("bad profiles get one clear message on the right field", () => {
  const cases = [
    [(p) => delete p.name, "name", /name is missing/],
    [(p) => { p.tagLine = p.tagline; }, "tagLine", /Unknown field "tagLine".*Did you mean "tagline"\?/],
    [(p) => { p.allowedWriteCallers = ["*"]; }, "allowedWriteCallers.0", /can never be "\*"/],
    [(p) => { p.allowedWriteCallers = ["https://*.example.com"]; }, "allowedWriteCallers.0", /can never be "\*"/],
    [(p) => { p.allowedWriteCallers = ["https://desk.example/brief"]; }, "allowedWriteCallers.0", /exact origin .* "https:\/\/desk\.example"/],
    [(p) => { p.allowedWriteCallers = ["http://desk.example"]; }, "allowedWriteCallers.0", /must start with https:\/\//],
    [(p) => { p.allowedWriteCallers = []; }, "allowedWriteCallers", /needs at least one entry/],
    [(p) => { p.services[0].tiers[0].price_usd = "$250"; }, "services.0.tiers.0.price_usd", /whole number of US dollars/],
    [(p) => { p.services[0].tiers[0].price_usd = 99.5; }, "services.0.tiers.0.price_usd", /whole number/],
    [(p) => { p.services[1].id = p.services[0].id; }, "services.1.id", /already used/],
    [(p) => { p.services[0].id = "Logo Design"; }, "services.0.id", /lowercase words joined by dashes/],
    [(p) => { p.waysToWork[0].appliesTo = ["web-design"]; }, "waysToWork.0.appliesTo.0", /no service has that id/],
    [(p) => { p.waysToWork[0].url = "ftp://example.com"; }, "waysToWork.0.url", /https:\/\//],
    [(p) => { p.theme.accent = "#f7f5f0"; }, "theme.accent", /contrast of 1\.0:1.*at least 4\.5:1/],
    [(p) => { p.theme.mode = "dark"; }, "theme.background", /mode "dark".*contrast/],
    [(p) => { p.theme.primary = "green"; }, "theme.primary", /colour like "#1f6feb"/],
    [(p) => { p.cannotDo = []; }, "cannotDo", /needs at least one entry/],
    [(p) => { p.about = "We give a 20% discount to every new client who asks us for one."; }, "about", /never offer price changes/],
    [(p) => { p.tagline = "TODO write the tagline"; }, "tagline", /template text/],
    [(p) => { p.name = "Acme {Studio}"; }, "name", /cannot contain/],
    [(p) => { p.demo = "yes"; }, "demo", /true .* or false/],
    [(p) => { p.services = []; }, "services", /needs at least one entry/],
    [(p) => { p.services[0].keywords = ["Logo Design!"]; }, "services.0.keywords.0", /lowercase word/],
    [(p) => { p.sampleQueries = ["Is $500 enough?"]; }, "sampleQueries.0", /must not contain prices/],
    [(p) => { p.scaleKeywords = ["multi-site"]; }, "scaleKeywords", /needs a scopeNote/],
    [(p) => { p.sameOwnerSites = ["https://www.example.com/about"]; }, "sameOwnerSites.0", /exact origin .* "https:\/\/www\.example\.com"/],
    [(p) => { p.sameOwnerSites = ["http://www.example.com"]; }, "sameOwnerSites.0", /https:\/\//],
    [(p) => { p.freeModelRouter = "http://router.example/v1"; }, "freeModelRouter", /https:\/\//],
    [(p) => { p.freeModelRouter = "https://api.otari.ai/api/v1"; }, "freeModelRouter", /pays for visitors' chats/],
  ];
  for (const [change, pathName, message] of cases) {
    const result = validateProfile(changed(NORTHPINE, change));
    assert.equal(result.ok, false, `${pathName} was accepted`);
    const error = result.errors.find((e) => e.path === pathName);
    assert.ok(error, `No error on ${pathName}: ${JSON.stringify(result.errors)}`);
    assert.match(error.message, message);
  }
  assert.equal(validateProfile(null).ok, false);
  assert.equal(validateProfile([]).ok, false);
  assert.match(validateProfile("x").errors[0].message, /must be an object/);
});

test("normalizing fills the defaults without inventing facts", () => {
  const profile = normalizeProfile(changed(NORTHPINE, (p) => {
    delete p.networkName;
    delete p.services[1].keywords;
  }));
  assert.equal(profile.networkName, "northpine_studio");
  assert.equal(profile.team, "the Northpine Studio team");
  assert.deepEqual(profile.services[1].keywords, ["brand identity", "brand", "identity"]);
  assert.deepEqual(profile.goodToKnow[0], "Pricing questions beyond the listed tiers are answered by the Northpine Studio team directly, for example on the discovery call.");
  assert.equal(profile.scopeNote, undefined);
  assert.deepEqual(profile.scaleKeywords, []);
});

test("theme colours keep text, accent and muted text readable", () => {
  for (const profile of [NORTHPINE, KALAM, ZELVORAQ]) {
    const colors = themeColors(normalizeProfile(profile).theme);
    assert.ok(contrast(colors.text, colors.bg) >= 7);
    for (const surface of [colors.bg, colors.surface, colors.raised]) {
      assert.ok(contrast(colors.accent, surface) >= 4.5, `${profile.name}: accent on ${surface}`);
      assert.ok(contrast(colors.muted, surface) >= 4.5, `${profile.name}: muted on ${surface}`);
    }
    assert.ok(contrast(colors["on-primary"], colors.primary) >= 4.5);
    assert.ok(contrast(colors["card-primary"], "#ffffff") >= 4.5);
  }
});

test("the generator writes a whole site: no placeholders, no \"*\" writers, demo banner only for demos", async () => {
  for (const input of [NORTHPINE, KALAM, ZELVORAQ]) {
    const result = await generateSite(input, SOURCES);
    assert.equal(result.ok, true);
    const files = result.files;
    const network = result.network;
    for (const needed of ["index.html", "styles.css", "script.js", "site.js", "site-actions.js", "favicon.svg", `${network}.hocon`, `${network}.network.json`, "agent-manifest.json", "links.json", "agent-mcp.json", ".well-known/nsdeploy.json", ".well-known/nsdeploy-agent.json", "bridge/action-bridge.html", "bridge/agent-manifest.json", "bridge/bridge-actions.js", "bridge/discovery-call-window.js", "tests/front-door.test.mjs", "tests/stub_document.mjs", "kit-profile.json", "_headers", "vercel.json", ".nojekyll", "README.md", "runtime/index.js", "runtime/LICENSE.txt"]) {
      assert.ok(files.has(needed), `${input.name}: ${needed} is missing`);
    }
    // The runtime is copied unchanged.
    for (const file of SOURCES.runtimeFiles) {
      assert.equal(files.get(`runtime/${file}`), await readFile(path.join(DEFAULT_SKILL_DIR, "runtime", file), "utf8"));
    }
    for (const [file, text] of files) {
      // The runtime is the skill's own code; the tests search for these markers.
      if (file.startsWith("runtime/") || file.startsWith("tests/")) {
        continue;
      }
      for (const marker of ["TODO", "{{", "__KIT_", "<Site name>", "lorem ipsum"]) {
        assert.ok(!text.includes(marker), `${input.name}: ${file} contains "${marker}"`);
      }
      assert.ok(!text.includes("1,800") && !text.includes("1800"), `${input.name}: ${file} contains 1,800`);
    }
    // The write is shared with the profile's exact callers only.
    const embedded = JSON.parse(/static PROFILE = (\{[\s\S]*?\n {2}\});/.exec(files.get("script.js"))[1]);
    assert.deepEqual(embedded.allowedWriteCallers, input.allowedWriteCallers);
    assert.ok(!embedded.allowedWriteCallers.includes("*"));
    assert.ok(files.get("bridge/discovery-call-window.js").includes("static CALLERS = App.PROFILE.allowedWriteCallers.filter(DiscoveryCallWindow.isExactOrigin);"));
    // The demo banner and the demo rule, only for a demo profile.
    const html = files.get("index.html");
    const hocon = files.get(`${network}.hocon`);
    assert.equal(html.includes('id="demo-banner"'), input.demo);
    assert.equal(html.includes("Demo profile</strong> — not a real business. Prices are illustrative."), input.demo);
    assert.equal(hocon.includes(`Start every answer with "${DEMO_NOTE}"`), input.demo);
    assert.equal(JSON.parse(files.get("agent-manifest.json")).networks[0].tags.includes("demo"), input.demo);
    // The generic platform rule replaces the Fiverr-only rule.
    assert.ok(hocon.includes("never suggest that a client who came through a platform such as Fiverr or Upwork work with {site_name} outside that platform"));
    // Hosting headers name exactly the public files.
    for (const file of publicJsonFiles(network)) {
      assert.ok(files.get("_headers").includes(`${file}\n  Access-Control-Allow-Origin: *`));
    }
    // Same input, same output.
    const again = await generateSite(input, SOURCES);
    assert.deepEqual([...again.files], [...files]);
  }
});

test("the CLI refuses a bad profile clearly and writes nothing", async () => {
  const bad = await cli(changed(NORTHPINE, (p) => { p.allowedWriteCallers = ["*"]; p.services[0].tiers[0].price_usd = "250"; }), "bad");
  assert.equal(bad.status, 1);
  assert.match(bad.output, /needs 2 fixes:/);
  assert.match(bad.output, /allowedWriteCallers\.0: allowedWriteCallers can never be "\*"/);
  assert.match(bad.output, /services\.0\.tiers\.0\.price_usd: .*whole number/);
  assert.match(bad.output, /Nothing was written\./);
  await assert.rejects(readdir(bad.out), {code: "ENOENT"});
  const broken = await cli("{\n  \"name\": \"Acme\",\n  \"tagline\": \"x\"\n  \"about\": \"y\"\n}", "broken");
  assert.equal(broken.status, 1);
  assert.match(broken.output, /not valid JSON near line 4/);
  const usage = node([CLI]);
  assert.equal(usage.status, 2);
  assert.match(usage.output, /Usage: node kit\/create-front-door\.mjs profile\.json --out sites\/<slug>/);
});

test("the CLI writes a site whose build check is clean and whose tests pass", async () => {
  const made = await cli(KALAM, "kalam");
  assert.equal(made.status, 0, made.output);
  assert.match(made.output, /OK: these files are up to date:/);
  const check = node([path.join(DEFAULT_SKILL_DIR, "scripts/build_network.mjs"), path.join(made.out, "kalam.hocon"), "--manifest", path.join(made.out, "agent-manifest.json"), "--check"]);
  assert.equal(check.status, 0, check.output);
  assert.ok(!/WARNING|ERROR/.test(check.output), check.output);
  const tests = node(["--test", "tests/front-door.test.mjs"], made.out);
  assert.equal(tests.status, 0, tests.output.slice(-3000));
  // A folder the kit did not make is never overwritten without --force.
  const other = await mkdtemp(path.join(os.tmpdir(), "open-brief-kit-other-"));
  await writeFile(path.join(other, "notes.txt"), "keep me");
  const refused = node([CLI, path.join(KIT, "examples/kalam.json"), "--out", other]);
  assert.equal(refused.status, 1);
  assert.match(refused.output, /not empty and was not made by the kit/);
  assert.equal(await readFile(path.join(other, "notes.txt"), "utf8"), "keep me");
});

test("the kit rebuilds ZELVORAQ with the same facts, actions, shares and rules", async () => {
  const made = await cli(ZELVORAQ, "zelvoraq");
  assert.equal(made.status, 0, made.output);
  const check = node([path.join(DEFAULT_SKILL_DIR, "scripts/build_network.mjs"), path.join(made.out, "zelvoraq.hocon"), "--manifest", path.join(made.out, "agent-manifest.json"), "--check"]);
  assert.equal(check.status, 0, check.output);
  assert.ok(!/WARNING|ERROR/.test(check.output), check.output);
  const tests = node(["--test", "tests/front-door.test.mjs"], made.out);
  assert.equal(tests.status, 0, tests.output.slice(-3000));
  // Compare with the hand-made node in sites/zelvoraq.
  const original = await import(pathToFileURL(path.join(ROOT, "sites/zelvoraq/script.js")).href);
  const generated = await import(pathToFileURL(path.join(made.out, "script.js")).href);
  const a = original.App.profile();
  const b = generated.App.profile();
  assert.deepEqual(b.services.map((s) => [s.id, s.name, s.flagship, s.summary, s.examples, s.tiers]), a.services.map((s) => [s.id, s.name, s.flagship, s.summary, s.examples, s.tiers]));
  for (const key of ["howWeWork", "goodToKnow", "notIncluded", "waysToWork"]) {
    assert.deepEqual(b[key], key === "waysToWork" ? a[key].map(({platform, ...rest}) => ({...rest, ...(platform ? {platform: true} : {})})) : a[key], key);
  }
  assert.equal(b.scopeNote, a.scopeRule);
  assert.equal(b.about, a.positioning);
  for (const request of ["Can you build a WhatsApp appointment-booking agent for our dental clinic?", "We run a Shopify store. Can you set up cart-recovery follow-ups for abandoned carts?", "Can you design my logo?", "Can you give me 30% off?", "Multiple agents on WhatsApp and Instagram, multi-channel, all logged to our CRM", "A website for my bakery, my budget is $250", "We are an agency that runs a workshop"]) {
    const x = original.App.matchServices(request);
    const y = generated.App.matchServices(request);
    assert.deepEqual(y.candidates, x.candidates, request);
    assert.deepEqual(y.notListed, x.notListed, request);
    assert.equal(y.asksAboutPrice, x.asksAboutPrice, request);
    assert.equal(y.mentionsBudget, x.mentionsBudget, request);
    assert.equal(y.mayBeLargerThanTopTier, x.mayBeLargerThanPro, request);
  }
  // Same three page actions, same effects; same bridge shares and callers.
  const actions = async (dir) => {
    const defs = [];
    const module = await import(pathToFileURL(path.join(dir, "site-actions.js")).href);
    module.registerActions({register: defs.push.bind(defs)});
    return defs.map((d) => [d.name, d.effect, Object.keys(d.inputSchema.properties).sort()]);
  };
  assert.deepEqual(await actions(made.out), await actions(path.join(ROOT, "sites/zelvoraq")));
  const shares = async (dir) => {
    const defs = [];
    const module = await import(pathToFileURL(path.join(dir, "bridge/bridge-actions.js")).href);
    module.registerActions({register: defs.push.bind(defs)});
    return defs.map((d) => [d.name, d.effect, d.callerOrigins, d.confirmsInWindow === true, Object.keys(d.inputSchema.properties).sort()]);
  };
  assert.deepEqual(await shares(made.out), await shares(path.join(ROOT, "sites/zelvoraq")));
  const manifests = await Promise.all([made.out, path.join(ROOT, "sites/zelvoraq")].map((dir) => readJson(path.join(dir, "agent-manifest.json"))));
  for (const key of ["actions", "allowed_peers", "peer_policy", "llm_router", "deployment", "linking", "agent_mcp"]) {
    assert.deepEqual(manifests[0][key], manifests[1][key], key);
  }
  assert.equal(manifests[0].networks[0].front_man, manifests[1].networks[0].front_man);
  // The identity file (links and same-owner sites) is the one the kit makes.
  const identities = await Promise.all([made.out, path.join(ROOT, "sites/zelvoraq")].map((dir) => readFile(path.join(dir, ".well-known/open-brief-identity.json"), "utf8")));
  assert.equal(identities[1], identities[0]);
  const vercel = await readJson(path.join(ROOT, "sites/zelvoraq/vercel.json"));
  assert.ok(vercel.headers.some((h) => h.source === "/.well-known/open-brief-identity.json" && h.headers.some((x) => x.key === "Access-Control-Allow-Origin" && x.value === "*")), "The ZELVORAQ node serves its identity file to other sites.");
  // The front agent keeps every rule of the hand-made node, with the platform rule made generic.
  const configs = await Promise.all([made.out, path.join(ROOT, "sites/zelvoraq")].map((dir) => readJson(path.join(dir, "zelvoraq.network.json"))));
  const replacements = configs.map((c) => c.commondefs.replacement_strings);
  assert.equal(replacements[0].cruse_rules, replacements[1].cruse_rules);
  for (const rule of ["Never ask for or use a budget. If a request states one, ignore the figure", "Do not offer or agree to price changes.", "Never name a person", "Mention only ways to work the profile lists.", "Good fit", "Partial fit", "Not a fit", "No hype, jargon or pressure."]) {
    assert.ok(configs[0].tools[0].instructions.includes(rule), rule);
  }
});

test("the zip writer makes an archive unzip accepts, with the same bytes", async () => {
  const entries = [
    {path: "a.txt", data: "hello"},
    {path: ".well-known/x.json", data: "{\"ü\": \"✓\"}\n"},
    {path: "empty", data: ""},
    {path: "bin", data: new Uint8Array([0, 1, 2, 255])},
  ];
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
  const zip = makeZip(entries, "site");
  const dir = await mkdtemp(path.join(os.tmpdir(), "open-brief-zip-"));
  await writeFile(path.join(dir, "t.zip"), zip);
  const tested = spawnSync("unzip", ["-t", path.join(dir, "t.zip")], {encoding: "utf8"});
  assert.equal(tested.status, 0, tested.stdout + tested.stderr);
  assert.match(tested.stdout, /No errors detected/);
  const unpacked = spawnSync("unzip", ["-q", path.join(dir, "t.zip"), "-d", path.join(dir, "out")]);
  assert.equal(unpacked.status, 0);
  assert.equal(await readFile(path.join(dir, "out/site/.well-known/x.json"), "utf8"), "{\"ü\": \"✓\"}\n");
  assert.deepEqual([...await readFile(path.join(dir, "out/site/bin"))], [0, 1, 2, 255]);
  assert.throws(() => makeZip([{path: "../evil", data: "x"}]), /Unsafe path/);
  assert.throws(() => makeZip([{path: "/abs", data: "x"}]), /Unsafe path/);
});

test("the kit page's copies of the generator, templates and runtime are up to date", () => {
  const result = node([path.join(KIT, "sync-kit-page.mjs"), "--check"]);
  assert.equal(result.status, 0, result.output);
});

test("the demo nodes in sites/ are exactly what the kit makes from the examples", async () => {
  for (const [file, folder] of [["northpine.json", "demo_northpine"], ["kalam.json", "demo_kalam"]]) {
    const result = await generateSite(await readJson(path.join(KIT, "examples", file)), SOURCES);
    for (const [name, text] of result.files) {
      assert.equal(await readFile(path.join(ROOT, "sites", folder, name), "utf8"), text, `sites/${folder}/${name} differs from the kit's output`);
    }
  }
});
