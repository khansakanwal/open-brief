#!/usr/bin/env node
// The Open Brief Kit command line: one profile in, an agentified front-door site out.
//
//   node kit/create-front-door.mjs profile.json --out sites/<slug> [--force] [--skill DIR]
//
// It checks the profile (and stops with a plain list of what to fix), writes the whole
// site, then runs the agentify-website skill's build_network.mjs to write the generated
// network files and again with --check. The exit code is 0 only when all of that passed.
import { spawnSync } from "node:child_process";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { generateSite } from "./lib/generate.mjs";
import { DEFAULT_SKILL_DIR, nodeSources } from "./lib/node-sources.mjs";
import { formatErrors } from "./lib/schema.mjs";

const USAGE = "Usage: node kit/create-front-door.mjs profile.json --out sites/<slug> [--force] [--skill DIR]";

/**
 * Read the command line.
 *
 * :param argv: The arguments after the script name.
 * :return: {profile, out, force, skill}.
 * :raises Error: With the usage line when something is missing.
 */
function parseArgs(argv) {
  const options = {profile: null, out: null, force: false, skill: DEFAULT_SKILL_DIR};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--out" || arg === "--skill") {
      if (argv[i + 1] === undefined) {
        throw new Error(`${arg} needs a value.\n${USAGE}`);
      }
      options[arg.slice(2)] = argv[++i];
    } else if (arg === "--force") {
      options.force = true;
    } else if (arg === "--help" || arg === "-h") {
      throw new Error(USAGE);
    } else if (options.profile === null) {
      options.profile = arg;
    } else {
      throw new Error(`Unexpected argument: ${arg}\n${USAGE}`);
    }
  }
  if (options.profile === null || options.out === null) {
    throw new Error(USAGE);
  }
  return options;
}

/**
 * Read and parse the profile, with a readable message for a JSON mistake.
 *
 * :param file: The profile file.
 * :return: The parsed profile.
 * :raises Error: When it cannot be read or parsed.
 */
async function readProfile(file) {
  let text;
  try {
    text = await readFile(file, "utf8");
  } catch (error) {
    throw new Error(`Cannot read the profile ${file}: ${error.code === "ENOENT" ? "no such file" : error.message}.`);
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    const at = /position (\d+)/.exec(error.message);
    let where = "";
    if (at) {
      const before = text.slice(0, Number(at[1]));
      const line = before.split("\n").length;
      where = ` near line ${line}, column ${Number(at[1]) - before.lastIndexOf("\n")}`;
    }
    throw new Error(`The profile ${file} is not valid JSON${where}: ${error.message}. Check for a missing comma or quote.`);
  }
}

/**
 * Make sure the output folder can be written: new, empty, or an earlier kit site.
 *
 * :param out: The output folder.
 * :param force: True to replace a folder that is not a kit site.
 * :raises Error: When the folder holds something else.
 */
async function prepareOut(out, force) {
  let entries = [];
  try {
    if (!(await stat(out)).isDirectory()) {
      throw new Error(`${out} exists and is not a folder.`);
    }
    entries = await readdir(out);
  } catch (error) {
    if (error.code === "ENOENT") {
      await mkdir(out, {recursive: true});
      return;
    }
    throw error;
  }
  if (!entries.length) {
    return;
  }
  if (!entries.includes("kit-profile.json") && !force) {
    throw new Error(`${out} is not empty and was not made by the kit. Choose another --out folder, or add --force to replace it.`);
  }
  // An earlier kit site: start clean, so no file from an older profile stays behind.
  for (const entry of entries) {
    await rm(path.join(out, entry), {recursive: true, force: true});
  }
}

/**
 * Run build_network.mjs and print its output.
 *
 * :param skill: The skill folder.
 * :param out: The site folder.
 * :param network: The network name.
 * :param check: True for --check.
 * :return: The exit code.
 */
function build(skill, out, network, check) {
  const args = [path.join(skill, "scripts/build_network.mjs"), path.join(out, `${network}.hocon`), "--manifest", path.join(out, "agent-manifest.json")];
  if (check) {
    args.push("--check");
  }
  const result = spawnSync(process.execPath, args, {encoding: "utf8"});
  process.stdout.write(result.stdout);
  process.stderr.write(result.stderr);
  return result.status;
}

/**
 * Run the command.
 *
 * :param argv: The arguments after the script name.
 * :return: The exit code.
 */
async function main(argv) {
  let options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    console.error(error.message);
    return 2;
  }
  let profile;
  try {
    profile = await readProfile(options.profile);
  } catch (error) {
    console.error(error.message);
    return 1;
  }
  const result = await generateSite(profile, await nodeSources(options.skill));
  if (!result.ok) {
    console.error(`The profile ${options.profile} needs ${result.errors.length === 1 ? "one fix" : `${result.errors.length} fixes`}:\n${formatErrors(result.errors)}`);
    console.error("Nothing was written.");
    return 1;
  }
  try {
    await prepareOut(options.out, options.force);
  } catch (error) {
    console.error(error.message);
    return 1;
  }
  for (const [file, text] of result.files) {
    const target = path.join(options.out, file);
    await mkdir(path.dirname(target), {recursive: true});
    await writeFile(target, text);
  }
  console.log(`Wrote ${result.files.size} files for "${result.profile.name}" (network ${result.network}) to ${options.out}.`);
  console.log("Building the network with build_network.mjs:");
  if (build(options.skill, options.out, result.network, false) !== 0) {
    console.error("build_network.mjs failed. See above.");
    return 1;
  }
  console.log("Checking with build_network.mjs --check:");
  if (build(options.skill, options.out, result.network, true) !== 0) {
    console.error("build_network.mjs --check failed. See above.");
    return 1;
  }
  console.log(`Done. Serve it with: node ${path.relative(process.cwd(), path.join(options.skill, "scripts/serve_site.mjs"))} ${options.out} --port 8080`);
  console.log(`Test it with: node --test "${options.out}/tests/*.test.mjs"`);
  return 0;
}

process.exitCode = await main(process.argv.slice(2));
