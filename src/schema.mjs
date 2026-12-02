// Validates and normalizes a pack.config.mjs definition into derived configs for all 7 mods, layout, and installer.

function requireString(obj, key, ctx) {
  if (typeof obj?.[key] !== "string" || !obj[key].length) {
    throw new Error(`Invalid pack config: missing non-empty string ${ctx}.${key}`);
  }
  return obj[key];
}

function requireObject(obj, key, ctx) {
  if (!obj?.[key] || typeof obj[key] !== "object" || Array.isArray(obj[key])) {
    throw new Error(`Invalid pack config: missing object ${ctx}.${key}`);
  }
  return obj[key];
}

function requireArray(obj, key, ctx) {
  if (!Array.isArray(obj?.[key]) || !obj[key].length) {
    throw new Error(`Invalid pack config: missing non-empty array ${ctx}.${key}`);
  }
  return obj[key];
}

export function normalizePackConfig(raw) {
  if (!raw || typeof raw !== "object") throw new Error("Pack config must export a default object.");

  const id = requireString(raw, "id", "pack");
  const name = requireString(raw, "name", "pack");
  const repoName = raw.repoName ?? `herdr-${id}`;
  const prefix = requireString(raw, "prefix", "pack");
  const layoutName = raw.layoutName ?? prefix;
  const apiVersion = raw.apiVersion ?? "0.1.16";
  const themes = requireObject(raw, "themes", "pack");
  requireString(themes, "light", "pack.themes");
  requireString(themes, "dark", "pack.themes");

  const themePalette = requireObject(raw, "themePalette", "pack");
  requireObject(themePalette, "light", "pack.themePalette");
  requireObject(themePalette, "dark", "pack.themePalette");

  const locations = requireObject(raw, "locations", "pack");
  const locKind = requireString(locations, "kind", "pack.locations");
  const locItems = requireObject(locations, "items", "pack.locations");
  const locOrder = Object.keys(locItems);
  if (!locOrder.length) throw new Error("pack.locations.items must contain at least one location.");
  const defaultBackground = requireString(locations, "defaultBackground", "pack.locations");
  if (!Object.hasOwn(locItems, defaultBackground)) {
    throw new Error(`pack.locations.defaultBackground (${defaultBackground}) is not in pack.locations.items.`);
  }

  const cast = requireObject(raw, "cast", "pack");
  const heroesRaw = requireObject(cast, "heroes", "pack.cast");
  const heroIds = Object.keys(heroesRaw);
  if (heroIds.length < 2) throw new Error("pack.cast.heroes must contain at least 2 heroes.");
  const darkLord = requireString(cast, "darkLord", "pack.cast");
  const repeatable = requireString(cast, "repeatable", "pack.cast");
  const defaultHero = requireString(cast, "defaultHero", "pack.cast");
  for (const [label, heroId] of [["darkLord", darkLord], ["repeatable", repeatable], ["defaultHero", defaultHero]]) {
    if (!Object.hasOwn(heroesRaw, heroId)) {
      throw new Error(`pack.cast.${label} (${heroId}) is not in pack.cast.heroes.`);
    }
  }

  const castOrder = cast.standardOrder ?? heroIds.filter((h) => h !== darkLord);
  const spriteSubdir = cast.spriteSubdir ?? prefix;
  const spriteDir = `mods/${prefix}-agents/sprites/${spriteSubdir}`;

  const heroes = {};
  for (const [heroId, h] of Object.entries(heroesRaw)) {
    const fullName = requireString(h, "name", `pack.cast.heroes.${heroId}`);
    heroes[heroId] = {
      name: fullName,
      shortName: h.shortName ?? fullName,
      battleName: h.battleName ?? fullName,
      weapon: h.weapon ?? null,
      weaponKind: h.weaponKind ?? (h.weapon ? "ranged" : null),
      style: h.style ?? (h.weapon ? "duelist" : "support"),
      line: requireString(h, "line", `pack.cast.heroes.${heroId}`),
      alerts: requireObject(h, "alerts", `pack.cast.heroes.${heroId}`),
      beamColorRole: h.beamColorRole ?? "accent",
      slowPeriod: Boolean(h.slowPeriod),
      slowImpact: h.slowImpact ?? Boolean(h.slowPeriod),
      miniDy: h.miniDy ?? null,
      arenaDy: h.arenaDy ?? null,
      meleeDx: h.meleeDx ?? null,
    };
  }

  const arcade = requireObject(raw, "arcade", "pack");
  const arcadeId = requireString(arcade, "id", "pack.arcade");
  const legacyArcadeModName = arcade.modName ?? `${prefix}-${arcadeId}`;
  const arcadeTitle = requireString(arcade, "title", "pack.arcade");
  const arcadeDecks = requireArray(arcade, "decks", "pack.arcade");
  if (arcadeDecks.length !== 8) {
    throw new Error(`pack.arcade.decks must have 8 decks (got ${arcadeDecks.length}).`);
  }

  const arena = requireObject(raw, "arena", "pack");
  const presets = requireObject(arena, "presets", "pack.arena");
  const defaultPreset = requireString(arena, "defaultPreset", "pack.arena");
  if (!Object.hasOwn(presets, defaultPreset)) {
    throw new Error(`pack.arena.defaultPreset (${defaultPreset}) is not in pack.arena.presets.`);
  }
  for (const [pid, preset] of Object.entries(presets)) {
    for (const h of requireArray(preset, "heroes", `pack.arena.presets.${pid}`)) {
      if (!Object.hasOwn(heroes, h)) {
        throw new Error(`pack.arena.presets.${pid} references unknown hero: ${h}`);
      }
    }
  }

  const mods = {
    agents: `${prefix}-agents`,
    alerts: `${prefix}-alerts`,
    status: `${prefix}-status`,
    systems: `${prefix}-systems`,
    arena: `${prefix}-arena`,
    arcade: "bomb-run",
    doomScroll: "doom-scroll",
    tabs: `${prefix}-tabs`,
  };

  const backgroundDir = `backgrounds/${locKind}`;
  const emblemDir = `mods/${mods.systems}/${locKind}`;
  const castKey = cast.sharedKey ?? `${mods.agents}.cast`;
  const locationsSharedKey = locations.sharedKey ?? `${prefix}.${locKind}`;

  return {
    id,
    name,
    repoName,
    prefix,
    layoutName,
    apiVersion,
    mods,
    themes,
    themePalette,
    locations: {
      kind: locKind,
      sharedKey: locationsSharedKey,
      sidebarTitle: locations.sidebarTitle ?? "Fleet",
      defaultBackground,
      defaultArenaName: locations.defaultArenaName ?? "Holodeck",
      defaultBayLabel: locations.defaultBayLabel ?? "TRAINING BAY",
      defaultArcadeName: locations.defaultArcadeName ?? "Training ship",
      backgroundDir,
      emblemDir,
      order: locOrder,
      names: Object.fromEntries(locOrder.map((k) => [k, locItems[k].name ?? locItems[k]])),
    },
    cast: {
      sharedKey: castKey,
      legacyKey: cast.legacyKey ?? null,
      spriteSubdir,
      spriteDir,
      darkLord,
      repeatable,
      defaultHero,
      standardOrder: castOrder,
      allIds: heroIds,
      undirectedWeapons: cast.undirectedWeapons ?? [],
      heroes,
    },
    status: {
      quest: requireArray(raw.status, "quest", "pack.status"),
      emptyLabel: requireString(raw.status, "emptyLabel", "pack.status"),
    },
    agents: {
      sidebarTitle: raw.agents?.sidebarTitle ?? "Agents",
      emptyMessage: raw.agents?.emptyMessage ?? "No agent status yet. Agents show up here when they report their status. Older versions and agents inside tmux may not.",
      mood: requireObject(raw.agents, "mood", "pack.agents"),
      roadStages: requireArray(raw.agents, "roadStages", "pack.agents"),
      battle: requireObject(raw.agents, "battle", "pack.agents"),
    },
    alerts: {
      quest: requireObject(raw.alerts, "quest", "pack.alerts"),
    },
    arena: {
      modTitle: arena.modTitle ?? `${name} · Arena`,
      title: arena.title ?? `${name} · Battle Simulator`,
      subtitle: arena.subtitle ?? "Cosmetic training · no real agent actions",
      paletteTitle: arena.paletteTitle ?? `${name}: Battle Simulator`,
      paletteWords: requireString(arena, "paletteWords", "pack.arena"),
      defaultPreset,
      unitSingular: arena.unitSingular ?? "fighter",
      unitPlural: arena.unitPlural ?? "fighters",
      emptyMessage: arena.emptyMessage ?? "Choose at least two fighters to start a training simulation.",
      frontTooltipNoun: arena.frontTooltipNoun ?? "front",
      frontAriaNoun: arena.frontAriaNoun ?? "training front",
      meleeDx: arena.meleeDx ?? 16,
      meleeLift: arena.meleeLift ?? -6,
      forceDy: arena.forceDy ?? -3,
      arcaneOpacity: arena.arcaneOpacity ?? 0.85,
      frontStyles: requireObject(arena, "frontStyles", "pack.arena"),
      presets,
      conversations: requireArray(arena, "conversations", "pack.arena"),
    },
    arcade: {
      id: arcadeId,
      modName: "bomb-run",
      legacyModName: legacyArcadeModName,
      skinId: legacyArcadeModName,
      title: arcadeTitle,
      modTitle: arcade.modTitle ?? `${name} · ${arcadeTitle}`,
      domPrefix: arcade.domPrefix ?? arcadeId,
      sharedToggleKey: arcade.sharedToggleKey ?? `${prefix}.${arcadeId}`,
      toggleCommand: arcade.toggleCommand ?? `toggle-${arcadeId}`,
      togglePaletteTitle: arcade.togglePaletteTitle ?? `${name}: Toggle ${arcadeTitle}`,
      togglePaletteWords: arcade.togglePaletteWords ?? `${arcadeTitle.toLowerCase()} game disable enable hide show top bar button`,
      paletteTitle: arcade.paletteTitle ?? `${name}: ${arcadeTitle}`,
      paletteWords: requireString(arcade, "paletteWords", "pack.arcade"),
      tabIcon: requireString(arcade, "tabIcon", "pack.arcade"),
      progressKey: arcade.progressKey ?? "pilot-progress",
      artDir: `mods/${mods.tabs}/arcade`,
      overrideFile: `mods/${mods.tabs}/bomb-run-override.json`,
      overrideJs: `mods/${mods.tabs}/bomb-run-override.js`,
      artBuilder: arcade.artBuilder ?? `tools/build-${arcadeId}-art.py`,
      hostiles: requireArray(arcade, "hostiles", "pack.arcade"),
      ranks: requireArray(arcade, "ranks", "pack.arcade"),
      buffs: requireObject(arcade, "buffs", "pack.arcade"),
      decks: arcadeDecks,
      art: requireObject(arcade, "art", "pack.arcade"),
      labels: requireObject(arcade, "labels", "pack.arcade"),
    },
    doomScroll: {
      id: raw.doomScroll?.id ?? "doom-scroll",
      modName: "doom-scroll",
      title: raw.doomScroll?.title ?? "Doom Scroll",
      sharedToggleKey: raw.doomScroll?.sharedToggleKey ?? `${prefix}.doom-scroll`,
      toggleCommand: raw.doomScroll?.toggleCommand ?? "toggle-doom-scroll",
      togglePaletteTitle: raw.doomScroll?.togglePaletteTitle ?? `${name}: Toggle Doom Scroll`,
      togglePaletteWords: raw.doomScroll?.togglePaletteWords ?? "doom scroll tiktok reels shorts disable enable hide show top bar button",
      tabIcon: raw.doomScroll?.tabIcon ?? "mods/doom-scroll/icon.svg",
    },
    tabs: {
      modTitle: raw.tabs?.modTitle ?? `${name} · Tabs`,
    },
    docs: {
      recipeHeading: raw.docs?.recipeHeading ?? `# ${name}`,
      recipePreviewAlt: raw.docs?.recipePreviewAlt ?? `${name} for Herdr`,
      overviewLightLabel: raw.docs?.overviewLightLabel ?? themes.light.toUpperCase().replace(/-/g, " "),
      overviewDarkLabel: raw.docs?.overviewDarkLabel ?? themes.dark.toUpperCase().replace(/-/g, " "),
      installSuccessLabel: raw.docs?.installSuccessLabel ?? name,
      installSelectMenuName: raw.docs?.installSelectMenuName ?? name,
    },
    testSamples: raw.testSamples ?? {},
  };
}
