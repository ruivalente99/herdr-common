import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { checkPackSync } from "../src/sync.mjs";
import { makeReader } from "./harness.mjs";

const slug = (value) => value.toLowerCase().replace(/[^a-z0-9\s-]/g, "").trim().replace(/\s+/g, "-");

export function registerDocsTests(packRoot, pack) {
  const { read, exists } = makeReader(packRoot);
  const readme = read("README.md");

  function checkLink(target) {
    if (/^https?:\/\//.test(target)) return;
    const [path, anchor] = target.split("#");
    assert(!path || exists(path), `Missing README asset or link: ${target}`);
    if (anchor) {
      const document = path ? read(path) : readme;
      const headings = [...document.matchAll(/^#{1,6} (.+)$/gm)].map((match) => slug(match[1]));
      assert(headings.includes(anchor), `Missing README anchor: ${target}`);
    }
  }

  test("all synced mods, layout and installer are in sync with herdr-common (zero drift)", async () => {
    const result = await checkPackSync(packRoot);
    assert.deepEqual(result.missing, [], `Missing synced files: ${result.missing.join(", ")}`);
    assert.deepEqual(result.drifted, [], `Drifted synced files: ${result.drifted.join(", ")}`);
    assert.deepEqual(result.stale, [], `Stale legacy files: ${result.stale.join(", ")}`);
    assert.equal(result.ok, true);
  });

  test("README navigation, images and local links resolve", () => {
    for (const match of readme.matchAll(/(?:src|href)="([^"]+)"/g)) checkLink(match[1]);
    for (const match of readme.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) checkLink(match[1]);
    assert(!readme.includes(`src="layouts/${pack.layoutName}.png"`), "Do not reuse the blurry layout thumbnail as the README hero");
  });

  test("overview is a self-contained, wide SVG with explicit illustration provenance", () => {
    const art = read("docs/images/overview.svg");
    assert.match(art, /viewBox="0 0 1440 760"/);
    assert.match(art, /Not a screenshot\./);
    assert(art.includes(pack.docs.overviewLightLabel), `Missing overview light label: ${pack.docs.overviewLightLabel}`);
    assert(art.includes(pack.docs.overviewDarkLabel), `Missing overview dark label: ${pack.docs.overviewDarkLabel}`);
    assert(!/<script|<foreignObject/.test(art));
    const ids = [...art.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
    assert.equal(new Set(ids).size, ids.length, "Duplicate SVG IDs");
    for (const [, href] of art.matchAll(/\bhref="([^"]+)"/g)) {
      assert(href.startsWith("#") || href.startsWith("data:image/png;base64,"), `External SVG asset: ${href}`);
      if (href.startsWith("#")) assert(ids.includes(href.slice(1)), `Missing SVG symbol: ${href}`);
    }
  });

  test("root recipe and preview exist without a duplicate share package", () => {
    const recipe = read("RECIPE.md");
    assert(recipe.includes(pack.docs.recipeHeading), `Expected RECIPE.md heading: ${pack.docs.recipeHeading}`);
    assert(recipe.includes(`![${pack.docs.recipePreviewAlt}](preview.png)`));
    assert(exists("preview.png"));
    assert(!exists("share"), "Keep only the root layout package so Herdr gallery does not list duplicates");
  });

  test("installer works under /bin/sh and /bin/bash, backs up only matching files and validates all 8 mods", () => {
    for (const shell of ["/bin/sh", "/bin/bash"]) {
      const temp = mkdtempSync(join(tmpdir(), `herdr-${pack.prefix}-install-`));
      try {
        const bin = join(temp, "bin");
        const app = join(temp, "app");
        mkdirSync(bin);
        mkdirSync(join(app, "layouts"), { recursive: true });
        mkdirSync(join(app, "mods", pack.mods.agents), { recursive: true });
        writeFileSync(join(app, "layouts", `${pack.layoutName}.json`), "previous layout");
        writeFileSync(join(app, "layouts", "unrelated.json"), "keep me");
        writeFileSync(join(app, "mods", pack.mods.agents, "old-file"), "previous mod");
        writeFileSync(join(bin, "herdr-app"), `#!/bin/sh
case "$1" in
  check) test -f "$2/main.js" && test -f "$2/mod.json" || exit 1 ;;
  do) test "$2" = layout.switch && test "$3" = --name && test "$4" = ${pack.layoutName} && test -f "$HERDR_APP_HOME/layouts/${pack.layoutName}.json" || exit 1 ;;
  *) exit 1 ;;
esac
printf '%s %s\\n' "$1" "$2"
`, { mode: 0o755 });
        const result = spawnSync(shell, [resolve(packRoot, "install.sh")], {
          cwd: packRoot, encoding: "utf8",
          env: { HOME: temp, HERDR_APP_HOME: app, PATH: `${bin}:/usr/bin:/bin` },
        });
        assert.equal(result.status, 0, `${shell}: ${result.stderr}`);
        assert.equal(result.stdout.split("\n").filter((line) => line.startsWith("check ")).length, 8);
        assert(result.stdout.trim().endsWith(`${pack.docs.installSuccessLabel} layout installed and selected.`));
        for (const modName of Object.values(pack.mods)) {
          assert(existsSync(join(app, "mods", modName, "main.js")), modName);
          assert(!existsSync(join(app, modName)), `Mod copied outside mods/: ${modName}`);
        }
        assert(existsSync(join(app, `themes/${pack.themes.light}.json`)));
        assert(existsSync(join(app, `themes/${pack.themes.dark}.json`)));
        assert(existsSync(join(app, `${pack.locations.backgroundDir}/${pack.themes.dark}/${pack.locations.defaultBackground}.png`)));
        assert.equal(readFileSync(join(app, "layouts/unrelated.json"), "utf8"), "keep me");
        const backupRoot = join(app, "backups");
        const backup = readdirSync(backupRoot).find((name) => name.startsWith(`${pack.prefix}-`));
        assert(backup, "Expected a backup directory for replaced project files");
        assert.equal(readFileSync(join(backupRoot, backup, `layouts/${pack.layoutName}.json`), "utf8"), "previous layout");
        assert.equal(readFileSync(join(backupRoot, backup, `mods/${pack.mods.agents}/old-file`), "utf8"), "previous mod");
      } finally {
        rmSync(temp, { recursive: true, force: true });
      }
    }
  });
}
