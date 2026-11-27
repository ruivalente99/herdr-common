import assert from "node:assert/strict";
import test from "node:test";
import { createUi, hasText, makeReader, stripImports, stripModule } from "./harness.mjs";

const flush = () => new Promise((resolve) => setImmediate(resolve));

export function registerNotificationTests(packRoot, pack) {
  const { read } = makeReader(packRoot);
  const m = pack.mods;
  const notificationSource = read(`mods/${m.alerts}/main.js`);
  const configSource = stripModule(read(`mods/${m.alerts}/config.js`));
  const source = `${configSource}\n${stripImports(notificationSource).replace("export default class Toast", "return class Toast")}`;

  function fixture({ platform = "macos", active = false, checking = false, missingWindow = false,
    payload = {}, cast = {}, execute = async () => ({ code: 0, stderr: "" }) } = {}) {
    const state = { executions: [], warnings: [], errors: [], runs: [], closed: [] };
    const ui = createUi();
    state.nodes = ui.nodes;
    const Toast = new Function("host", `const { View, div, image, v_flex, h_flex, props, closeOverlay, run, theme, shared, exec, window, appHome, checking, console } = host;\n${source}`)({
      ...ui,
      props: () => ({ overlay: "toast-test", ...payload }),
      closeOverlay: (id) => state.closed.push(id),
      run: (...args) => state.runs.push(args),
      theme: () => ({ accent: "#123456" }),
      shared: () => cast,
      exec: (command, args) => { state.executions.push({ command, args }); return execute(command, args); },
      window: () => (missingWindow ? null : { platform, active }),
      appHome: () => "/tmp/herdr-test-home",
      checking: () => checking,
      console: { warn: (msg) => state.warnings.push(msg), error: (msg) => state.errors.push(msg) },
    });
    return { state, view: new Toast() };
  }

  test("inactive macOS banners target Herdr only on click and preserve literal title/body arguments", async () => {
    const title = 'Build "A" finished';
    const body = 'Quotes " and newlines\nstay data; do not run scripts.';
    const { state, view } = fixture({ payload: { title, body } });
    view.init();
    await flush();
    assert.deepEqual(state.executions, [{
      command: "terminal-notifier",
      args: ["-title", title, "-message", body, "-activate", "dev.herdr.app"],
    }]);
    assert.deepEqual(state.runs, []);
    assert.deepEqual(state.closed, []);
    assert.deepEqual(state.errors, []);
    assert.deepEqual(state.warnings, []);
  });

  test("missing macOS helper never falls back to AppleScript or opens another application", async () => {
    const { state, view } = fixture({
      payload: { title: "Build finished", body: "Ready for review", action: { name: "agent.focus", args: { terminal: "a1" } } },
      execute: async () => { throw new Error("terminal-notifier: ENOENT"); },
    });
    view.init();
    await flush();
    assert.deepEqual(state.executions.map((c) => c.command), ["terminal-notifier"]);
    assert.equal(state.warnings.length, 1);
    assert.match(state.warnings[0], /brew install terminal-notifier/);
    assert.equal(state.closed.length, 0);
    assert.equal(state.runs.length, 0);
    view.render({});
    assert(hasText(state.nodes, "Build finished"));
    assert(hasText(state.nodes, "Ready for review"));
    const toast = state.nodes.find((node) => node.calls.some((call) => call[0] === "id" && call[1] === "toast"));
    toast.calls.find((call) => call[0] === "on_click")[1]();
    assert.deepEqual(state.runs, [["agent.focus", { terminal: "a1" }]]);
    assert.deepEqual(state.closed, ["toast-test"]);
  });

  test("a failing macOS helper reports its error without running a fallback", async () => {
    const { state, view } = fixture({ execute: async () => ({ code: 1, stderr: "Notifications are not permitted" }) });
    view.init();
    await flush();
    assert.deepEqual(state.executions.map((c) => c.command), ["terminal-notifier"]);
    assert.equal(state.errors.length, 1);
    assert.match(state.errors[0], /Notifications are not permitted/);
    assert.deepEqual(state.runs, []);
    assert.deepEqual(state.closed, []);
  });

  test("active Herdr windows, checks and missing windows never send system banners", async () => {
    for (const options of [{ active: true }, { checking: true }, { missingWindow: true }]) {
      const { state, view } = fixture(options);
      view.init();
      await flush();
      assert.deepEqual(state.executions, []);
    }
  });

  test("character-aware background alerts keep their attribution and use the Herdr click target", async () => {
    const sampleHeroes = pack.cast.allIds.slice(0, Math.min(6, pack.cast.allIds.length));
    for (const heroId of sampleHeroes) {
      const hero = pack.cast.heroes[heroId];
      const expected = hero.alerts.done.replaceAll("{name}", hero.name);
      const run = fixture({
        cast: { a1: heroId },
        payload: { title: "pi finished", body: "Done", action: { name: "agent.focus", args: { terminal: "a1" } } },
      });
      run.view.init();
      await flush();
      assert.deepEqual(run.state.executions[0], {
        command: "terminal-notifier",
        args: ["-title", expected, "-message", "pi · Done", "-activate", "dev.herdr.app"],
      });
      run.view.render({});
      assert(run.state.nodes.some((node) => node.asset === `${pack.cast.spriteDir}/${heroId}.svg`));
    }
  });

  test("macOS optional banner images remain separate command arguments", async () => {
    const { state, view } = fixture({ payload: { title: "Update", banner: "icons/notification.png" } });
    view.init();
    await flush();
    assert.deepEqual(state.executions[0].args.slice(-2), ["-contentImage", "/tmp/herdr-test-home/icons/notification.png"]);
    assert.equal(state.executions[0].args[3], " ", "Keep an empty body acceptable to terminal-notifier");
  });

  test("Linux still uses notify-send; Windows keeps the in-app notification", async () => {
    const linux = fixture({ platform: "linux", payload: { title: "Done", body: "Ready", banner: "icons/notification.png" } });
    linux.view.init();
    await flush();
    assert.deepEqual(linux.state.executions, [{
      command: "notify-send",
      args: ["-a", "Herdr", "-i", "/tmp/herdr-test-home/icons/notification.png", "Done", "Ready"],
    }]);
    const windows = fixture({ platform: "windows", payload: { title: "Done" } });
    windows.view.init();
    windows.view.render({});
    await flush();
    assert.deepEqual(windows.state.executions, []);
    assert(hasText(windows.state.nodes, "Done"));
  });

  test("notifications use a safe implementation without AppleScript fallbacks", () => {
    assert(!notificationSource.includes("SYSTEM_NOTIFICATION"));
    assert(!/exec\(["'](?:osascript|open)["']/.test(notificationSource));
  });
}
