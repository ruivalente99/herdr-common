#!/usr/bin/env node
import { existsSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { checkPackSync, loadPackConfig, syncPack } from "../src/sync.mjs";

const COMMON_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function discoverPacks() {
  const parent = resolve(COMMON_ROOT, "..");
  return readdirSync(parent, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(resolve(parent, entry.name, "pack.config.mjs")))
    .map((entry) => resolve(parent, entry.name))
    .sort();
}

function resolveTargets(args) {
  if (args.includes("--all")) {
    const packs = discoverPacks();
    if (!packs.length) throw new Error(`No sibling repos with pack.config.mjs found next to ${COMMON_ROOT}`);
    return packs;
  }
  const paths = args.filter((a) => !a.startsWith("-"));
  return (paths.length ? paths : [process.cwd()]).map((p) => resolve(p));
}

function usage() {
  console.log(`herdr-pack — shared Herdr pack engine sync & verification CLI

Usage:
  herdr-pack sync     [pack-dir ... | --all]   Sync mods, layout, and install.sh from herdr-common + pack.config.mjs
  herdr-pack check    [pack-dir ... | --all]   Fail if any synced file has drifted from herdr-common + pack.config.mjs
  herdr-pack test     [pack-dir ... | --all]   Run the shared regression test suite for each pack
  herdr-pack validate [pack-dir ... | --all]   Run \`herdr-app check\` on all 8 mods of each pack`);
}

const [command, ...rest] = process.argv.slice(2);
if (!command || command === "-h" || command === "--help") {
  usage();
  process.exit(0);
}

const targets = resolveTargets(rest);
let exitCode = 0;

if (command === "sync") {
  for (const dir of targets) {
    const { pack, written, unchanged, removed } = await syncPack(dir);
    console.log(`[sync] ${pack.name} (${dir}): ${written.length} updated, ${unchanged.length} unchanged${removed.length ? `, ${removed.length} removed` : ""}`);
  }
} else if (command === "check") {
  for (const dir of targets) {
    const res = await checkPackSync(dir);
    if (res.ok) {
      console.log(`[ok]   ${res.pack.name} (${dir}) is in sync with herdr-common`);
    } else {
      exitCode = 1;
      console.error(`[FAIL] ${res.pack.name} (${dir}) is out of sync:`);
      for (const f of res.missing) console.error(`  missing: ${f}`);
      for (const f of res.drifted) console.error(`  drifted: ${f}`);
      for (const f of res.stale) console.error(`  stale:   ${f}`);
    }
  }
} else if (command === "test") {
  for (const dir of targets) {
    console.log(`\n=== Testing ${dir} ===`);
    const res = spawnSync(process.execPath, ["--test", resolve(dir, "tools/pack.test.mjs")], {
      cwd: dir,
      stdio: "inherit",
      env: { ...process.env, HERDR_COMMON: COMMON_ROOT },
    });
    if (res.status !== 0) exitCode = 1;
  }
} else if (command === "validate") {
  for (const dir of targets) {
    const pack = await loadPackConfig(dir);
    console.log(`\n=== Validating ${pack.name} mods with herdr-app check ===`);
    for (const modName of Object.values(pack.mods)) {
      const modDir = resolve(dir, "mods", modName);
      const res = spawnSync("herdr-app", ["check", modDir], { stdio: "inherit" });
      if (res.status !== 0) exitCode = 1;
    }
  }
} else {
  console.error(`Unknown command: ${command}\n`);
  usage();
  exitCode = 1;
}

process.exit(exitCode);
