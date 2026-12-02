export const PLATFORMS = {
  tiktok: {
    id: "tiktok",
    name: "TikTok",
    short: "TikTok",
    url: "https://www.tiktok.com/foryou",
    loginUrl: "https://www.tiktok.com/login",
    accent: "#fe2c55",
  },
  reels: {
    id: "reels",
    name: "Instagram Reels",
    short: "Reels",
    url: "https://www.instagram.com/reels/",
    loginUrl: "https://www.instagram.com/accounts/login/",
    accent: "#e1306c",
  },
  shorts: {
    id: "shorts",
    name: "YouTube Shorts",
    short: "Shorts",
    url: "https://www.youtube.com/shorts",
    loginUrl: "https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fwww.youtube.com%2Fshorts",
    accent: "#ff3b30",
  },
};

export const PLATFORM_ORDER = ["tiktok", "reels", "shorts"];

export const PLAYBACK_SPEEDS = [1, 1.25, 1.5, 2];

export const DAILY_LIMIT_OPTIONS = [
  { minutes: 0, label: "Off" },
  { minutes: 15, label: "15m" },
  { minutes: 30, label: "30m" },
  { minutes: 60, label: "60m" },
];

export const DEFAULT_PREFS = {
  platform: "tiktok",
  scope: "any", // "any" | "space" | "selected"
  lockOnBlocked: true,
  muted: false,
  floating: false,
  useExternalBrowser: false,
  playbackSpeed: 1,
  autoAdvance: false,
  dailyLimitMin: 0,
};

export const STORAGE_KEYS = {
  prefs: "doom-scroll-prefs",
  stats: "doom-scroll-stats",
  auth: "doom-scroll-auth",
};

export const SCOPE_LABELS = {
  any: "Any working agent",
  space: "Active space agent",
  selected: "Selected agent only",
};

export const LABELS = {
  title: "Doom Scroll",
  panelAria: "Doom Scroll — agent-gated short video feed",
  lockedBlockedTitle: "Agent needs you",
  lockedBlockedHint: "Feed locked until you unblock your agent.",
  lockedDoneTitle: "Agent finished",
  lockedDoneHint: "Back to work — review the result to unlock next time.",
  lockedIdleTitle: "Waiting for an agent",
  lockedIdleHint: "Start an agent task to unlock TikTok, Reels or Shorts.",
  lockedEmptyTitle: "No agents connected",
  lockedEmptyHint: "Launch an AI agent in Herdr; Doom Scroll unlocks only while it works.",
  lockedQuotaTitle: "Daily limit reached",
  lockedQuotaHint: "You hit your Doom Scroll budget for today. Stay locked in, or adjust the limit in Settings.",
  unlockedBadge: "LIVE",
  lockedBadge: "LOCKED",
  jumpButton: "Jump to agent",
  keysHint: "J/K or ↑/↓ skip · Space pause · M mute · [ / ] speed · O open clip · Enter focus · Esc close",
};

export function normalizePlatform(id) {
  return Object.hasOwn(PLATFORMS, id) ? id : DEFAULT_PREFS.platform;
}

export function normalizeScope(scope) {
  return Object.hasOwn(SCOPE_LABELS, scope) ? scope : DEFAULT_PREFS.scope;
}

export function normalizeSpeed(speed) {
  const n = Number(speed);
  return PLAYBACK_SPEEDS.includes(n) ? n : DEFAULT_PREFS.playbackSpeed;
}

export function normalizeDailyLimit(minutes) {
  const n = Math.floor(Number(minutes) || 0);
  return DAILY_LIMIT_OPTIONS.some((o) => o.minutes === n) ? n : DEFAULT_PREFS.dailyLimitMin;
}
