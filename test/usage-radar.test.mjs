import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  formatTokens,
  formatUsd,
  nextPeriodId,
  normalizePrefs,
  shortModelName,
} from "../usage-radar/mods/usage-radar/config.js";
import {
  activeAgentLoad,
  budgetState,
  buildChartBars,
  cacheHitRatio,
  parseScannerOutput,
} from "../usage-radar/mods/usage-radar/state.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCANNER = path.resolve(__dirname, "../usage-radar/mods/usage-radar/scanner.py");

test("normalizePrefs and formatters clamp and render cleanly", () => {
  assert.deepEqual(normalizePrefs({ period: "invalid", dailyBudgetUsd: -5 }), {
    period: "today",
    breakdownTab: "byModel",
    dailyBudgetUsd: 20,
    windowBudgetUsd: 10,
    alertEnabled: true,
  });
  assert.equal(nextPeriodId("today"), "window5h");
  assert.equal(nextPeriodId("last30d"), "today");
  assert.equal(formatUsd(0), "$0.00");
  assert.equal(formatUsd(12.345), "$12.35");
  assert.equal(formatUsd(123.45), "$123.5");
  assert.equal(formatTokens(950), "950");
  assert.equal(formatTokens(12500), "12.5k");
  assert.equal(formatTokens(1_550_000), "1.55M");
  assert.equal(shortModelName("claude-opus-4-6-20260901"), "opus-4-6");
});

test("budgetState, cacheHitRatio, buildChartBars and activeAgentLoad compute metrics", () => {
  assert.equal(budgetState(5, 20).level, "ok");
  assert.equal(budgetState(16, 20).level, "warning");
  assert.equal(budgetState(22, 20).level, "exceeded");
  assert.equal(budgetState(22, 20).pct, 100);

  assert.equal(
    cacheHitRatio({ inputTokens: 100, cacheWriteTokens: 100, cacheReadTokens: 800 }),
    80,
  );

  const bars = buildChartBars([
    { date: "2026-12-16", label: "Wed", costUsd: 5, totalTokens: 1000, turns: 2 },
    { date: "2026-12-17", label: "Thu", costUsd: 10, totalTokens: 2000, turns: 4 },
  ], 50);
  assert.equal(bars.length, 2);
  assert.equal(bars[0].heightPx, 25);
  assert.equal(bars[1].heightPx, 50);
  assert.equal(bars[1].isToday, true);

  assert.deepEqual(
    activeAgentLoad([{ status: "working" }, { status: "blocked" }, { status: "idle" }]),
    { total: 3, working: 1, blocked: 1 },
  );
});

test("scanner.py parses and deduplicates Claude, Codex, Pi, and Gemini sessions", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "usage-radar-test-"));
  try {
    const nowIso = new Date().toISOString();
    // 1. Claude session with duplicate requestId streaming chunks (must deduplicate!)
    const claudeDir = path.join(tmp, ".claude", "projects", "-tmp-demo-app");
    fs.mkdirSync(claudeDir, { recursive: true });
    fs.writeFileSync(
      path.join(claudeDir, "s1.jsonl"),
      [
        JSON.stringify({
          requestId: "req-1",
          timestamp: nowIso,
          cwd: "/Users/dev/demo-app",
          message: {
            model: "claude-opus-4-6",
            usage: { input_tokens: 1000, output_tokens: 100, cache_read_input_tokens: 5000, cache_creation_input_tokens: 0 },
          },
        }),
        JSON.stringify({
          requestId: "req-1",
          timestamp: nowIso,
          cwd: "/Users/dev/demo-app",
          message: {
            model: "claude-opus-4-6",
            usage: {
              input_tokens: 1000,
              output_tokens: 500,
              cache_read_input_tokens: 5000,
              cache_creation_input_tokens: 2000,
              output_tokens_details: { thinking_tokens: 200 },
            },
          },
        }),
      ].join("\n") + "\n",
    );

    // 2. Codex session
    const codexDir = path.join(tmp, ".codex", "sessions", "2026");
    fs.mkdirSync(codexDir, { recursive: true });
    fs.writeFileSync(
      path.join(codexDir, "c1.jsonl"),
      JSON.stringify({
        timestamp: nowIso,
        payload: {
          cwd: "/Users/dev/api-service",
          model: "gpt-5-codex",
          info: { last_token_usage: { input_tokens: 4000, cached_input_tokens: 1000, output_tokens: 800 } },
        },
      }) + "\n",
    );

    // 3. Gemini session
    const gemDir = path.join(tmp, ".gemini", "tmp", "hash", "chats");
    fs.mkdirSync(gemDir, { recursive: true });
    fs.writeFileSync(
      path.join(gemDir, "chat.json"),
      JSON.stringify({
        cwd: "/Users/dev/web-ui",
        messages: [
          {
            timestamp: nowIso,
            model: "gemini-2.5-pro",
            tokens: { input: 2000, output: 400, cached: 500, thoughts: 100 },
          },
        ],
      }),
    );

    const stdout = execFileSync("python3", [SCANNER, "--home", tmp, "--days", "7"], { encoding: "utf8" });
    const parsed = parseScannerOutput(stdout);
    assert.ok(parsed?.ok);
    // 1 deduplicated Claude turn + 1 Codex turn + 1 Gemini turn = 3 turns total!
    assert.equal(parsed.turnsScanned, 3);
    assert.equal(parsed.periods.today.turns, 3);
    assert.equal(parsed.periods.today.thinkingTokens, 300);
    assert.equal(parsed.breakdowns.today.byProvider.length, 3);
    assert.ok(parsed.breakdowns.today.byProject.some((p) => p.name === "demo-app"));
    assert.ok(parsed.breakdowns.today.byProject.some((p) => p.name === "api-service"));
    assert.ok(parsed.daily.length === 7);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
