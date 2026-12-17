export const STORAGE_KEYS = {
  prefs: "usage-radar.prefs.v1",
  alertDay: "usage-radar.alert-day.v1",
};

export const PERIODS = [
  { id: "today", label: "Today" },
  { id: "window5h", label: "5h Window" },
  { id: "last7d", label: "7 Days" },
  { id: "last30d", label: "30 Days" },
];

export const BREAKDOWN_TABS = [
  { id: "byModel", label: "Models" },
  { id: "byProject", label: "Projects" },
  { id: "byProvider", label: "Providers" },
];

export const BUDGET_PRESETS = [5, 10, 20, 50, 100];

export const DEFAULTS = {
  period: "today",
  breakdownTab: "byModel",
  dailyBudgetUsd: 20,
  windowBudgetUsd: 10,
  alertEnabled: true,
  refreshIntervalMs: 30000,
};

export function normalizePrefs(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const validPeriod = PERIODS.some((p) => p.id === src.period) ? src.period : DEFAULTS.period;
  const validTab = BREAKDOWN_TABS.some((t) => t.id === src.breakdownTab) ? src.breakdownTab : DEFAULTS.breakdownTab;
  const dailyBudgetUsd = Number.isFinite(Number(src.dailyBudgetUsd)) && Number(src.dailyBudgetUsd) > 0
    ? Math.min(10000, Math.max(1, Math.round(Number(src.dailyBudgetUsd))))
    : DEFAULTS.dailyBudgetUsd;
  const windowBudgetUsd = Number.isFinite(Number(src.windowBudgetUsd)) && Number(src.windowBudgetUsd) > 0
    ? Math.min(5000, Math.max(1, Math.round(Number(src.windowBudgetUsd))))
    : DEFAULTS.windowBudgetUsd;
  return {
    period: validPeriod,
    breakdownTab: validTab,
    dailyBudgetUsd,
    windowBudgetUsd,
    alertEnabled: typeof src.alertEnabled === "boolean" ? src.alertEnabled : DEFAULTS.alertEnabled,
  };
}

export function formatUsd(amount) {
  const n = Number(amount) || 0;
  if (n >= 100) return `$${n.toFixed(1)}`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  if (n >= 0.01) return `$${n.toFixed(2)}`;
  if (n > 0) return `$${n.toFixed(3)}`;
  return "$0.00";
}

export function formatTokens(count) {
  const n = Math.max(0, Number(count) || 0);
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(Math.round(n));
}

export function shortModelName(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return "Unknown";
  return s
    .replace(/^claude-/, "")
    .replace(/-\d{8}$/, "")
    .slice(0, 22);
}

export function nextPeriodId(current) {
  const idx = PERIODS.findIndex((p) => p.id === current);
  return PERIODS[(idx + 1) % PERIODS.length].id;
}
