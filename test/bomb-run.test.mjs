import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { createUi, makeReader, stripModule } from "./harness.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { read, exists, files } = makeReader(ROOT);

const decksSource = stripModule(read("bomb-run/mods/bomb-run/decks.js"));
const configSource = stripModule(read("bomb-run/mods/bomb-run/config.js"));
const gameSource = stripModule(read("bomb-run/mods/bomb-run/game.js"));
const sceneSource = stripModule(read("bomb-run/mods/bomb-run/scene.js"));
const uiSource = stripModule(read("bomb-run/mods/bomb-run/ui.js"));
const mainSource = stripModule(read("bomb-run/mods/bomb-run/main.js")).replace("export default class BombRun", "class BombRun");
const bundleSource = `${decksSource}\n${configSource}\n${gameSource}\n${sceneSource}\n${uiSource}\n${mainSource}`;

const core = new Function(`${decksSource}\n${configSource}\n${gameSource}\nreturn { DEFAULT_DECKS, DEFAULT_CONFIG, resolveConfig, resolveAsset, resolveActorAtlas, resolvePortrait, newGame, powerFor, deckFor, tick, placeBomb, movePlayer };`)();

function makeHarness({
  layoutName = "main",
  ownProps = { overlay: "bomb-run-overlay" },
  sharedState = {},
  fileContents = {},
  checkingRun = false,
} = {}) {
  const ui = createUi({ trackKids: true });
  const state = {
    layoutName,
    sharedState: { ...sharedState },
    ownProps,
    tasks: [],
    timers: [],
    opened: [],
    closed: [],
    commands: [],
    storage: new Map(),
    focused: true,
    agents: [
      { address: "a1", space: "s1", focused: true, status: "working", program: { name: "Claude Code" } },
      { address: "a2", space: "s1", focused: false, status: "idle", program: { name: "Codex" } },
    ],
  };
  const cx = {
    notify() {},
    stop_propagation() {},
    focus_handle: () => ({ focus() { state.focused = true; }, is_focused: () => state.focused }),
    timer: { every(ms, callback) { state.timers.push({ ms, callback }); } },
    spawn(fn) { state.tasks.push(fn(cx)); },
  };
  const t = new Proxy({}, { get: () => "#abcdef" });
  const host = {
    ...ui,
    agents: () => state.agents,
    spaces: () => [{ id: "s1", active: true }],
    appHome: () => "/herdr-home",
    readTextFile: async (path) => {
      if (Object.hasOwn(fileContents, path)) return fileContents[path];
      throw new Error(`ENOENT: ${path}`);
    },
    shared: (key) => (key === "layout" ? state.layoutName : state.sharedState[key]),
    theme: () => t,
    checking: () => checkingRun,
    props: () => state.ownProps,
    settings: () => ({ zoom: 1 }),
    window: () => ({ visible: true }),
    layout: () => ({ id: "root", children: [] }),
    closeOverlay: (id) => state.closed.push(id),
    run: (...args) => state.commands.push(args),
    openOverlay: (args) => state.opened.push(args),
    localStorage: {
      getItem: (key) => state.storage.get(key) ?? null,
      setItem: (key, value) => state.storage.set(key, value),
    },
  };
  const BombRun = new Function("host", `const { ${Object.keys(host).join(", ")} } = host;\n${bundleSource}\nreturn BombRun;`)(host);
  const view = new BombRun();
  view.init({}, cx);
  const flush = async () => {
    while (state.tasks.length) {
      const pending = state.tasks.splice(0);
      await Promise.all(pending);
    }
  };
  const render = () => { ui.nodes.length = 0; view.render(cx); return ui.nodes; };
  return { state, view, cx, ui, flush, render };
}

test("standalone Herdr community mod package structure meets herdr-mod spec", () => {
  assert(!exists("layouts"), "herdr-mod repos must not contain a layouts/ folder");
  assert(!exists("bomb-run/layouts"), "bomb-run package must not contain a layouts/ folder");
  assert(!exists("mods"), "Standalone mods live inside bomb-run/ and doom-scroll/, not a root mods/ folder");
  assert(!exists("RECIPE.md"), "RECIPE.md lives inside each standalone mod folder, not at repo root");
  assert(!exists("preview.png"), "preview.png lives inside each standalone mod folder, not at repo root");
  assert(!exists("bomb-run/mods/bomb-run/RECIPE.md"), "Keep RECIPE.md at bomb-run/ root, not inside runtime mods/bomb-run/");
  assert(!exists("bomb-run/mods/bomb-run/preview.png"), "Keep preview.png at bomb-run/ root, not inside runtime mods/bomb-run/");
  for (const required of [
    "bomb-run/RECIPE.md",
    "bomb-run/AGENT.md",
    "bomb-run/preview.png",
    "bomb-run/keys.json",
    "bomb-run/mods/bomb-run/mod.json",
    "bomb-run/mods/bomb-run/main.js",
    "bomb-run/mods/bomb-run/game.js",
    "bomb-run/mods/bomb-run/scene.js",
    "bomb-run/mods/bomb-run/ui.js",
    "bomb-run/mods/bomb-run/config.js",
    "bomb-run/mods/bomb-run/decks.js",
    "bomb-run/mods/bomb-run/icon.svg",
  ]) {
    assert(exists(required), `Missing required standalone mod file: ${required}`);
  }
  const modJson = JSON.parse(read("bomb-run/mods/bomb-run/mod.json"));
  assert.equal(modJson.place, "none");
  assert.equal(modJson.palette[0].command, "mod.open");
  assert.equal(modJson.palette[0].args.name, "bomb-run");

  const keys = JSON.parse(read("bomb-run/keys.json"));
  assert.equal(keys.global["ctrl-shift-g"], "mod.open:bomb-run");

  const recipe = read("bomb-run/RECIPE.md");
  for (const heading of ["# Bomb Run", "## What you see", "## How it behaves", "## Built from", "## Watch out", "## Done when"]) {
    assert(recipe.includes(heading), `bomb-run/RECIPE.md missing section: ${heading}`);
  }
  assert(recipe.includes("![Bomb Run](preview.png)"));

  const png = readFileSync(resolve(ROOT, "bomb-run/preview.png"));
  assert.equal(png.subarray(1, 4).toString(), "PNG");
});

test("default standalone sprites and art are reproducible pixel geometry with zero missing files", () => {
  const sprites = files("bomb-run/mods/bomb-run/sprites");
  const art = files("bomb-run/mods/bomb-run/art");
  assert.equal(sprites.length, 8);
  assert.equal(files("bomb-run/mods/bomb-run/art/actors").length, 32);

  const tmp = mkdtempSync(resolve(tmpdir(), "bomb-run-art-"));
  try {
    const outArt = resolve(tmp, "art");
    const outSprites = resolve(tmp, "sprites");
    const res = spawnSync("python3", [
      resolve(ROOT, "tools/build-bomb-run-art.py"),
      "--output", outArt,
      "--sprites", outSprites,
    ], { encoding: "utf8" });
    assert.equal(res.status, 0, res.stderr);
    for (const rel of sprites) {
      const name = rel.slice("bomb-run/mods/bomb-run/sprites/".length);
      assert.equal(readFileSync(resolve(outSprites, name), "utf8"), read(rel), rel);
    }
    for (const rel of art) {
      const name = rel.slice("bomb-run/mods/bomb-run/art/".length);
      assert.equal(readFileSync(resolve(outArt, name), "utf8"), read(rel), rel);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }

  // Every asset rendered in standalone default mode exists on disk
  const app = makeHarness();
  const nodes = app.render();
  for (const node of nodes.filter((n) => n.asset)) {
    assert(exists(`bomb-run/${node.asset}`), `Missing default asset: bomb-run/${node.asset}`);
  }
  assert(nodes.some((n) => n.asset === "mods/bomb-run/sprites/sapper.svg"));
  assert(nodes.some((n) => n.asset === "mods/bomb-run/art/deck-reactor.svg"));
  assert(nodes.some((n) => n.asset === "mods/bomb-run/art/actors/sapper-down.svg"));
});

test("resolveConfig supports surgical partial overrides (single sprites, cast-only, and full skins)", () => {
  // 1. Single-file sprite override keeps all other default art intact
  const bombOnly = core.resolveConfig({
    art: {
      files: {
        "bomb-0.svg": "mods/custom/my-bomb-0.svg",
        "crate-0.svg": "mods/custom/my-crate.svg",
      },
    },
  });
  assert.equal(core.resolveAsset(bombOnly, "bomb-0.svg"), "mods/custom/my-bomb-0.svg");
  assert.equal(core.resolveAsset(bombOnly, "bomb-1.svg"), "mods/bomb-run/art/bomb-1.svg");
  assert.equal(core.resolveAsset(bombOnly, "crate-0.svg"), "mods/custom/my-crate.svg");
  assert.equal(core.resolvePortrait(bombOnly, "sapper"), "mods/bomb-run/sprites/sapper.svg");

  // 2. Cast-only override replaces characters while keeping default decks and bombs
  const castOnly = core.resolveConfig({
    spriteDir: "mods/rpg/sprites",
    actorsDir: "mods/rpg/actors",
    defaultHero: "knight",
    repeatable: "goblin",
    heroNames: { knight: "Sir Byte", goblin: "Goblin" },
    hostiles: ["goblin", "knight"],
  });
  assert.equal(castOnly.artDir, "mods/bomb-run/art");
  assert.equal(core.resolveAsset(castOnly, "deck-reactor.svg"), "mods/bomb-run/art/deck-reactor.svg");
  assert.equal(core.resolvePortrait(castOnly, "knight"), "mods/rpg/sprites/knight.svg");
  assert.equal(core.resolveActorAtlas(castOnly, "knight", "right"), "mods/rpg/actors/knight-right.svg");
  assert(!Object.hasOwn(castOnly.heroNames, "sapper"));

  // 3. Malformed override data is safely ignored
  const hardened = core.resolveConfig({
    decks: [{ id: "bad", name: "Bad", prop: "x", layout: ["too-short"] }],
    defaultHero: "does-not-exist",
    labels: JSON.parse('{"__proto__":{"polluted":true},"dropLabel":"Fire"}'),
  });
  assert.equal(hardened.decks.length, 8);
  assert.equal(hardened.defaultHero, "sapper");
  assert.equal(hardened.labels.dropLabel, "Fire");
  assert.equal(({}).polluted, undefined);
});

test("runtime override layers respect precedence and live layout switching", async () => {
  const customSkin = {
    id: "custom-layout",
    domPrefix: "custom-run",
    title: "Custom Run",
    artDir: "mods/custom-tabs/arcade",
    spriteDir: "mods/custom-agents/sprites",
    defaultHero: "knight",
    repeatable: "goblin",
    heroNames: { knight: "Sir Byte", goblin: "Goblin" },
    hostiles: ["goblin", "knight"],
    art: { bombPrefix: "orb", crate: "barrel-0.svg" },
    labels: { dropLabel: "Cast" },
  };
  const app = makeHarness({
    layoutName: "custom",
    sharedState: { "bomb-run.overrides": { custom: customSkin } },
    fileContents: {
      "/herdr-home/mods/bomb-run/override.json": JSON.stringify({
        labels: { scoreLabel: "GlobalScore", dropLabel: "GlobalDrop" },
      }),
      "/herdr-home/mods/bomb-run/overrides/custom.json": JSON.stringify({
        labels: { hostilesLabel: "FileFoes" },
      }),
    },
  });
  await app.flush();
  const nodes = app.render();
  assert.equal(app.view.cfg.id, "custom-layout");
  assert.equal(app.view.cfg.labels.scoreLabel, "GlobalScore", "global file override applies when not shadowed");
  assert.equal(app.view.cfg.labels.hostilesLabel, "FileFoes", "layout file override applies when not shadowed");
  assert.equal(app.view.cfg.labels.dropLabel, "Cast", "shared layout override beats file override");
  assert(nodes.some((n) => n.asset === "mods/custom-agents/sprites/knight.svg"));
  assert(nodes.some((n) => n.asset === "mods/custom-tabs/arcade/actors/knight-down.svg"));

  // Switching back to main layout restores default Bomb Run sprites automatically!
  app.state.layoutName = "main";
  const mainNodes = app.render();
  assert.equal(app.view.cfg.id, "default");
  assert.equal(app.view.game.hero, "sapper");
  assert(mainNodes.some((n) => n.asset === "mods/bomb-run/sprites/sapper.svg"));
  assert(mainNodes.some((n) => n.asset === "mods/bomb-run/art/actors/sapper-down.svg"));
});

test("props.override works both inline and as a JSON file path, beating shared overrides", async () => {
  // 1. Inline props.override beats shared
  const inlineApp = makeHarness({
    layoutName: "main",
    ownProps: {
      panel: "panel",
      stack: "panel-body",
      child: "bomb-run",
      override: {
        art: { files: { "bomb-0.svg": "mods/inline/bomb.svg" } },
      },
    },
    sharedState: {
      "bomb-run.override": { art: { files: { "bomb-0.svg": "mods/shared/bomb.svg" } } },
    },
  });
  const inlineNodes = inlineApp.render();
  assert(inlineNodes.some((n) => n.asset === "mods/inline/bomb.svg"));

  // 2. String path props.override loads JSON via readTextFile
  const pathApp = makeHarness({
    layoutName: "custom",
    ownProps: {
      panel: "panel",
      stack: "panel-body",
      child: "bomb-run",
      override: "mods/my-skin/bomb-run-override.json",
    },
    fileContents: {
      "/herdr-home/mods/my-skin/bomb-run-override.json": JSON.stringify({
        id: "file-prop-skin",
        art: { files: { "crate-0.svg": "mods/my-skin/crate.svg" } },
      }),
    },
  });
  await pathApp.flush();
  const pathNodes = pathApp.render();
  assert.equal(pathApp.view.cfg.id, "file-prop-skin");
  assert(pathNodes.some((n) => n.asset === "mods/my-skin/crate.svg"));
});
