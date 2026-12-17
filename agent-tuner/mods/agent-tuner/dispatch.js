import { canonicalProviderKey } from "./providers.js";

/**
 * Resolves the active agent (focused terminal if it is an agent, else the first live agent).
 */
export function resolvePrimaryAgent(agentsList, focusedInfo) {
  const list = Array.isArray(agentsList) ? agentsList : [];
  if (!list.length) return null;
  if (focusedInfo?.terminal) {
    const exact = list.find((a) => a.address === focusedInfo.terminal);
    if (exact) return exact;
  }
  return list.find((a) => a.focused) ?? list[0];
}

/**
 * Returns the list of target agent addresses to tune:
 * - scope === "focused": just the primary focused agent.
 * - scope === "space": every agent in the same Space running the same provider.
 */
export function resolveTargets({ agentsList, focusedInfo, scope = "focused", providerKey }) {
  const list = Array.isArray(agentsList) ? agentsList : [];
  const primary = resolvePrimaryAgent(list, focusedInfo);
  if (!primary) return [];
  if (scope !== "space") return [primary];

  const targetProvider = providerKey ?? canonicalProviderKey(primary);
  const matches = list.filter(
    (a) => a.space === primary.space && canonicalProviderKey(a) === targetProvider,
  );
  return matches.length ? matches : [primary];
}

/**
 * Dispatches one or more tuning steps (`{ kind: "send", text }` or `{ kind: "key", keys }`)
 * to each target terminal via Herdr's `hc(["send", addr, text])` and `run("terminal.send_key", ...)`.
 */
export async function applyTuningSteps(steps, targets, { hc, run, delayMs = 90 }) {
  const stepList = Array.isArray(steps) ? steps.filter(Boolean) : [];
  const targetList = Array.isArray(targets) ? targets.filter(Boolean) : [];
  if (!stepList.length || !targetList.length) {
    return { applied: 0, targets: 0 };
  }

  let applied = 0;
  for (const agent of targetList) {
    const addr = String(agent.address);
    for (let i = 0; i < stepList.length; i++) {
      const step = stepList[i];
      if (step.kind === "send" && step.text) {
        if (typeof hc === "function") {
          await hc(["send", addr, String(step.text)]);
          applied += 1;
        }
      } else if (step.kind === "key" && step.keys) {
        if (typeof run === "function") {
          run("terminal.send_key", { terminal: addr, keys: String(step.keys) });
          applied += 1;
        }
      }
      if (delayMs > 0 && i + 1 < stepList.length) {
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }
  return { applied, targets: targetList.length };
}
