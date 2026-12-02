import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { createUi, makeReader, stripModule } from "./harness.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { read, exists, files } = makeReader(ROOT);

const configSource = stripModule(read("mods/doom-scroll/config.js"));
const stateSource = stripModule(read("mods/doom-scroll/state.js"));
const uiSource = stripModule(read("mods/doom-scroll/ui.js"));
const mainSource = stripModule(read("mods/doom-scroll/main.js"))
  .replace(/hostWindow/g, "window")
  .replace("export default class DoomScroll", "class DoomScroll");

const core = new Function(
  `${configSource}\n${stateSource}\nreturn { PLATFORMS, DEFAULT_PREFS, normalizePrefs, normalizeStats, emptyStats, evaluateGate, panelVisible, formatDuration, agentLabel, parseCookiesText };`,
)();

function makeHarness({
  ownProps = { panel: "panel", stack: "panel-body", child: "doom-scroll" },
  panelHidden = false,
  activeChild = "doom-scroll",
  windowVisible = true,
  platform = "macos",
  checkingRun = false,
  agentList = [
    { address: "a1", space: "s1", tab_name: "feat", focused: true, status: "idle", program: { name: "Claude Code" } },
  ],
} = {}) {
  const ui = createUi({ trackKids: true });
  const state = {
    ownProps,
    panelHidden,
    activeChild,
    windowVisible,
    platform,
    agentList,
    timers: [],
    tasks: [],
    commands: [],
    closed: [],
    openedUrls: [],
    bridgeSyncs: [],
    bridgeCommands: [],
    bridgeCookies: [],
    bridgeShutdowns: 0,
    notifications: [],
    pickedFiles: null,
    fileMap: {},
    storage: new Map(),
    focused: false,
  };

  class MockNativeBridge {
    constructor() {
      this.status = "ready";
      this.error = null;
      this.signedIn = { tiktok: false, reels: false, shorts: false };
    }
    async ensureStarted() { this.status = "ready"; return true; }
    async syncState(payload) { state.bridgeSyncs.push(payload); return { ok: true, loginClosed: false, signedIn: this.signedIn }; }
    async command(name, args) { state.bridgeCommands.push([name, args]); return true; }
    async importCookies(cookies) { state.bridgeCookies.push(cookies); return { ok: true, imported: cookies.length }; }
    async restart() { this.status = "ready"; return true; }
    async shutdown() { state.bridgeShutdowns += 1; this.status = "idle"; }
  }

  const cx = {
    notify() {},
    stop_propagation() {},
    open_url: (url) => state.openedUrls.push(url),
    focus_handle: () => ({ focus() { state.focused = true; }, is_focused: () => state.focused }),
    timer: { every(ms, callback) { state.timers.push({ ms, callback }); } },
    spawn(fn) { state.tasks.push(fn(cx)); },
  };

  const t = new Proxy({}, { get: () => "#abcdef" });
  const host = {
    ...ui,
    NativeBridge: MockNativeBridge,
    agents: () => state.agentList,
    spaces: () => [{ id: "s1", active: true }, { id: "s2", active: false }],
    theme: () => t,
    checking: () => checkingRun,
    props: () => state.ownProps,
    settings: () => ({ zoom: 1 }),
    window: () => ({ visible: state.windowVisible, active: true, platform: state.platform }),
    layout: () => ({
      id: "root",
      children: [{
        id: "panel",
        hidden: state.panelHidden,
        children: [{ id: "panel-body", active: state.activeChild }],
      }],
    }),
    closeOverlay: (id) => state.closed.push(id),
    notify: (n) => state.notifications.push(n),
    pickFiles: async () => state.pickedFiles,
    readTextFile: async (p) => state.fileMap[p] ?? null,
    run: (...args) => state.commands.push(args),
    localStorage: {
      getItem: (key) => state.storage.get(key) ?? null,
      setItem: (key, value) => state.storage.set(key, value),
    },
  };

  const bundle = `${configSource}\n${stateSource}\n${uiSource}\n${mainSource}`;
  const DoomScroll = new Function("host", `const { ${Object.keys(host).join(", ")} } = host;\n${bundle}\nreturn DoomScroll;`)(host);
  const view = new DoomScroll();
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

test("doom-scroll standalone Herdr gallery package meets herdr-mod spec with zero drift", () => {
  assert(!exists("mods/doom-scroll/RECIPE.md"), "Keep RECIPE.md at package root (doom-scroll/), not inside runtime mods/doom-scroll/");
  assert(!exists("mods/doom-scroll/preview.png"), "Keep preview.png at package root (doom-scroll/), not inside runtime mods/doom-scroll/");
  assert(!exists("doom-scroll/layouts"), "herdr-mod packages must not contain a layouts/ folder");

  for (const rel of [
    "doom-scroll/RECIPE.md",
    "doom-scroll/preview.png",
    "doom-scroll/keys.json",
    "mods/doom-scroll/mod.json",
    "mods/doom-scroll/main.js",
    "mods/doom-scroll/ui.js",
    "mods/doom-scroll/state.js",
    "mods/doom-scroll/config.js",
    "mods/doom-scroll/bridge.js",
    "mods/doom-scroll/icon.svg",
    "mods/doom-scroll/icons/volume-on.svg",
    "mods/doom-scroll/icons/volume-off.svg",
    "mods/doom-scroll/icons/reload.svg",
    "mods/doom-scroll/icons/sliders.svg",
    "mods/doom-scroll/icons/close.svg",
    "mods/doom-scroll/icons/chevron-up.svg",
    "mods/doom-scroll/icons/chevron-down.svg",
    "mods/doom-scroll/icons/chevron-left.svg",
    "mods/doom-scroll/icons/external.svg",
    "mods/doom-scroll/native/doom-scroll-host.swift",
  ]) {
    assert(exists(rel), `Missing required doom-scroll file: ${rel}`);
  }

  const recipe = read("doom-scroll/RECIPE.md");
  for (const heading of ["# Doom Scroll", "## What you see", "## How it behaves", "## Built from", "## Watch out", "## Done when"]) {
    assert(recipe.includes(heading), `doom-scroll/RECIPE.md missing section: ${heading}`);
  }
  assert(recipe.includes("![Doom Scroll](preview.png)"), "doom-scroll/RECIPE.md must embed ![Doom Scroll](preview.png)");

  const png = readFileSync(resolve(ROOT, "doom-scroll/preview.png"));
  assert.equal(png.subarray(1, 4).toString(), "PNG");
  assert.equal(png.readUInt32BE(16), 1040);
  assert.equal(png.readUInt32BE(20), 640);

  // Preview generator is deterministic and matches committed doom-scroll/preview.png
  const tmp = mkdtempSync(resolve(tmpdir(), "doom-scroll-preview-"));
  try {
    const outPng = resolve(tmp, "preview.png");
    const res = spawnSync("python3", [resolve(ROOT, "tools/build-doom-scroll-preview.py"), "--output", outPng], { encoding: "utf8" });
    assert.equal(res.status, 0, res.stderr);
    assert(readFileSync(outPng).equals(png), "doom-scroll/preview.png drifted from tools/build-doom-scroll-preview.py");
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }

  // Gallery mirror doom-scroll/mods/doom-scroll/ stays 100% in sync with mods/doom-scroll/
  const srcFiles = files("mods/doom-scroll").map((f) => f.slice("mods/doom-scroll/".length));
  const pkgFiles = files("doom-scroll/mods/doom-scroll").map((f) => f.slice("doom-scroll/mods/doom-scroll/".length));
  assert.deepEqual(pkgFiles, srcFiles, "Run `npm run sync:gallery` to sync doom-scroll/mods/doom-scroll/ with mods/doom-scroll/");
  for (const rel of srcFiles) {
    assert.equal(read(`doom-scroll/mods/doom-scroll/${rel}`), read(`mods/doom-scroll/${rel}`), `Drifted gallery file: ${rel}`);
  }

  const modJson = JSON.parse(read("mods/doom-scroll/mod.json"));
  assert.equal(modJson.place, "none");
  assert.equal(modJson.title, "Doom Scroll");
  assert.equal(modJson.palette[0].command, "mod.open");
  assert.equal(modJson.palette[0].args.name, "doom-scroll");

  const pkgKeys = JSON.parse(read("doom-scroll/keys.json"));
  assert.equal(pkgKeys.global["ctrl-shift-d"], "mod.open:doom-scroll");

  const rootKeys = JSON.parse(read("keys.json"));
  assert.equal(rootKeys.global["ctrl-shift-d"], "mod.open:doom-scroll");
});

test("evaluateGate unlocks strictly while a watched agent is working", () => {
  const vis = { panelVisible: true, windowVisible: true };
  const idleAgents = [{ address: "a1", space: "s1", status: "idle" }];
  const doneAgents = [{ address: "a1", space: "s1", status: "done" }];
  const workingAgents = [{ address: "a1", space: "s1", status: "working" }];
  const mixedBlocked = [
    { address: "a1", space: "s1", status: "working" },
    { address: "a2", space: "s2", status: "blocked" },
  ];

  assert.equal(core.evaluateGate([], "s1", core.DEFAULT_PREFS, null, vis).reason, "no_agents");
  assert.equal(core.evaluateGate(idleAgents, "s1", core.DEFAULT_PREFS, "a1", vis).unlocked, false);
  assert.equal(core.evaluateGate(doneAgents, "s1", core.DEFAULT_PREFS, "a1", vis).reason, "done");

  const live = core.evaluateGate(workingAgents, "s1", core.DEFAULT_PREFS, "a1", vis);
  assert.equal(live.unlocked, true);
  assert.equal(live.reason, "working");

  // Lock on blocked overrides another working agent by default
  const blocked = core.evaluateGate(mixedBlocked, "s1", core.DEFAULT_PREFS, "a1", vis);
  assert.equal(blocked.unlocked, false);
  assert.equal(blocked.reason, "blocked");
  assert.equal(blocked.focusAgent.address, "a2");

  // Disabling lockOnBlocked allows continuing while a1 still works
  const relaxed = core.evaluateGate(mixedBlocked, "s1", { ...core.DEFAULT_PREFS, lockOnBlocked: false }, "a1", vis);
  assert.equal(relaxed.unlocked, true);

  // Scope: space ignores agents working in another space
  const otherSpace = [{ address: "a2", space: "s2", status: "working" }];
  assert.equal(core.evaluateGate(otherSpace, "s1", { ...core.DEFAULT_PREFS, scope: "space" }, "a1", vis).unlocked, false);
  assert.equal(core.evaluateGate(otherSpace, "s2", { ...core.DEFAULT_PREFS, scope: "space" }, "a1", vis).unlocked, true);

  // Hidden panel or window always forces lock
  assert.equal(core.evaluateGate(workingAgents, "s1", core.DEFAULT_PREFS, "a1", { panelVisible: false, windowVisible: true }).unlocked, false);
  assert.equal(core.evaluateGate(workingAgents, "s1", core.DEFAULT_PREFS, "a1", { panelVisible: true, windowVisible: false }).unlocked, false);

  // Daily time limit enforces quota lock even while an agent is working
  const quotaPrefs = { ...core.DEFAULT_PREFS, dailyLimitMin: 15 };
  assert.equal(core.evaluateGate(workingAgents, "s1", quotaPrefs, "a1", vis, { watchMs: 14 * 60_000 }).unlocked, true);
  const hitQuota = core.evaluateGate(workingAgents, "s1", quotaPrefs, "a1", vis, { watchMs: 15 * 60_000 });
  assert.equal(hitQuota.unlocked, false);
  assert.equal(hitQuota.reason, "quota");
});

test("DoomScroll view locks/unlocks live, tracks agent saves, and syncs native bridge", async () => {
  const { state, view, cx, flush, render } = makeHarness();

  // Initially idle -> lock screen renders
  let nodes = render();
  assert(nodes.some((n) => n.calls.some((c) => c[0] === "id" && c[1] === "doom-lock-screen")));
  assert(!nodes.some((n) => n.calls.some((c) => c[0] === "id" && c[1] === "doom-live-backdrop")));

  // Tick while idle -> bridge receives locked=true
  state.timers[0].callback(cx);
  await flush();
  assert.equal(state.bridgeSyncs.at(-1).locked, true);
  assert.equal(state.bridgeSyncs.at(-1).visible, false);

  // Agent starts working -> unlocks immediately
  state.agentList = [{ address: "a1", space: "s1", tab_name: "feat", focused: true, status: "working", program: { name: "Claude Code" } }];
  state.timers[0].callback(cx);
  await flush();
  assert.equal(state.bridgeSyncs.at(-1).locked, false);
  assert.equal(state.bridgeSyncs.at(-1).visible, true);
  assert.equal(view.stats.unlocks, 1);

  nodes = render();
  assert(nodes.some((n) => n.calls.some((c) => c[0] === "id" && c[1] === "doom-live-backdrop")));

  // Switch platform to Reels and skip clip
  view.setPlatform("reels", cx);
  view.stepClip(1, cx);
  await flush();
  assert.equal(state.bridgeSyncs.at(-1).platform, "reels");
  assert.equal(state.bridgeSyncs.at(-1).url, "https://www.instagram.com/reels/");
  assert.equal(state.bridgeCommands.at(-1)[0], "next");
  assert.equal(view.stats.scrolls, 1);

  // Agent finishes -> instant cutoff & increments agent saves
  state.agentList = [{ address: "a1", space: "s1", tab_name: "feat", focused: true, status: "done", program: { name: "Claude Code" } }];
  state.timers[0].callback(cx);
  await flush();
  assert.equal(state.bridgeSyncs.at(-1).locked, true);
  assert.equal(state.bridgeSyncs.at(-1).visible, false);
  assert.equal(view.stats.saves, 1);

  // Switching panel tab away hides feed even if agent resumes working
  state.agentList = [{ address: "a1", space: "s1", tab_name: "feat", focused: true, status: "working", program: { name: "Claude Code" } }];
  state.activeChild = "files";
  state.timers[0].callback(cx);
  await flush();
  assert.equal(state.bridgeSyncs.at(-1).locked, true);
  assert.equal(state.bridgeSyncs.at(-1).visible, false);

  // Options view renders cleanly inside doom-stage (no absolute overlay collapse) and uses valid gpui::Role names
  view.toggleOptions(cx);
  nodes = render();
  const optionsNode = nodes.find((n) => n.calls.some((c) => c[0] === "id" && c[1] === "doom-options-popover"));
  assert(optionsNode, "Expected options view node");
  assert(!optionsNode.calls.some((c) => c[0] === "absolute"), "Options view must stay in-flow inside doom-stage");
  const validRoles = new Set(["button", "switch", "radio_button", "check_box", "region", "dialog", "status"]);
  for (const node of nodes) {
    for (const [method, value] of node.calls) {
      if (method === "role") assert(validRoles.has(value), `Invalid gpui::Role: ${value}`);
    }
  }
  view.toggleOptions(cx);

  // Resizing stage invalidates cached pointer bounds and triggers immediate bridge sync
  view.stageBounds = { x: 10, y: 10, width: 368, height: 566 };
  const prevSyncCount = state.bridgeSyncs.length;
  view.recordStageSize({ width: 420, height: 610 }, cx);
  await flush();
  assert.equal(view.stageBounds, null);
  assert(state.bridgeSyncs.length > prevSyncCount);

  // Narrow width triggers compact toolbar cleanly
  view.viewWidth = 280;
  nodes = render();
  assert(!nodes.some((n) => n.calls.some((c) => c[0] === "id" && c[1] === "doom-login-ext")));

  // Clean shutdown on view close
  await view.close();
  assert.equal(state.bridgeShutdowns, 1);
});

test("checking() mode creates zero timers and triggers zero bridge side effects", () => {
  const { state, render } = makeHarness({ checkingRun: true });
  assert.equal(state.timers.length, 0);
  assert.equal(state.bridgeSyncs.length, 0);
  const nodes = render();
  assert(nodes.some((n) => n.calls.some((c) => c[0] === "id" && c[1] === "doom-scroll-root")));
});

test("external browser login opens platform loginUrl even while locked and imports cookies.txt/JSON", async () => {
  const netscape = [
    "# Netscape HTTP Cookie File",
    ".tiktok.com\tTRUE\t/\tTRUE\t1893456000\tsessionid\tabc123",
    "#HttpOnly_.instagram.com\tTRUE\t/\tTRUE\t0\tsessionid\txyz789",
  ].join("\n");
  const parsedTxt = core.parseCookiesText(netscape);
  assert.equal(parsedTxt.length, 2);
  assert.equal(parsedTxt[0].domain, ".tiktok.com");
  assert.equal(parsedTxt[0].secure, true);
  assert.equal(parsedTxt[1].httpOnly, true);

  const parsedJson = core.parseCookiesText(JSON.stringify([
    { name: "SID", value: "tok", domain: ".youtube.com", path: "/", secure: true, expirationDate: 1900000000 },
  ]));
  assert.equal(parsedJson.length, 1);
  assert.equal(parsedJson[0].name, "SID");

  const { state, view, cx, flush } = makeHarness();
  // Works even while locked/idle
  view.openLoginExternal(cx);
  assert.equal(state.openedUrls.at(-1), "https://www.tiktok.com/login");

  view.setPlatform("reels", cx);
  view.openLoginExternal(cx);
  assert.equal(state.openedUrls.at(-1), "https://www.instagram.com/accounts/login/");

  view.setPlatform("shorts", cx);
  view.openLoginExternal(cx);
  assert.match(state.openedUrls.at(-1), /accounts\.google\.com/);

  // Cookie file import pushes cookies to native bridge
  state.pickedFiles = ["/tmp/cookies.txt"];
  state.fileMap["/tmp/cookies.txt"] = netscape;
  view.importCookies(cx);
  await flush();
  assert.equal(state.bridgeCookies.length, 1);
  assert.equal(state.bridgeCookies[0].length, 2);
  assert.match(view.notice, /Imported 2 cookies/);

  // Connected in-app Sign-In window opens even while locked, keeping media paused, using platform loginUrl
  view.setPlatform("tiktok", cx);
  view.toggleLoginWindow(cx);
  await flush();
  assert.equal(view.loginMode, true);
  assert.equal(state.bridgeSyncs.at(-1).loginMode, true);
  assert.equal(state.bridgeSyncs.at(-1).locked, true);
  assert.equal(state.bridgeSyncs.at(-1).visible, true);
  assert.equal(state.bridgeSyncs.at(-1).url, "https://www.tiktok.com/login");
  let nodes = makeHarness().render();
  void nodes;
  view.keyDown({ key: "escape", modifiers: {} }, cx);
  await flush();
  assert.equal(view.loginMode, false);
  assert.equal(state.bridgeSyncs.at(-1).url, "https://www.tiktok.com/foryou");

  // Pressing Enter while locked focuses the agent immediately
  view.keyDown({ key: "enter", modifiers: {} }, cx);
  assert.deepEqual(state.commands.at(-1), ["agent.focus", { terminal: "a1" }]);

  // Pressing Space while unlocked toggles video pause, [ / ] cycle playback speed, Backspace navigates back, O opens clip
  state.agentList = [{ address: "a1", space: "s1", tab_name: "feat", focused: true, status: "working", program: { name: "Claude Code" } }];
  view.keyDown({ key: "space", modifiers: {} }, cx);
  await flush();
  assert.equal(state.bridgeCommands.at(-1)[0], "toggle-pause");

  view.keyDown({ key: "]", modifiers: {} }, cx);
  await flush();
  assert.equal(view.prefs.playbackSpeed, 1.25);
  assert.equal(state.bridgeSyncs.at(-1).playbackSpeed, 1.25);

  view.toggleAutoAdvance(cx);
  await flush();
  assert.equal(view.prefs.autoAdvance, true);
  assert.equal(state.bridgeSyncs.at(-1).autoAdvance, true);

  view.keyDown({ key: "backspace", modifiers: {} }, cx);
  await flush();
  assert.equal(state.bridgeCommands.at(-1)[0], "back");

  view.keyDown({ key: "o", modifiers: {} }, cx);
  await flush();
  assert.equal(state.bridgeCommands.at(-1)[0], "open-current");

  view.clearCookies(cx);
  await flush();
  assert.equal(state.bridgeCommands.at(-1)[0], "clear-cookies");

  // Sign-in button disappears from toolbar & lock screen once platform session is detected
  const authHarness = makeHarness();
  authHarness.view.bridge.signedIn = { tiktok: true, reels: false, shorts: false };
  authHarness.view.syncBridge(authHarness.cx, authHarness.view.currentGate(), true);
  await authHarness.flush();
  assert.equal(authHarness.view.signedIn.tiktok, true);
  let authNodes = authHarness.render();
  assert(!authNodes.some((n) => n.calls.some((c) => c[0] === "id" && c[1] === "doom-login-ext")), "Toolbar Sign in must hide once signed in");
  assert(!authNodes.some((n) => n.calls.some((c) => c[0] === "id" && c[1] === "doom-lock-login")), "Lock screen Sign in must hide once signed in");

  // Switching to a platform not yet signed in brings Sign in back for that platform
  authHarness.view.setPlatform("reels", authHarness.cx);
  authNodes = authHarness.render();
  assert(authNodes.some((n) => n.calls.some((c) => c[0] === "id" && c[1] === "doom-login-ext")));
  assert(authNodes.some((n) => n.calls.some((c) => c[0] === "id" && c[1] === "doom-lock-login")));

  // External browser mode keeps embedded WKWebView hidden even while agent works
  view.toggleExternalBrowser(cx);
  state.agentList = [{ address: "a1", space: "s1", tab_name: "feat", focused: true, status: "working", program: { name: "Claude Code" } }];
  state.timers[0].callback(cx);
  await flush();
  assert.equal(state.bridgeSyncs.at(-1).visible, false);
});
