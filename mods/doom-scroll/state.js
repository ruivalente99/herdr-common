import { DEFAULT_PREFS, normalizeDailyLimit, normalizePlatform, normalizeScope, normalizeSpeed } from "./config.js";

export function normalizePrefs(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ...DEFAULT_PREFS };
  return {
    platform: normalizePlatform(raw.platform),
    scope: normalizeScope(raw.scope),
    lockOnBlocked: raw.lockOnBlocked !== false,
    muted: Boolean(raw.muted),
    floating: Boolean(raw.floating),
    useExternalBrowser: Boolean(raw.useExternalBrowser),
    playbackSpeed: normalizeSpeed(raw.playbackSpeed),
    autoAdvance: Boolean(raw.autoAdvance),
    dailyLimitMin: normalizeDailyLimit(raw.dailyLimitMin),
  };
}

export function todayKey(now = Date.now()) {
  const d = new Date(now);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function emptyStats(day = todayKey()) {
  return {
    day,
    watchMs: 0,
    unlocks: 0,
    saves: 0,
    scrolls: 0,
    longestWaitMs: 0,
  };
}

export function normalizeStats(raw, now = Date.now()) {
  const day = todayKey(now);
  if (!raw || typeof raw !== "object" || raw.day !== day) return emptyStats(day);
  return {
    day,
    watchMs: Math.max(0, Number(raw.watchMs) || 0),
    unlocks: Math.max(0, Math.floor(Number(raw.unlocks) || 0)),
    saves: Math.max(0, Math.floor(Number(raw.saves) || 0)),
    scrolls: Math.max(0, Math.floor(Number(raw.scrolls) || 0)),
    longestWaitMs: Math.max(0, Number(raw.longestWaitMs) || 0),
  };
}

export function findNode(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}

export function panelVisible(tree, ownProps) {
  if (ownProps?.overlay || !ownProps?.panel) return true;
  const panel = findNode(tree, ownProps.panel);
  const stack = findNode(tree, ownProps.stack);
  return Boolean(panel && !panel.hidden && stack?.active === ownProps.child);
}

/**
 * Pure gating evaluation: Doom Scroll ONLY unlocks when the watched agent scope
 * has at least one `working` agent, no blocking interrupt overrides it, and the
 * Herdr panel/window is actually visible.
 */
export function evaluateGate(agentList, activeSpaceId, prefs, selectedAddress, visibility, stats = null) {
  const list = Array.isArray(agentList) ? agentList : [];
  const scope = normalizeScope(prefs?.scope);
  const lockOnBlocked = prefs?.lockOnBlocked !== false;
  const dailyLimitMs = normalizeDailyLimit(prefs?.dailyLimitMin) * 60_000;
  const watchMs = Math.max(0, Number(stats?.watchMs) || 0);

  const candidates = scope === "space"
    ? list.filter((a) => a.space === activeSpaceId)
    : scope === "selected"
      ? list.filter((a) => a.address === selectedAddress)
      : list;

  const blockedCheckList = scope === "any" ? list : candidates;
  const blockedAgents = blockedCheckList.filter((a) => a.status === "blocked");
  const workingAgents = candidates.filter((a) => a.status === "working");
  const doneAgents = candidates.filter((a) => a.status === "done");
  const attentionAgents = [...blockedAgents, ...doneAgents];

  const visible = Boolean(visibility?.panelVisible !== false && visibility?.windowVisible !== false);
  if (!visible) {
    return {
      unlocked: false,
      reason: "hidden",
      candidates,
      workingAgents,
      blockedAgents,
      doneAgents,
      attentionAgents,
      primaryAgent: workingAgents[0] ?? blockedAgents[0] ?? doneAgents[0] ?? candidates[0] ?? null,
      focusAgent: blockedAgents[0] ?? doneAgents[0] ?? workingAgents[0] ?? candidates[0] ?? null,
    };
  }

  if (dailyLimitMs > 0 && watchMs >= dailyLimitMs) {
    return {
      unlocked: false,
      reason: "quota",
      candidates,
      workingAgents,
      blockedAgents,
      doneAgents,
      attentionAgents,
      primaryAgent: workingAgents[0] ?? blockedAgents[0] ?? doneAgents[0] ?? candidates[0] ?? null,
      focusAgent: blockedAgents[0] ?? doneAgents[0] ?? workingAgents[0] ?? candidates[0] ?? null,
    };
  }

  if (lockOnBlocked && blockedAgents.length > 0) {
    return {
      unlocked: false,
      reason: "blocked",
      candidates,
      workingAgents,
      blockedAgents,
      doneAgents,
      attentionAgents,
      primaryAgent: blockedAgents[0],
      focusAgent: blockedAgents[0],
    };
  }

  if (workingAgents.length > 0) {
    return {
      unlocked: true,
      reason: "working",
      candidates,
      workingAgents,
      blockedAgents,
      doneAgents,
      attentionAgents,
      primaryAgent: workingAgents[0],
      focusAgent: workingAgents[0],
    };
  }

  if (doneAgents.length > 0) {
    return {
      unlocked: false,
      reason: "done",
      candidates,
      workingAgents,
      blockedAgents,
      doneAgents,
      attentionAgents,
      primaryAgent: doneAgents[0],
      focusAgent: doneAgents[0],
    };
  }

  if (candidates.length === 0) {
    return {
      unlocked: false,
      reason: "no_agents",
      candidates,
      workingAgents,
      blockedAgents,
      doneAgents,
      attentionAgents,
      primaryAgent: null,
      focusAgent: list[0] ?? null,
    };
  }

  return {
    unlocked: false,
    reason: "idle",
    candidates,
    workingAgents,
    blockedAgents,
    doneAgents,
    attentionAgents,
    primaryAgent: candidates[0],
    focusAgent: candidates[0],
  };
}

export function formatDuration(ms) {
  const totalSec = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) return `${hours}h ${String(mins).padStart(2, "0")}m`;
  if (mins > 0) return `${mins}m ${String(secs).padStart(2, "0")}s`;
  return `${secs}s`;
}

export function agentLabel(agent) {
  if (!agent) return "No agent";
  const prog = agent.program?.name || agent.app || "Agent";
  const tab = agent.tab_name || agent.space_name;
  return tab ? `${prog} · ${tab}` : prog;
}

/**
 * Parses Netscape cookies.txt or browser-extension JSON cookie exports
 * into normalized objects ready for WKHTTPCookieStore injection.
 */
export function parseCookiesText(raw) {
  if (typeof raw !== "string" || !raw.trim()) return [];
  const trimmed = raw.trim();

  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed);
      const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.cookies) ? parsed.cookies : [];
      return list
        .filter((c) => c && typeof c.name === "string" && typeof c.value === "string" && typeof c.domain === "string" && c.domain.trim())
        .map((c) => ({
          name: c.name,
          value: c.value,
          domain: c.domain.trim(),
          path: typeof c.path === "string" && c.path.length ? c.path : "/",
          secure: Boolean(c.secure),
          httpOnly: Boolean(c.httpOnly),
          expires: Number.isFinite(Number(c.expirationDate ?? c.expires)) ? Number(c.expirationDate ?? c.expires) : null,
        }));
    } catch {
      return [];
    }
  }

  const out = [];
  for (const rawLine of trimmed.split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line) continue;
    let httpOnly = false;
    if (line.startsWith("#HttpOnly_")) {
      httpOnly = true;
      line = line.slice("#HttpOnly_".length);
    } else if (line.startsWith("#")) {
      continue;
    }
    const cols = line.split("\t");
    if (cols.length < 7) continue;
    const [domain, , path, secureFlag, expiresRaw, name, ...valueParts] = cols;
    const value = valueParts.join("\t");
    if (!domain || !name) continue;
    const exp = Number(expiresRaw);
    out.push({
      name,
      value,
      domain: domain.trim(),
      path: path || "/",
      secure: secureFlag.toUpperCase() === "TRUE",
      httpOnly,
      expires: Number.isFinite(exp) && exp > 0 ? exp : null,
    });
  }
  return out;
}
