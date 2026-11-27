import { loadPackConfig } from "../src/sync.mjs";
import { registerThemeTests } from "./themes.suite.mjs";
import { registerBattleTests } from "./battles.suite.mjs";
import { registerArcadeTests } from "./arcade.suite.mjs";
import { registerNotificationTests } from "./notifications.suite.mjs";
import { registerDocsTests } from "./docs.suite.mjs";

export async function runPackTests(packRoot) {
  const pack = await loadPackConfig(packRoot);
  registerThemeTests(packRoot, pack);
  registerBattleTests(packRoot, pack);
  registerArcadeTests(packRoot, pack);
  registerNotificationTests(packRoot, pack);
  registerDocsTests(packRoot, pack);
}
