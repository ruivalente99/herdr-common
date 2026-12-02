import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { checkColors, contrast, createUi, findLayoutNode, makeReader, nativeTheme, stripImports, stripModule } from "./harness.mjs";

export function registerThemeTests(packRoot, pack) {
  const { read, json, exists } = makeReader(packRoot);
  const sides = [pack.themes.light, pack.themes.dark];
  const palettes = sides.map((side) => json(`themes/${side}.json`));
  const m = pack.mods;

  const locationsSource = `${stripModule(read(`mods/${m.systems}/config.js`))}\n${stripModule(read(`mods/${m.systems}/locations.js`))}`;
  const { LOCATIONS, locationBackground } = new Function(`${locationsSource}; return { LOCATIONS, locationBackground };`)();

  const castingSource = `${stripModule(read(`mods/${m.agents}/config.js`))}\n${stripModule(read(`mods/${m.agents}/casting.js`))}`;
  const { pickHero, repairCast } = new Function(`${castingSource}; return { pickHero, repairCast };`)();

  test(`one ${pack.name} layout, exactly two theme palettes with identical roles`, () => {
    assert.deepEqual(readdirSync(resolve(packRoot, "themes")).filter((p) => p.endsWith(".json")).sort(), sides.map((s) => `${s}.json`).sort());
    assert.deepEqual(readdirSync(resolve(packRoot, "layouts")).filter((p) => p.endsWith(".json")), [`${pack.layoutName}.json`]);
    const layout = json(`layouts/${pack.layoutName}.json`);
    const panel = findLayoutNode(layout, "panel-body");
    assert.deepEqual(panel.children.map((c) => c.id), ["files", "changes", pack.arcade.id, pack.doomScroll.id]);
    assert.deepEqual(panel.children.map((c) => c.title), ["Files", "Changes", pack.arcade.title, pack.doomScroll.title]);
    assert.equal(panel.active, "files");
    assert.equal(panel.header, undefined, "Panels open from the top bar like Herdr's Files/Changes");
    assert.equal(findLayoutNode(layout, "tabs").content.mod, m.tabs);
    assert.match(read(`mods/${m.tabs}/main.js`), /panelButton\(childId, TABS_CONFIG\.panelLabel/);
    assert.match(read(`mods/${m.tabs}/main.js`), /enabled\.includes\(childId\)/, "Arcade button must respect the toggle");
    assert.match(read(`mods/${m.tabs}/main.js`), /panelButton\(doomChildId, TABS_CONFIG\.doomPanelLabel/);
    assert(json(`mods/${m.tabs}/mod.json`).palette.some((entry) => entry.command === `${m.tabs}.${pack.arcade.toggleCommand}`));
    assert(json(`mods/${m.tabs}/mod.json`).palette.some((entry) => entry.command === `${m.tabs}.${pack.doomScroll.toggleCommand}`));
    assert.deepEqual(layout.theme, { light: pack.themes.light, dark: pack.themes.dark });
    assert(layout.terminal_opacity >= 0.85 && layout.terminal_opacity < 1);
    assert(exists(layout.preview));
    assert(!/undefined|NaN|fill="null"/.test(read(`layouts/${pack.layoutName}.svg`)));
    assert.deepEqual(Object.keys(palettes[0].colors).sort(), Object.keys(palettes[1].colors).sort());
    for (const palette of palettes) {
      assert.equal(palette.ansi.length, 16);
      for (const value of [palette.background, palette.foreground, palette.selection, palette.cursor,
        ...palette.ansi, ...Object.values(palette.colors)]) assert.match(value, /^#[0-9a-f]{6}$/);
      assert(contrast(palette.colors.solid, palette.colors.solid_foreground) >= 4.5);
    }
  });

  test("interface text and semantic states meet 4.5:1 on all main surfaces", () => {
    for (const palette of palettes) {
      for (const role of ["foreground", "muted", "dim", "accent", "working", "blocked", "done"]) {
        for (const surface of ["chrome", "surface", "popover", "raised", "selected"]) {
          const foreground = palette[role] ?? palette.colors[role];
          const ratio = contrast(foreground, palette.colors[surface]);
          assert(ratio >= 4.5, `${role}/${surface}: ${ratio.toFixed(2)}:1`);
        }
      }
    }
  });

  test(`all ${pack.locations.kind} backgrounds have both appearances; unknown locations have no path`, () => {
    assert.equal(LOCATIONS.length, pack.locations.order.length);
    for (const dark of [true, false]) {
      for (const loc of LOCATIONS) {
        const path = locationBackground(loc, dark).image;
        assert(exists(path), path);
        const png = readFileSync(resolve(packRoot, path));
        assert.equal(png.subarray(1, 4).toString(), "PNG");
        assert.equal(png.readUInt32BE(16), 640);
        assert.equal(png.readUInt32BE(20), 360);
      }
    }
    assert.equal(locationBackground("missing"), null);
  });

  test(`character roster has all generated sprites and only ${pack.cast.repeatable} repeats`, () => {
    const heroes = pack.cast.allIds;
    for (const hero of heroes) {
      assert(exists(`${pack.cast.spriteDir}/${hero}.svg`), hero);
    }
    const nonRepeat = pack.cast.standardOrder.filter((h) => h !== pack.cast.repeatable);
    const pool = [nonRepeat[0], nonRepeat[1], pack.cast.repeatable];
    const roster = [];
    for (let i = 0; i < pool.length + 4; i++) roster.push(pickHero(pool, roster, () => 0.5));
    const repeats = roster.filter((hero, index) => roster.indexOf(hero) !== index);
    assert(repeats.length > 0);
    assert(repeats.every((hero) => hero === pack.cast.repeatable));

    const saved = { first: nonRepeat[0], duplicate: nonRepeat[0], rA: pack.cast.repeatable, rB: pack.cast.repeatable, removed: pack.cast.darkLord };
    assert(repairCast(pool, saved));
    assert.deepEqual(saved, { first: nonRepeat[0], rA: pack.cast.repeatable, rB: pack.cast.repeatable });
  });

  test("character artwork preserves the transparent pixel grid and display size", () => {
    const directory = pack.cast.spriteDir;
    const characters = readdirSync(resolve(packRoot, directory)).filter((name) => name.endsWith(".svg"));
    assert.equal(characters.length, pack.cast.allIds.length);
    for (const name of characters) {
      const source = read(`${directory}/${name}`);
      assert.match(source, /viewBox="0 0 32 32" width="36" height="36" shape-rendering="crispEdges"/);
      assert.match(source, /<title>[^<]+ — pixel art<\/title>/);
      const pixels = [...source.matchAll(/<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)" fill="(#[0-9a-f]{6})"\/>/g)];
      assert(pixels.length > 0, name);
      assert.equal(pixels.length, (source.match(/<rect\b/g) ?? []).length, name);
      assert(pixels.some((pixel) => pixel[5] === "#11151f"), `${name}: missing shared outline`);
      let coverage = 0;
      for (const [, sx, sy, sw, sh] of pixels) {
        const [x, y, width, height] = [sx, sy, sw, sh].map(Number);
        assert(width > 0 && x + width <= 32 && y < 32, `${name}: outside pixel grid`);
        assert.equal(height, 1, `${name}: expected horizontal pixel runs`);
        coverage += width;
      }
      assert(coverage < 32 * 32, `${name}: transparent background required`);
    }
  });

  test("arena follows both palettes, renders four fronts and preserves pause/close controls", () => {
    const configSource = stripModule(read(`mods/${m.arena}/config.js`));
    const modelSource = stripModule(read(`mods/${m.arena}/choreography.js`));
    const sceneSource = stripModule(read(`mods/${m.arena}/scene.js`));
    const source = `${configSource}\n${modelSource}\n${sceneSource}\n${stripImports(read(`mods/${m.arena}/main.js`))}`
      .replace("export default class Arena", "return class Arena");
    const sampleLoc = pack.locations.order[1] ?? pack.locations.order[0];
    for (const [index, palette] of palettes.entries()) {
      const host = createUi();
      let closed = null;
      const Arena = new Function("host", `const { View, div, image, h_flex, v_flex, theme, spaces, shared, settings, closeOverlay, props, checking, window } = host;\n${source}`)({
        ...host, theme: () => nativeTheme(palette), settings: () => ({ dark: index === 1 }),
        spaces: () => [{ id: "one", name: "Test", active: true }],
        shared: () => ({ one: sampleLoc }), props: () => ({ overlay: "arena-test" }),
        closeOverlay: (id) => { closed = id; }, checking: () => true, window: () => ({ visible: true }),
      });
      const arena = new Arena();
      arena.init();
      arena.render();
      const expected = `${pack.locations.backgroundDir}/${sides[index]}/${sampleLoc}.png`;
      assert(host.nodes.some((n) => n.asset === expected));
      const expectedCount = pack.arena.presets[pack.arena.defaultPreset].heroes.length;
      assert.equal(host.nodes.filter((n) => n.calls.some((c) => c[0] === "id" && /^arena-fighter-\d-\d$/.test(c[1]))).length, expectedCount);
      checkColors(host.nodes, palette);
      const click = (id) => host.nodes.find((n) => n.calls.some((c) => c[0] === "id" && c[1] === id))
        .calls.find((c) => c[0] === "on_click")[1]({}, { notify() {} });
      click("arena-close");
      assert.equal(closed, "arena-test");
      click("arena-pause");
      host.nodes.length = 0;
      arena.render();
      assert(!host.nodes.some((n) => n.calls.some((c) => c[0] === "loop")));
      checkColors(host.nodes, palette);
    }
  });

  test(`mini battles use their own ${pack.locations.kind} backdrop and palette, not the active space's backdrop`, () => {
    const source = `${stripModule(read(`mods/${m.agents}/config.js`))}\n${stripModule(read(`mods/${m.agents}/battle.js`))}`;
    const [firstLoc, secondLoc] = [pack.locations.order[0], pack.locations.order[2] ?? pack.locations.order[1]];
    const firstConv = pack.agents.battle.conversations[0];
    for (const [index, palette] of palettes.entries()) {
      const host = createUi();
      const battle = new Function("host", `const { div, image, h_flex, shared, settings, layout } = host;\n${source}\nreturn battleScene;`)({
        ...host, shared: () => ({ active: firstLoc, other: secondLoc }),
        settings: () => ({ dark: index === 1 }), layout: () => ({ id: "sidebar", size: { px: 360 } }),
      });
      battle("other", [{ address: "a" }, { address: "b" }], { a: firstConv.pair[0], b: firstConv.pair[1] }, nativeTheme(palette));
      assert(host.nodes.some((n) => n.asset === `${pack.locations.backgroundDir}/${sides[index]}/${secondLoc}.png`));
      assert(host.nodes.some((n) => n.calls.some((c) => c[0] === "child" && c[1] === firstConv.lines[0][1])));
      checkColors(host.nodes, palette);

      for (const conv of pack.agents.battle.conversations.slice(1, 5)) {
        host.nodes.length = 0;
        battle("other", [{ address: "a" }, { address: "b" }], { a: conv.pair[0], b: conv.pair[1] }, nativeTheme(palette));
        assert(host.nodes.some((n) => n.calls.some((c) => c[0] === "child" && c[1] === conv.lines[0][1])));
      }
    }
  });

  function systemsFixture() {
    const [locOne, locTwo] = pack.locations.order;
    const state = {
      name: pack.layoutName, dark: true, checking: false,
      spaces: [{ id: "one", active: true }, { id: "two", active: false }],
      locations: { one: locOne, two: locTwo },
      layout: { id: "root", background: { image: "old.png" }, children: [{ id: "sidebar", size: { px: 360 } }] },
      settingsFile: JSON.stringify({ zoom: 1.2, sounds: { enabled: false } }), commands: [], tasks: [],
    };
    const source = stripImports(read(`mods/${m.systems}/main.js`))
      .replace(/^export function /gm, "function ").replace("export default class Spaces", "return class Spaces");
    const Spaces = new Function("host", `const { View, shared, setShared, spaces, layout, checking, settings, run, appHome, readTextFile, writeTextFile } = host;\n${locationsSource}\n${source}`)({
      View: class {}, spaces: () => state.spaces, layout: () => state.layout,
      checking: () => state.checking, settings: () => ({ dark: state.dark }),
      shared: (key) => (key === "layout" ? state.name : state.locations),
      setShared: (_key, value) => { state.locations = value; },
      appHome: () => "/herdr-test", readTextFile: async () => state.settingsFile,
      writeTextFile: async (path, text, expected) => {
        assert.equal(path, "/herdr-test/settings.json");
        assert.equal(expected, state.settingsFile, "settings update must use a fresh expected snapshot");
        state.settingsFile = text;
      },
      run: (command, args) => {
        state.commands.push([command, args]);
        if (command === "layout.set") state.layout = args.layout;
      },
    });
    return {
      state, view: new Spaces(), cx: { spawn(fn) { state.tasks.push(fn); } },
      async flush() { while (state.tasks.length) await state.tasks.shift()({ sleep: async () => {} }); },
    };
  }

  test("side commands change appearance and palette without dropping unrelated settings", async () => {
    const { state, view } = systemsFixture();
    for (const side of ["light", "dark"]) {
      await view.setSide(side);
      assert.deepEqual(JSON.parse(state.settingsFile), { zoom: 1.2, sounds: { enabled: false }, appearance: side });
      assert.deepEqual(state.commands.at(-1), ["app.theme", { name: side === "light" ? pack.themes.light : pack.themes.dark }]);
    }
    state.commands.length = 0;
    await view.setSide("missing");
    state.checking = true;
    await view.setSide("light");
    assert.equal(state.commands.length, 0);
  });

  test(`background updates are deferred, fresh, idempotent and limited to ${pack.name}`, async () => {
    const { state, view, cx, flush } = systemsFixture();
    const locTwo = pack.locations.order[1];
    view.syncBackground(state.spaces, cx);
    view.syncBackground(state.spaces, cx);
    assert.equal(state.tasks.length, 1);
    state.spaces[0].active = false;
    state.spaces[1].active = true;
    state.dark = false;
    state.layout.children[0].size.px = 400;
    await flush();
    assert.equal(state.layout.background.image, `${pack.locations.backgroundDir}/${pack.themes.light}/${locTwo}.png`);
    assert.equal(state.layout.children[0].size.px, 400);
    view.syncBackground(state.spaces, cx);
    await flush();
    assert.equal(state.commands.length, 1, "must not loop on its own layout update");
    state.layout.background.image = "custom.png";
    view.syncBackground(state.spaces, cx);
    state.name = "main";
    await flush();
    assert.equal(state.layout.background.image, "custom.png", "must not touch unrelated layouts");
  });
}
