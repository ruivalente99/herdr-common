export const EMPTY_BUCKET = {
  costUsd: 0,
  inputTokens: 0,
  outputTokens: 0,
  cacheWriteTokens: 0,
  cacheReadTokens: 0,
  thinkingTokens: 0,
  totalTokens: 0,
  turns: 0,
};

export function emptyScanResult() {
  return {
    ok: false,
    scannedAt: 0,
    filesScanned: 0,
    turnsScanned: 0,
    windowHours: 5,
    burnRatePerHour: 0,
    periods: {
      today: { ...EMPTY_BUCKET },
      window5h: { ...EMPTY_BUCKET },
      last7d: { ...EMPTY_BUCKET },
      last30d: { ...EMPTY_BUCKET },
    },
    daily: [],
    breakdowns: {
      today: { byProvider: [], byModel: [], byProject: [] },
      window5h: { byProvider: [], byModel: [], byProject: [] },
      last7d: { byProvider: [], byModel: [], byProject: [] },
      last30d: { byProvider: [], byModel: [], byProject: [] },
    },
  };
}

export function parseScannerOutput(stdout) {
  if (typeof stdout !== "string" || !stdout.trim()) return null;
  try {
    const parsed = JSON.parse(stdout);
    if (!parsed || typeof parsed !== "object" || !parsed.periods) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function budgetState(costUsd, budgetUsd) {
  const budget = Math.max(1, Number(budgetUsd) || 1);
  const cost = Math.max(0, Number(costUsd) || 0);
  const ratio = cost / budget;
  const pct = Math.min(100, Math.round(ratio * 100));
  const level = ratio >= 1 ? "exceeded" : ratio >= 0.75 ? "warning" : "ok";
  return { cost, budget, ratio, pct, level };
}

export function cacheHitRatio(bucket) {
  const b = bucket ?? EMPTY_BUCKET;
  const denom = (b.inputTokens || 0) + (b.cacheWriteTokens || 0) + (b.cacheReadTokens || 0);
  if (denom <= 0) return 0;
  return Math.round(((b.cacheReadTokens || 0) / denom) * 100);
}

export function buildChartBars(dailyList, maxPx = 56) {
  const list = Array.isArray(dailyList) ? dailyList : [];
  const maxCost = list.reduce((m, d) => Math.max(m, Number(d?.costUsd) || 0), 0);
  return list.map((d, idx) => {
    const cost = Number(d?.costUsd) || 0;
    const heightPx = maxCost > 0
      ? Math.max(cost > 0 ? 4 : 2, Math.round((cost / maxCost) * maxPx))
      : 2;
    return {
      date: d?.date ?? `d${idx}`,
      label: String(d?.label ?? "").slice(0, 3),
      costUsd: cost,
      totalTokens: Number(d?.totalTokens) || 0,
      turns: Number(d?.turns) || 0,
      heightPx,
      isToday: idx === list.length - 1,
    };
  });
}

export function activeAgentLoad(agentsList) {
  const list = Array.isArray(agentsList) ? agentsList : [];
  return {
    total: list.length,
    working: list.filter((a) => a.status === "working").length,
    blocked: list.filter((a) => a.status === "blocked" || a.status === "error").length,
  };
}
