import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { byId, callsOf, createUi, hasText, makeReader, stripImports, stripModule } from "./harness.mjs";

export function registerBattleTests(packRoot, pack) {
  const { read, exists } = makeReader(packRoot);
  const m = pack.mods;

  const arenaConfigSource = stripModule(read(`mods/${m.arena}/config.js`));
  const modelSource = `${arenaConfigSource}\n${stripModule(read(`mods/${m.arena}/choreography.js`))}`;
  const model = new Function(`${modelSource}; return { HEROES, MELEE_WEAPONS, ARCANE_WEAPONS, PRESETS, normalizeRoster, frontsFor, dialogueLines, exchange, frontStyle };`)();
  const arenaSource = `${modelSource}\n${stripModule(read(`mods/${m.arena}/scene.js`))}\n${stripImports(read(`mods/${m.arena}/main.js`))}`
    .replace("export default class Arena", "return class Arena");

  const agentsConfigSource = stripModule(read(`mods/${m.agents}/config.js`));
  const miniSource = `${agentsConfigSource}\n${stripModule(read(`mods/${m.agents}/battle.js`))}`;

  const actors = (nodes) => nodes.filter((node) => node.calls.some((call) => call[0] === "id" && /^arena-fighter-\d-\d$/.test(call[1])));
  const theme = () => {
    const palette = JSON.parse(read(`themes/${pack.themes.dark}.json`));
    return { ...palette, ...palette.colors };
  };
  const assertAssets = (nodes) => {
    for (const { asset } of nodes) if (asset) assert(exists(asset), `Missing asset: ${asset}`);
  };

  const [locA, locB] = [pack.locations.order[1] ?? pack.locations.order[0], pack.locations.order[4] ?? pack.locations.order[0]];

  function arenaFixture(properties = {}, check = false) {
    const host = createUi();
    const state = { visible: true, notifications: 0, closed: null, timers: [] };
    const cx = { notify() { state.notifications++; }, timer: { every(ms, callback) { state.timers.push({ ms, callback }); } } };
    const Arena = new Function("host", `const { View, div, image, h_flex, v_flex, theme, spaces, shared, settings, closeOverlay, props, checking, window } = host;\n${arenaSource}`)({
      ...host, theme, settings: () => ({ dark: true }),
      spaces: () => [{ id: "active", active: true, name: "Active space" }],
      shared: () => ({ active: locA, other: locB }),
      props: () => ({ overlay: "test-overlay", ...properties }), checking: () => check,
      window: () => ({ visible: state.visible }), closeOverlay: (id) => { state.closed = id; },
    });
    const view = new Arena();
    view.init(properties, cx);
    const render = () => { host.nodes.length = 0; view.render(); return host.nodes; };
    const click = (id) => {
      const node = byId(host.nodes, id);
      assert(node, `Missing control ${id}`);
      const handler = node.calls.find((call) => call[0] === "on_click")?.[1];
      assert(handler, `Missing click handler ${id}`);
      handler({}, cx);
      return render();
    };
    const tick = () => state.timers.forEach((timer) => timer.callback(cx));
    return { ...host, state, view, render, click, tick };
  }

  function miniFixture(width = 268) {
    const host = createUi();
    const api = new Function("host", `const { div, image, h_flex, shared, settings, layout } = host;\n${miniSource}\nreturn { battleScene, battleSquad, battleDialogue };`)({
      ...host, shared: () => ({ one: locB }), settings: () => ({ dark: false }),
      layout: () => ({ id: "sidebar", size: { px: width } }),
    });
    return { ...host, ...api };
  }

  const allHeroes = pack.cast.allIds;
  const repeatable = pack.cast.repeatable;
  const supportHero = allHeroes.find((id) => pack.cast.heroes[id].weapon === null);
  const meleeHeroes = allHeroes.filter((id) => pack.cast.heroes[id].weaponKind === "melee");
  const arcaneHero = allHeroes.find((id) => pack.cast.heroes[id].weaponKind === "arcane");
  const rangedHeroes = allHeroes.filter((id) => pack.cast.heroes[id].weaponKind === "ranged");
  const dualHero = allHeroes.find((id) => pack.cast.heroes[id].style === "dual");
  const firstArenaConv = pack.arena.conversations[0];
  const secondArenaConv = pack.arena.conversations[1] ?? firstArenaConv;
  const firstMiniConv = pack.agents.battle.conversations[0];

  test("Arena command ships the current Arena and all required sprite assets", () => {
    for (const file of ["main.js", "scene.js", "choreography.js", "config.js", "mod.json"]) {
      assert(exists(`mods/${m.arena}/${file}`), `Missing Arena file: ${file}`);
    }
    for (const folder of [pack.cast.spriteDir, `${pack.cast.spriteDir}/weapons`]) {
      assert(readdirSync(resolve(packRoot, folder)).filter((n) => n.endsWith(".svg")).length > 0, `Empty sprite folder: ${folder}`);
    }
    const metadata = JSON.parse(read(`mods/${m.arena}/mod.json`));
    const command = metadata.palette.find((entry) => entry.title === pack.arena.paletteTitle);
    assert(command);
    assert.equal(command.command, "mod.open");
    assert.deepEqual(command.args, { name: m.arena });
    assert.equal(metadata.overlay.height, 560);
  });

  test(`custom rosters reject unknown data, cap at eight and only allow repeated ${repeatable}`, () => {
    const hero0 = pack.cast.defaultHero;
    assert.deepEqual(model.normalizeRoster(null), []);
    assert.deepEqual(model.normalizeRoster({ heroes: [hero0] }), []);
    assert.deepEqual(model.normalizeRoster([hero0, "missing", "__proto__", {}, null, hero0, repeatable, repeatable]),
      [hero0, repeatable, repeatable]);
    assert.equal(model.normalizeRoster(Object.keys(model.HEROES)).length, 8);
    assert.deepEqual(model.frontsFor(allHeroes.slice(0, 3)), [allHeroes.slice(0, 2), [allHeroes[2]]]);
    assert.equal(model.frontStyle([hero0]), pack.arena.frontStyles.standby);
    if (supportHero) assert.equal(model.frontStyle([supportHero, hero0]), pack.arena.frontStyles.support);
    if (meleeHeroes.length >= 2) assert.equal(model.frontStyle([meleeHeroes[0], meleeHeroes[1]]), pack.arena.frontStyles.melee);
    if (arcaneHero && meleeHeroes[0]) assert.equal(model.frontStyle([arcaneHero, meleeHeroes[0]]), pack.arena.frontStyles.arcane);
    if (rangedHeroes.length >= 2) assert.equal(model.frontStyle([rangedHeroes[0], rangedHeroes[1]]), pack.arena.frontStyles.ranged);
  });

  test("every preset has valid fronts, attributed dialogue and real local assets", () => {
    const fixture = arenaFixture();
    for (const id of Object.keys(model.PRESETS)) {
      fixture.render();
      fixture.click(`arena-mode-${id}`);
      const roster = fixture.view.roster();
      assert(roster.length >= 2 && roster.length <= 8);
      assert.equal(actors(fixture.nodes).length, roster.length);
      assert.equal(callsOf(fixture.nodes, "id").filter((call) => /^arena-front-\d$/.test(call[1])).length, Math.ceil(roster.length / 2));
      assertAssets(fixture.nodes);
      const lines = model.dialogueLines(roster);
      assert(lines.length >= 2);
      for (const { speaker, pair, text } of lines) {
        assert(roster.includes(speaker));
        assert(pair.every((hero) => roster.includes(hero)));
        assert(text.length > 0);
      }
    }
  });

  test("dialogue alternates speakers, wraps and excludes characters not in the squad", () => {
    const roster = [...firstArenaConv.pair];
    const first = model.exchange(roster, 0);
    const second = model.exchange(roster, 1);
    assert.equal(first.speaker, firstArenaConv.lines[0][0]);
    assert.equal(first.text, firstArenaConv.lines[0][1]);
    assert.equal(second.speaker, firstArenaConv.lines[1][0]);
    assert.deepEqual(model.exchange(roster, model.dialogueLines(roster).length), first);
    assert.equal(model.exchange([], 1), null);
    assert(model.dialogueLines(secondArenaConv.pair).every((line) => secondArenaConv.pair.includes(line.speaker)));
  });

  test("pause and hidden windows stop dialogue; reduced motion removes loops but keeps comms", () => {
    const fixture = arenaFixture();
    fixture.render();
    assert(callsOf(fixture.nodes, "loop").length > 0);
    assert.equal(fixture.state.timers.length, 1);
    assert.equal(fixture.state.timers[0].ms, 2100);
    fixture.tick();
    assert.equal(fixture.view.turn, 0);
    fixture.tick();
    assert.equal(fixture.view.turn, 1);
    fixture.click("arena-pause");
    const turn = fixture.view.turn;
    assert.equal(callsOf(fixture.nodes, "loop").length, 0);
    fixture.tick(); fixture.tick();
    assert.equal(fixture.view.turn, turn);
    fixture.click("arena-next");
    assert.equal(fixture.view.turn, turn + 1);
    fixture.click("arena-pause");
    fixture.state.visible = false;
    fixture.tick(); fixture.tick();
    assert.equal(fixture.view.turn, turn + 1);
    fixture.state.visible = true;
    fixture.click("arena-motion");
    assert.equal(callsOf(fixture.nodes, "loop").length, 0);
    fixture.tick(); fixture.tick();
    assert.equal(fixture.view.turn, turn + 2);
  });

  test("speed changes native periods and dialogue cadence; replay and close work", () => {
    const fixture = arenaFixture();
    fixture.render();
    const normal = callsOf(fixture.nodes, "loop")[0][2].period;
    fixture.click("arena-speed-2");
    assert.equal(callsOf(fixture.nodes, "loop")[0][2].period, normal / 2);
    fixture.tick();
    assert.equal(fixture.view.turn, 1);
    fixture.click("arena-speed-0.5");
    assert.equal(callsOf(fixture.nodes, "loop")[0][2].period, normal * 2);
    fixture.tick(); fixture.tick(); fixture.tick();
    assert.equal(fixture.view.turn, 1);
    fixture.tick();
    assert.equal(fixture.view.turn, 2);
    fixture.click("arena-restart");
    assert.equal(fixture.view.turn, 0);
    assert.equal(fixture.view.focus, null);
    fixture.click("arena-close");
    assert.equal(fixture.state.closed, "test-overlay");
  });

  test("custom selection handles full, empty and odd rosters without phantom opponents", () => {
    const fixture = arenaFixture();
    fixture.render();
    fixture.click("arena-mode-custom");
    assert.equal(fixture.view.custom.length, 8);
    const benchHero = allHeroes.find((h) => !fixture.view.custom.includes(h));
    fixture.click(`arena-pick-${benchHero}`);
    assert.equal(fixture.view.custom.length, 8);
    fixture.click(`arena-pick-${fixture.view.custom[0]}`);
    fixture.click(`arena-pick-${benchHero}`);
    assert.equal(fixture.view.custom.at(-1), benchHero);
    assert.equal(fixture.view.custom.length, 8);
    for (const hero of [...fixture.view.custom]) fixture.click(`arena-pick-${hero}`);
    assert.equal(actors(fixture.nodes).length, 0);
    assert(hasText(fixture.nodes, pack.arena.emptyMessage));
    fixture.click(`arena-pick-${allHeroes[0]}`);
    assert.equal(actors(fixture.nodes).length, 0);
    fixture.click(`arena-pick-${allHeroes[1]}`);
    fixture.click(`arena-pick-${allHeroes[2]}`);
    assert.equal(actors(fixture.nodes).length, 3);
    assert(hasText(fixture.nodes, `02 / ${pack.arena.frontStyles.standby}`));
    assert(!byId(fixture.nodes, "arena-fighter-1-0-burst"));
    assertAssets(fixture.nodes);
  });

  test(`all ${allHeroes.length} heroes render; support characters are unarmed and dual-wield weapons render`, () => {
    for (let index = 0; index < allHeroes.length; index += 2) {
      const roster = allHeroes.slice(index, index + 2);
      if (roster.length === 1) roster.push(allHeroes[0]);
      const fixture = arenaFixture({ fighters: roster });
      fixture.render();
      assert.equal(actors(fixture.nodes).length, 2);
      assertAssets(fixture.nodes);
    }
    if (supportHero) assert.equal(model.HEROES[supportHero].weapon, null);
    if (dualHero) {
      const partner = allHeroes.find((h) => h !== dualHero && model.HEROES[h].weapon !== model.HEROES[dualHero].weapon);
      const dual = arenaFixture({ fighters: [dualHero, partner] });
      dual.render();
      const weapon = model.HEROES[dualHero].weapon;
      const expectedMin = model.HEROES[dualHero].weaponKind === "arcane" ? 3 : 2;
      assert(dual.nodes.filter((n) => n.asset?.endsWith(`${weapon}-right.svg`)).length >= expectedMin);
      assertAssets(dual.nodes);
    }
    const picker = arenaFixture();
    picker.render();
    picker.click("arena-mode-custom");
    for (const hero of allHeroes) assert(byId(picker.nodes, `arena-pick-${hero}`), `Missing custom picker chip: ${hero}`);
    assertAssets(picker.nodes);
  });

  test("expanded battles keep the source location and front clicks focus only their conversation", () => {
    const squad = [...secondArenaConv.pair, ...firstArenaConv.pair.filter((h) => !secondArenaConv.pair.includes(h))].slice(0, 4);
    const fixture = arenaFixture({ space: "other", fighters: squad });
    fixture.render();
    assert.equal(fixture.view.scenario, "custom");
    assert(fixture.nodes.some((n) => n.asset === `${pack.locations.backgroundDir}/${pack.themes.dark}/${locB}.png`));
    fixture.click("arena-fighter-0-0");
    assert.equal(fixture.view.focus, 0);
    assert(hasText(fixture.nodes, secondArenaConv.lines[0][1]));
    fixture.click("arena-next");
    assert(hasText(fixture.nodes, secondArenaConv.lines[1][1]));
    fixture.click("arena-fighter-0-1");
    assert.equal(fixture.view.focus, null);
    const checked = arenaFixture({}, true);
    assert.equal(checked.state.timers.length, 0);
  });

  test("mini-battle messages occupy a separate flow row below sprites", () => {
    for (const width of [180, 268, 360]) {
      for (const count of [2, 4, 8]) {
        const host = createUi();
        const battle = new Function("host", `const { div, image, h_flex, shared, settings, layout } = host;\n${miniSource}\nreturn battleScene;`)({
          ...host, shared: () => ({}), settings: () => ({ dark: true }),
          layout: () => ({ id: "sidebar", size: { px: width } }),
        });
        const heroes = allHeroes.slice(0, count);
        const members = heroes.map((_, index) => ({ address: `a${index}`, status: "working" }));
        const cast = Object.fromEntries(members.map((agent, index) => [agent.address, heroes[index]]));
        const stage = battle("one", members, cast, theme(), { turn: 1 });
        const field = byId(host.nodes, "fight-field-one");
        const comms = byId(host.nodes, "fight-comms-one");
        assert(field && comms);
        assert(stage.calls.some((call) => call[0] === "flex_col"));
        const children = stage.calls.filter((call) => call[0] === "child").map((call) => call[1]);
        const fieldIndex = children.findIndex((child) => child?.calls === field.calls);
        const commsIndex = children.findIndex((child) => child?.calls === comms.calls);
        assert(fieldIndex >= 0 && commsIndex > fieldIndex);
        assert(!comms.calls.some((call) => ["absolute", "top", "bottom"].includes(call[0])));
        assert(comms.calls.some((call) => call[0] === "flex_none"));
        assert(comms.calls.some((call) => call[0] === "overflow_hidden"));
        const height = (node) => node.calls.find((call) => call[0] === "h")?.[1] ?? 0;
        assert(height(stage) >= height(field) + height(comms) + 2);
      }
    }
  });

  test("speech tails follow the speaking character without entering the sprite field", () => {
    const mini = miniFixture();
    const members = [{ address: "a" }, { address: "b" }];
    const [firstSpeaker, secondSpeaker] = [firstMiniConv.lines[0][0], firstMiniConv.lines[1][0]];
    const cast = { a: firstSpeaker, b: secondSpeaker };
    const position = (node) => node.calls.find((call) => call[0] === "left")?.[1];
    mini.battleScene("one", members, cast, theme(), { turn: 0 });
    const first = position(byId(mini.nodes, "fight-tail-one"));
    assert(byId(mini.nodes, "fight-bubble-one"));
    assert(hasText(mini.nodes, pack.cast.heroes[firstSpeaker].battleName));
    mini.nodes.length = 0;
    mini.battleScene("one", members, cast, theme(), { turn: 1 });
    const second = position(byId(mini.nodes, "fight-tail-one"));
    assert.equal(second - first, 56);
    assert(hasText(mini.nodes, pack.cast.heroes[secondSpeaker].battleName));
    const tail = byId(mini.nodes, "fight-tail-one");
    const bubble = byId(mini.nodes, "fight-bubble-one");
    assert.equal(tail.calls.find((call) => call[0] === "top")[1], 0);
    assert.equal(bubble.calls.find((call) => call[0] === "top")[1], 6);
    assert.equal(tail.calls.filter((call) => call[0] === "child").length, 7);
  });

  test("Arena current and previous dialogue have separate bubbles, portraits and mirrored tails", () => {
    const fixture = arenaFixture({ fighters: [...firstArenaConv.pair] });
    fixture.render();
    assert(byId(fixture.nodes, "arena-speech-current"));
    assert(!byId(fixture.nodes, "arena-speech-previous"));
    fixture.click("arena-next");
    const current = byId(fixture.nodes, "arena-speech-current");
    const previous = byId(fixture.nodes, "arena-speech-previous");
    const prevSpeaker = pack.cast.heroes[firstArenaConv.lines[0][0]].shortName;
    const currSpeaker = pack.cast.heroes[firstArenaConv.lines[1][0]].shortName;
    assert(current.calls.some((call) => call[0] === "accessibility_label" && call[1].startsWith(`${currSpeaker} says:`)));
    assert(previous.calls.some((call) => call[0] === "accessibility_label" && call[1].startsWith(`Previously, ${prevSpeaker} said:`)));
    assert(byId(fixture.nodes, "arena-tail-current").calls.some((call) => call[0] === "left" && call[1] === -7));
    assert(byId(fixture.nodes, "arena-tail-previous").calls.some((call) => call[0] === "right" && call[1] === -7));
    assertAssets(fixture.nodes);
  });

  test("mini bubbles do not attribute lines to fighters hidden on the bench", () => {
    const host = createUi();
    const battle = new Function("host", `const { div, image, h_flex, shared, settings, layout } = host;\n${miniSource}\nreturn battleScene;`)({
      ...host, shared: () => ({}), settings: () => ({ dark: true }), layout: () => ({ id: "sidebar", size: { px: 268 } }),
    });
    const benchedPair = firstMiniConv.pair;
    const visible = allHeroes.filter((h) => !benchedPair.includes(h)).slice(0, 4);
    const heroes = [...visible, ...benchedPair];
    const members = heroes.map((_, index) => ({ address: `a${index}` }));
    const cast = Object.fromEntries(members.map((agent, index) => [agent.address, heroes[index]]));
    battle("one", members, cast, theme());
    assert(!hasText(host.nodes, firstMiniConv.lines[0][1]));
  });

  test("mini battles paginate every agent, keep duplicates and normalize page after departures", () => {
    const mini = miniFixture();
    const members = Array.from({ length: 11 }, (_, i) => ({ address: `a${i}`, status: "working" }));
    const cast = Object.fromEntries(members.map((agent, i) => [agent.address, i < 2 ? allHeroes[i] : repeatable]));
    const shown = new Set();
    for (let page = 0; page < 3; page++) {
      const squad = mini.battleSquad(members, cast, page);
      assert.equal(squad.pages, 3);
      squad.fighters.forEach((agent) => shown.add(agent.address));
    }
    assert.equal(shown.size, members.length);
    assert.equal(mini.battleSquad(members.slice(0, 3), cast, 2).page, 0);
    assert.equal(mini.battleSquad(members, cast, -1).page, 2);
    assert.equal(mini.battleSquad([{ address: "unknown" }], cast).fighters.length, 0);
    const options = { onPause() {}, onPage() {}, onOpen() {} };
    mini.battleScene("one", members, cast, theme(), options);
    assert(byId(mini.nodes, "fight-squad-one"));
    assert(byId(mini.nodes, "fight-open-one"));
    assertAssets(mini.nodes);
  });

  test("mini battles respect idle, blocked, done and paused states without arming support", () => {
    const mini = miniFixture(360);
    const members = [
      { address: "a", status: "blocked" }, { address: "b", status: "done" },
      { address: "c", status: "idle" }, { address: "d", status: "working" },
    ];
    const cast = { a: allHeroes[0], b: allHeroes[1], c: allHeroes[2], d: supportHero ?? allHeroes[3] };
    assert.equal(mini.battleDialogue(members, cast, 0).text, pack.agents.battle.blockedLine);
    mini.battleScene("one", members, cast, theme(), { paused: true });
    assert.equal(callsOf(mini.nodes, "loop").length, 0);
    assert(!mini.nodes.some((node) => node.asset?.includes("/weapons/")));
    assert(hasText(mini.nodes, "!"));
    assert(hasText(mini.nodes, "✦"));
    mini.nodes.length = 0;
    const team = [{ address: "r", status: "working" }, { address: "g", status: "working" }];
    const roles = { r: firstMiniConv.pair[0], g: firstMiniConv.pair[1] };
    assert.equal(mini.battleDialogue(team, roles, 0).speaker, firstMiniConv.lines[0][0]);
    assert.equal(mini.battleDialogue(team, roles, 1).speaker, firstMiniConv.lines[1][0]);
    mini.battleScene("one", team, roles, theme());
    assert(callsOf(mini.nodes, "loop").length > 0);
    assertAssets(mini.nodes);
  });

  test("agent view keeps per-space controls independent, expands the current squad and skips hidden battles", () => {
    const host = createUi();
    const state = { width: 268, visible: true, timers: [], opened: [], commands: [] };
    const heroes = allHeroes.slice(0, 8);
    const list = heroes.map((_, index) => ({
      address: `a${index}`, status: "working", space: index < 6 ? "one" : "two", space_name: index < 6 ? "One" : "Two",
      tab: `tab${index}`, title: `Task ${index}`, seq: index, pane: `pane${index}`,
    }));
    let live = list;
    const sharedState = {
      [pack.cast.sharedKey]: Object.fromEntries(list.map((agent, index) => [agent.address, heroes[index]])),
      [pack.locations.sharedKey]: { one: locA, two: locB },
      "agents.sort": "grouped",
    };
    const cx = { notify() {}, timer: { every(ms, callback) { state.timers.push({ ms, callback }); } } };
    const storage = new Map();
    const casting = stripModule(read(`mods/${m.agents}/casting.js`));
    const agentsSource = stripImports(read(`mods/${m.agents}/main.js`)).replace("export default class Agents", "return class Agents");
    const Agents = new Function("host", `const { View, div, image, svg, h_flex, v_flex, agents, settings, terminals, panes, focused, spaces, run, theme, shared, setShared, setAgentOrder, openOverlay, closeOverlay, props, window, layout, hc, checking, localStorage } = host;\n${miniSource}\n${casting}\n${agentsSource}`)({
      ...host, svg: host.image, agents: () => live, settings: () => ({ dark: true }),
      terminals: () => live.map((agent) => ({ ...agent, state: "live" })), panes: () => [], focused: () => ({}),
      spaces: () => ["one", "two"].map((id) => ({
        id,
        tabs: live.filter((agent) => agent.space === id).map((agent) => ({ id: agent.tab, name: agent.title, named: true })),
      })),
      run: (...args) => state.commands.push(args), theme, shared: (key) => sharedState[key],
      setShared: (key, value) => { sharedState[key] = value; }, setAgentOrder() {},
      openOverlay: (value) => state.opened.push(value), closeOverlay() {}, props: () => ({}),
      window: () => ({ visible: state.visible }), layout: () => ({ id: "sidebar", size: { px: state.width } }),
      hc() { throw new Error("Unexpected real agent operation"); }, checking: () => false,
      localStorage: { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: (key) => storage.delete(key) },
    });
    const view = new Agents();
    view.readStats = () => {};
    view.init({}, cx);
    const render = () => { host.nodes.length = 0; view.render(cx); };
    const click = (id) => {
      const node = byId(host.nodes, id);
      assert(node, id);
      node.calls.find((call) => call[0] === "on_click")[1]({}, cx);
      render();
    };
    render();
    const tick = state.timers.find((timer) => timer.ms === 4800).callback;
    tick(cx);
    assert.equal(view.battleStates.get("one").turn, 1);
    assert.equal(view.battleStates.get("two").turn, 1);
    click("fight-pause-one");
    tick(cx);
    assert.equal(view.battleStates.get("one").turn, 1);
    assert.equal(view.battleStates.get("two").turn, 2);
    click("fight-squad-one");
    click("fight-open-one");
    assert.equal(state.opened[0].mod, m.arena);
    assert.deepEqual(state.opened[0].props, { space: "one", fighters: [heroes[4], heroes[5]] });
    assert.equal(state.commands.length, 0);
    state.visible = false;
    tick(cx);
    assert.equal(view.battleStates.get("two").turn, 2);
    state.visible = true;
    click("sp-two");
    tick(cx);
    assert.equal(view.battleStates.get("two").turn, 2);
    state.width = 76;
    render();
    assert.equal(view.activeBattles.size, 0);
    live = list.filter((agent) => agent.space === "two");
    render();
    assert(!view.battleStates.has("one"));
  });
}
