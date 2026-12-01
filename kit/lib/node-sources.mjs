// Node-side sources for the generator: the kit's templates, and the agentify-website
// skill's runtime, test helpers, bridge page and HOCON parser.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/**
 * The kit folder (the parent of lib/).
 */
export const KIT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/**
 * The agentify-website skill vendored next to the kit.
 */
export const DEFAULT_SKILL_DIR = path.resolve(KIT_DIR, "../vendor-agentic-web/skills/agentify-website");

/**
 * List every file under a folder, as sorted "/" paths relative to it.
 *
 * :param dir: The folder.
 * :return: The relative paths.
 */
export async function listFiles(dir) {
  const entries = await readdir(dir, {recursive: true, withFileTypes: true});
  const files = [];
  for (const entry of entries) {
    if (entry.isFile()) {
      const full = path.join(entry.parentPath ?? entry.path, entry.name);
      files.push(path.relative(dir, full).split(path.sep).join("/"));
    }
  }
  return files.sort();
}

/**
 * Build the generator's sources from folders on disk.
 *
 * :param skillDir: The agentify-website skill folder.
 * :return: The sources object generateSite() takes.
 */
export async function nodeSources(skillDir = DEFAULT_SKILL_DIR) {
  const runtimeDir = path.join(skillDir, "runtime");
  const { parseHocon } = await import(pathToFileURL(path.join(runtimeDir, "hocon.js")).href);
  return {
    runtimeFiles: await listFiles(runtimeDir),
    readTemplate: (file) => readFile(path.join(KIT_DIR, "templates", file), "utf8"),
    readRuntime: (file) => readFile(path.join(runtimeDir, file), "utf8"),
    readTestHelper: (name) => readFile(path.join(skillDir, "templates/tests", name), "utf8"),
    bridgePage: await readFile(path.join(skillDir, "templates/bridge/action-bridge.html"), "utf8"),
    parseHocon: parseHocon,
  };
}
