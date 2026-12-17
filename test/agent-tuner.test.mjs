import test from "node:test";
import assert from "node:assert/strict";

import {
  canonicalProviderKey,
  getProviderProfile,
  nextEffortStep,
  normalizePrefs,
  parseLiveModelAndEffort,
} from "../agent-tuner/mods/agent-tuner/providers.js";
import {
  applyTuningSteps,
  resolvePrimaryAgent,
  resolveTargets,
} from "../agent-tuner/mods/agent-tuner/dispatch.js";

test("canonicalProviderKey identifies every supported agent CLI", () => {
  assert.equal(canonicalProviderKey({ program: { key: "claude", name: "Claude Code" } }), "claude");
  assert.equal(canonicalProviderKey({ app: "openai-codex" }), "codex");
  assert.equal(canonicalProviderKey({ program: { key: "agy" } }), "antigravity");
  assert.equal(canonicalProviderKey({ program: { key: "pi" } }), "pi");
  assert.equal(canonicalProviderKey({ program: { key: "gemini-cli" } }), "gemini");
  assert.equal(canonicalProviderKey({ program: { key: "opencode" } }), "opencode");
});

test("parseLiveModelAndEffort extracts model and effort from terminal screen", () => {
  const claude = parseLiveModelAndEffort("Claude Opus 4.6 with high effort\nctx 42%");
  assert.equal(claude.model, "Opus 4.6");
  assert.equal(claude.effort, "high");

  const codex = parseLiveModelAndEffort("model: gpt-5.3-codex · reasoning: medium");
  assert.equal(codex.model, "gpt-5.3-codex");
  assert.equal(codex.effort, "medium");
});

test("nextEffortStep steps up and down cleanly within bounds", () => {
  const claude = getProviderProfile("claude");
  assert.equal(nextEffortStep(claude, "low", 1).id, "medium");
  assert.equal(nextEffortStep(claude, "high", 1).id, "max");
  assert.equal(nextEffortStep(claude, "max", 1).id, "max");
  assert.equal(nextEffortStep(claude, "low", -1).id, "low");
  assert.deepEqual(normalizePrefs({ scope: "space", overrideProvider: "codex" }), {
    scope: "space",
    overrideProvider: "codex",
  });
});

test("resolveTargets and applyTuningSteps support focused and space-wide tuning", async () => {
  const list = [
    { address: "t1", space: "s1", focused: true, program: { key: "claude" } },
    { address: "t2", space: "s1", focused: false, program: { key: "claude" } },
    { address: "t3", space: "s1", focused: false, program: { key: "codex" } },
    { address: "t4", space: "s2", focused: false, program: { key: "claude" } },
  ];

  assert.equal(resolvePrimaryAgent(list, { terminal: "t2" }).address, "t2");

  const focusedOnly = resolveTargets({ agentsList: list, focusedInfo: { terminal: "t1" }, scope: "focused" });
  assert.deepEqual(focusedOnly.map((a) => a.address), ["t1"]);

  const spaceAll = resolveTargets({ agentsList: list, focusedInfo: { terminal: "t1" }, scope: "space" });
  assert.deepEqual(spaceAll.map((a) => a.address), ["t1", "t2"]);

  const sent = [];
  const keys = [];
  const res = await applyTuningSteps(
    [
      { kind: "send", text: "/model opus" },
      { kind: "send", text: "/effort high" },
      { kind: "key", keys: "shift-tab" },
    ],
    spaceAll,
    {
      hc: async (args) => sent.push(args),
      run: (name, args) => keys.push({ name, args }),
      delayMs: 0,
    },
  );
  assert.deepEqual(res, { applied: 6, targets: 2 });
  assert.deepEqual(sent[0], ["send", "t1", "/model opus"]);
  assert.deepEqual(sent[3], ["send", "t2", "/effort high"]);
  assert.deepEqual(keys[0], { name: "terminal.send_key", args: { terminal: "t1", keys: "shift-tab" } });
});
