import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { normalizePackConfig } from "../src/schema.mjs";
import { checkPackSync, computePackFiles, syncPack } from "../src/sync.mjs";

const sampleRaw = {
  id: "sample",
  name: "Sample Pack",
  repoName: "herdr-sample",
  prefix: "sample",
  themes: { light: "day", dark: "night" },
  themePalette: {
    light: { title: "Sample: Day", words: "day light theme" },
    dark: { title: "Sample: Night", words: "night dark theme" },
  },
  locations: {
    kind: "ships",
    defaultBackground: "alpha",
    items: { alpha: { name: "Alpha" }, beta: { name: "Beta" } },
  },
  cast: {
    darkLord: "boss",
    repeatable: "grunt",
    defaultHero: "hero",
    heroes: {
      hero: { name: "Hero", weapon: "sword", weaponKind: "melee", style: "duelist", line: "Ready.", alerts: { done: "{name} done", blocked: "{name} stuck" } },
      boss: { name: "Boss", weapon: "zap", weaponKind: "arcane", style: "heavy", line: "Bow.", alerts: { done: "{name} done", blocked: "{name} stuck" } },
      grunt: { name: "Grunt", weapon: "blaster", weaponKind: "ranged", style: "shooter", line: "Pew.", alerts: { done: "{name} done", blocked: "{name} stuck" } },
    },
  },
  status: { quest: [["working", "busy"]], emptyLabel: "Quiet" },
  agents: {
    mood: { working: "Busy", idle: "Idle", done: "Done", blocked: "Help" },
    roadStages: [{ afterMinutes: 10, mood: "Deep" }],
    battle: {
      activeLabel: "TRAINING", pausedLabel: "PAUSED", unitPluralUpper: "AGENTS",
      blockedLine: "Help!", doneLine: "Done!", fallbackLines: ["Go!", "Ready!"],
      rangedBoltColor: "accent",
      conversations: [{ pair: ["hero", "boss"], lines: [["boss", "Hi"], ["hero", "Bye"]] }],
    },
  },
  alerts: { quest: { finished: { pose: "done", line: "finished" }, "needs you": { pose: "blocked", line: "needs help" } } },
  arena: {
    paletteWords: "sample arena",
    defaultPreset: "main",
    frontStyles: { standby: "STANDBY", support: "SUPPORT", melee: "MELEE", arcane: "ARCANE", counter: "COUNTER", ranged: "RANGED" },
    presets: { main: { name: "Main", heroes: ["hero", "boss"] } },
    conversations: [{ pair: ["hero", "boss"], lines: [["boss", "Hi"], ["hero", "Bye"]] }],
  },
  arcade: {
    id: "bomb-run",
    title: "Bomb Run",
    paletteWords: "sample arcade",
    tabIcon: "bomb.svg",
    hostiles: ["grunt", "boss", "hero"],
    ranks: [{ xp: 0, title: "R1" }, { xp: 200, title: "R2" }, { xp: 600, title: "R3" }, { xp: 1200, title: "R4" }, { xp: 2200, title: "R5" }],
    buffs: {
      range: { name: "Range", short: "Range", level: 2, xp: 200, color: "#111111", hint: "r" },
      nova: { name: "Nova", short: "Nova", level: 6, xp: 1400, color: "#111111", hint: "n" },
      echo: { name: "Echo", short: "Echo", level: 8, xp: 2400, color: "#111111", hint: "e" },
      rack: { name: "Rack", short: "Rack", level: 3, xp: 600, color: "#111111", hint: "k" },
      line: { name: "Line", short: "Line", level: 5, xp: 900, color: "#111111", hint: "l" },
      speed: { name: "Speed", short: "Speed", level: 7, xp: 1800, color: "#111111", hint: "s" },
    },
    art: {
      crate: "coolant-0.svg", bombPrefix: "detonator",
      artWidths: { title: 33, victory: 46, defeat: 43, paused: 40 },
      palette: { ink: "#000000", text: "#ffffff", muted: "#aaaaaa", mint: "#00ff00", edge: "#333333", cardBg: "#111111", buttonBg: "#222222", buttonHover: "#333333", buttonInk: "#ffffff" },
    },
    labels: {
      unit: "Deck", unitShort: "D", payloadNoun: "payload", payloadUpgradeMsg: "Upgraded",
      payloadNames: { standard: "Standard", nova: "Nova", echo: "Echo" },
      readyLine: "Go", readyButton: "Start", wonButton: "Next", lostContact: "Hit", lostBlast: "Boom", lostButton: "Retry",
      pausedLine: "Paused", pausedButton: "Resume", echoTooltip: "Echo", echoBanner: "Echo!",
      boardAriaPrefix: "Board", panelAria: "Panel", optionsTitle: "Options", optionsButtonTip: "Options",
      practiceRole: "Pilot", linkedHint: "Linked", loadoutHeader: "LOADOUT", bombPlural: "charges",
      restartLabel: "Restart", restartTip: "Restart", keysHint: "Keys", scoreLabel: "Score", hostilesLabel: "Hostiles",
      bombCapAria: "Charges", prevPilotTip: "Prev", nextPilotTip: "Next", railHint: "Hint", payloadTipPrefix: "Payload",
      lineTip: "Line", dropLabel: "Drop", dropTip: "Drop",
    },
    decks: Array.from({ length: 8 }, (_, i) => ({
      id: `d${i}`, name: `Deck ${i}`, accent: "#ffffff", floor: "#000000", wall: "#111111", prop: `p${i}`, hint: "h",
      layout: ["#############", "#...........#", "#...........#", "#...........#", "#...........#", "#...........#", "#...........#", "#...........#", "#...........#", "#...........#", "#############"],
    })),
  },
};

test("normalizePackConfig rejects invalid configs with actionable errors", () => {
  assert.throws(() => normalizePackConfig(null), /default object/);
  assert.throws(() => normalizePackConfig({ ...sampleRaw, cast: { ...sampleRaw.cast, darkLord: "missing" } }), /darkLord/);
  assert.throws(() => normalizePackConfig({ ...sampleRaw, locations: { ...sampleRaw.locations, defaultBackground: "missing" } }), /defaultBackground/);
  assert.throws(() => normalizePackConfig({ ...sampleRaw, arcade: { ...sampleRaw.arcade, decks: sampleRaw.arcade.decks.slice(0, 2) } }), /8 decks/);
});

test("syncPack generates all 8 mods cleanly and checkPackSync detects drift and stale files", async () => {
  const dir = mkdtempSync(join(tmpdir(), "herdr-common-test-"));
  try {
    writeFileSync(join(dir, "pack.config.mjs"), `export default ${JSON.stringify(sampleRaw, null, 2)};\n`);
    const first = await syncPack(dir);
    assert(first.written.length > 30);
    assert.equal(first.unchanged.length, 0);

    const second = await syncPack(dir);
    assert.equal(second.written.length, 0, "Second sync must be 100% idempotent");
    assert.equal((await checkPackSync(dir)).ok, true);

    // Drift detection on modified file
    writeFileSync(join(dir, "mods/sample-status/main.js"), "// drifted\n");
    const drifted = await checkPackSync(dir);
    assert.equal(drifted.ok, false);
    assert.deepEqual(drifted.drifted, ["mods/sample-status/main.js"]);

    // Stale legacy file detection & cleanup
    writeFileSync(join(dir, "mods/sample-systems/fleet.js"), "// old\n");
    const stale = await checkPackSync(dir);
    assert.equal(stale.ok, false);
    assert.deepEqual(stale.stale, ["mods/sample-systems/fleet.js"]);

    const healed = await syncPack(dir);
    assert.deepEqual(healed.removed, ["mods/sample-systems/fleet.js"]);
    assert.equal((await checkPackSync(dir)).ok, true);

    // Verify package.json, layout JSON, standalone bomb-run and tabs override were generated cleanly
    const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    assert.equal(pkg.name, "herdr-sample");
    const pack = normalizePackConfig(sampleRaw);
    const computed = computePackFiles(pack).files;
    assert(computed.has("layouts/sample.json"));
    assert(computed.has("mods/bomb-run/main.js"));
    assert(computed.has("mods/bomb-run/sprites/sapper.svg"));
    assert(computed.has("mods/doom-scroll/main.js"));
    assert(computed.has("mods/doom-scroll/native/doom-scroll-host.swift"));
    assert(computed.has("mods/sample-tabs/bomb-run-override.json"));
    assert(computed.has("mods/sample-tabs/bomb-run-override.js"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
