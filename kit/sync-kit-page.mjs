#!/usr/bin/env node
// Copies what the browser-based kit page (sites/kit/) needs from the kit and the
// agentify-website skill, so the page builds exactly what the CLI builds:
//
//   kit/lib/{schema,generate,zip}.mjs      -> sites/kit/lib/
//   kit/templates/**                       -> sites/kit/kit-templates/
//   kit/examples/*.json                    -> sites/kit/examples/
//   skill runtime/**                       -> sites/kit/runtime/  (unchanged)
//   skill templates/tests helpers          -> sites/kit/kit-templates/skill-tests/
//   skill templates/bridge/action-bridge.html -> sites/kit/kit-templates/skill-bridge/
//   and sites/kit/kit-files.json, the list of files the page fetches.
//
//   node kit/sync-kit-page.mjs           write the copies
//   node kit/sync-kit-page.mjs --check   fail when a copy is missing or out of date
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { TEST_HELPERS } from "./lib/generate.mjs";
import { DEFAULT_SKILL_DIR, KIT_DIR, listFiles } from "./lib/node-sources.mjs";

const PAGE_DIR = path.resolve(KIT_DIR, "../sites/kit");
const LIB_FILES = ["schema.mjs", "generate.mjs", "zip.mjs"];

/**
 * Work out every copy: target path (inside sites/kit) -> source path.
 *
 * :return: The map, and the kit-files.json text.
 */
async function plan() {
  const copies = new Map();
  for (const file of LIB_FILES) {
    copies.set(`lib/${file}`, path.join(KIT_DIR, "lib", file));
  }
  const templates = await listFiles(path.join(KIT_DIR, "templates"));
  for (const file of templates) {
    copies.set(`kit-templates/${file}`, path.join(KIT_DIR, "templates", file));
  }
  for (const file of (await readdir(path.join(KIT_DIR, "examples"))).filter((f) => f.endsWith(".json")).sort()) {
    copies.set(`examples/${file}`, path.join(KIT_DIR, "examples", file));
  }
  const runtime = await listFiles(path.join(DEFAULT_SKILL_DIR, "runtime"));
  for (const file of runtime) {
    copies.set(`runtime/${file}`, path.join(DEFAULT_SKILL_DIR, "runtime", file));
  }
  for (const name of TEST_HELPERS) {
    copies.set(`kit-templates/skill-tests/${name}`, path.join(DEFAULT_SKILL_DIR, "templates/tests", name));
  }
  copies.set("kit-templates/skill-bridge/action-bridge.html", path.join(DEFAULT_SKILL_DIR, "templates/bridge/action-bridge.html"));
  const list = {
    note: "Written by kit/sync-kit-page.mjs. The files the kit page fetches to build a site.",
    runtime: runtime,
    examples: [...copies.keys()].filter((k) => k.startsWith("examples/")).map((k) => k.slice("examples/".length)),
  };
  return {copies: copies, listText: `${JSON.stringify(list, null, 2)}\n`};
}

/**
 * Write the copies, or check them.
 *
 * :param check: True to only compare.
 * :return: The exit code.
 */
async function main(check) {
  const {copies, listText} = await plan();
  const problems = [];
  if (!check) {
    // Start the copied folders clean, so a file removed from a source goes too.
    for (const folder of ["lib", "kit-templates", "examples", "runtime"]) {
      await rm(path.join(PAGE_DIR, folder), {recursive: true, force: true});
    }
  }
  const expected = new Map(copies);
  for (const [target, source] of expected) {
    const data = await readFile(source);
    const full = path.join(PAGE_DIR, target);
    if (check) {
      let current = null;
      try {
        current = await readFile(full);
      } catch {
        problems.push(`missing: sites/kit/${target}`);
        continue;
      }
      if (!current.equals(data)) {
        problems.push(`out of date: sites/kit/${target}`);
      }
    } else {
      await mkdir(path.dirname(full), {recursive: true});
      await writeFile(full, data);
    }
  }
  const listFile = path.join(PAGE_DIR, "kit-files.json");
  if (check) {
    let current = "";
    try {
      current = await readFile(listFile, "utf8");
    } catch {
      // Reported below.
    }
    if (current !== listText) {
      problems.push("out of date: sites/kit/kit-files.json");
    }
    for (const folder of ["lib", "kit-templates", "examples", "runtime"]) {
      for (const file of await listFiles(path.join(PAGE_DIR, folder)).catch(() => [])) {
        if (!expected.has(`${folder}/${file}`)) {
          problems.push(`extra: sites/kit/${folder}/${file}`);
        }
      }
    }
  } else {
    await writeFile(listFile, listText);
  }
  if (problems.length) {
    console.log(`The kit page's copies are not in sync. Run node kit/sync-kit-page.mjs.\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    return 1;
  }
  console.log(check ? `OK: sites/kit has the ${copies.size} copied files, up to date.` : `OK: copied ${copies.size} files into sites/kit.`);
  return 0;
}

process.exitCode = await main(process.argv.includes("--check"));
