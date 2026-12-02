import { div, image, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { settings } from "herdr";
import { DAILY_LIMIT_OPTIONS, LABELS, PLATFORMS, PLATFORM_ORDER, SCOPE_LABELS } from "./config.js";
import { agentLabel, formatDuration } from "./state.js";

// Crisp vector SVG icons matching Herdr's top-bar stroke style across every zoom factor.
const ICON_PATHS = {
  soundOn: "mods/doom-scroll/icons/volume-on.svg",
  soundOff: "mods/doom-scroll/icons/volume-off.svg",
  reload: "mods/doom-scroll/icons/reload.svg",
  options: "mods/doom-scroll/icons/sliders.svg",
  close: "mods/doom-scroll/icons/close.svg",
  up: "mods/doom-scroll/icons/chevron-up.svg",
  down: "mods/doom-scroll/icons/chevron-down.svg",
  back: "mods/doom-scroll/icons/chevron-left.svg",
  external: "mods/doom-scroll/icons/external.svg",
};

function programIcon(agent, t, size = 14) {
  const prog = agent?.program;
  if (!prog?.icon) return null;
  return prog.tint ? svg(prog.icon).size(size).flex_none().text_color(t.muted) : image(prog.icon).size(size).flex_none();
}

function pixelIcon(name, color, size = 14) {
  return svg(ICON_PATHS[name]).size(size).flex_none().text_color(color);
}

function toolButton(id, content, tip, t, onClick, active = false) {
  return div().id(id).h(24).min_w(24).px(5).flex_none().rounded(5)
    .bg(active ? t.selected : "#00000000").text_color(active ? t.accent : t.muted)
    .flex().items_center().justify_center().text_size(10).cursor_pointer().role("button")
    .accessibility_label(tip).tooltip(tip)
    .hover((el) => el.bg(t.hover).text_color(t.foreground))
    .on_click(onClick)
    .child(content);
}

function actionButton(id, label, tip, t, onClick, accent = false) {
  return div().id(id).h(28).px(10).rounded(6)
    .bg(accent ? t.selected : t.raised)
    .border(1).border_color(accent ? t.accent : t.border)
    .text_color(accent ? t.accent : t.foreground)
    .flex().items_center().justify_center().text_size(10).font_medium().cursor_pointer().role("button")
    .accessibility_label(tip).tooltip(tip)
    .hover((el) => el.bg(t.hover))
    .on_click(onClick)
    .child(label);
}

function switchRow(id, label, hint, checked, t, onClick) {
  return h_flex().id(id).w_full().px(10).py(8).gap(10).items_center().justify_between()
    .rounded(6).bg(t.raised).border(1).border_color(checked ? t.accent : t.border)
    .cursor_pointer().role("switch").checked(checked)
    .accessibility_label(label).tooltip(hint)
    .hover((el) => el.bg(t.hover))
    .on_click(onClick)
    .child(v_flex().flex_1().min_w(0).gap(2)
      .child(div().text_size(11).font_medium().text_color(t.foreground).truncate().child(label))
      .child(div().text_size(9).text_color(t.dim).line_height(1.3).child(hint)))
    .child(div().px(7).py(2).flex_none().rounded(99)
      .bg(checked ? t.selected : t.chrome)
      .border(1).border_color(checked ? t.accent : t.border)
      .text_size(9).font_family("JetBrains Mono").font_semibold()
      .text_color(checked ? t.accent : t.dim)
      .child(checked ? "ON" : "OFF"));
}

function platformPill(view, platformId, t) {
  const p = PLATFORMS[platformId];
  const active = view.prefs.platform === platformId;
  return div().id(`doom-platform-${platformId}`).h(22).px(7).flex_none().rounded(4)
    .bg(active ? t.selected : "#00000000")
    .border(1).border_color(active ? t.border : "#00000000")
    .text_color(active ? t.foreground : t.dim)
    .flex().items_center().justify_center().text_size(10).font_medium().cursor_pointer().role("button")
    .accessibility_label(`Switch to ${p.name}`).tooltip(p.name)
    .hover((el) => el.bg(t.hover).text_color(t.foreground))
    .on_click((_e, cx) => view.setPlatform(platformId, cx))
    .child(p.short);
}

function statCell(id, label, value, t) {
  return v_flex().id(id).flex_1().min_w(0).px(8).py(6).rounded(6)
    .bg(t.raised).border(1).border_color(t.border).gap(2)
    .child(div().text_size(9).text_color(t.dim).truncate().child(label))
    .child(div().text_size(12).font_family("JetBrains Mono").font_semibold().text_color(t.foreground).truncate().child(value));
}

function lockCopy(gate) {
  if (gate.reason === "quota") {
    return { badge: "QUOTA", title: LABELS.lockedQuotaTitle, hint: LABELS.lockedQuotaHint, tone: "blocked" };
  }
  if (gate.reason === "hidden" && gate.workingAgents.length > 0) {
    return { badge: "PAUSED", title: "Paused while unfocused", hint: "Bring Herdr to the front to resume while your agent works.", tone: "working" };
  }
  if (gate.reason === "blocked") {
    return { badge: "BLOCKED", title: LABELS.lockedBlockedTitle, hint: LABELS.lockedBlockedHint, tone: "blocked" };
  }
  if (gate.reason === "done") {
    return { badge: "DONE", title: LABELS.lockedDoneTitle, hint: LABELS.lockedDoneHint, tone: "done" };
  }
  if (gate.reason === "no_agents") {
    return { badge: "OFFLINE", title: LABELS.lockedEmptyTitle, hint: LABELS.lockedEmptyHint, tone: "dim" };
  }
  return { badge: "LOCKED", title: LABELS.lockedIdleTitle, hint: LABELS.lockedIdleHint, tone: "dim" };
}

function loginActiveView(view, c) {
  const { t, platform, notice } = c;
  return v_flex().id("doom-login-screen").flex_1().w_full().min_h(0).overflow_y_scrollbar().bg(t.surface)
    .child(v_flex().w_full().p(14).gap(12).items_center()
      .child(v_flex().w_full().max_w(360).p(14).gap(12)
        .rounded(10).bg(t.chrome).border(1).border_color(t.accent)
        .child(h_flex().items_center().justify_between().gap(8)
          .child(h_flex().items_center().gap(7).min_w(0)
            .child(svg("mods/doom-scroll/icon.svg").size(15).flex_none().text_color(t.accent))
            .child(div().text_size(11).font_semibold().text_color(t.foreground).truncate().child(`Sign in · ${platform.name}`)))
          .child(div().px(7).py(2).flex_none().rounded(99).bg(t.selected).border(1).border_color(t.accent)
            .text_size(9).font_family("JetBrains Mono").text_color(t.accent).child("SIGN IN")))
        .child(v_flex().gap(4)
          .child(div().text_size(14).font_semibold().text_color(t.foreground).child("Sign-in window is open"))
          .child(div().text_size(11).text_color(t.muted).line_height(1.45)
            .child("Sign in using QR code or password in the floating window. It shares the exact same session as this panel, and videos stay paused until you finish.")))
        .child(actionButton("doom-finish-login", "Done signing in", "Close sign-in window and return to feed", t,
          (_e, cx) => view.toggleLoginWindow(cx), true).w_full())
        .when(Boolean(notice), (el) => el.child(div().text_size(10).text_color(t.accent).line_height(1.35).child(notice)))));
}

function lockScreen(view, c) {
  const { t, gate, stats, platform, isMac, notice, signedIn } = c;
  const copy = lockCopy(gate);
  const toneColor = t[copy.tone] ?? t.dim;
  const cardBorder = gate.reason === "blocked" ? t.blocked : t.border;
  const isSignedIn = Boolean(signedIn?.[platform.id]);
  const showAuthButtons = !isSignedIn && (!isMac || !view.prefs.useExternalBrowser);
  const focusableAgents = gate.attentionAgents.length
    ? gate.attentionAgents.slice(0, 3)
    : gate.focusAgent ? [gate.focusAgent] : [];

  return v_flex().id("doom-lock-screen").flex_1().w_full().min_h(0).overflow_y_scrollbar().bg(t.surface)
    .child(v_flex().w_full().p(14).gap(12).items_center()
      .child(v_flex().id("doom-lock-card").w_full().max_w(360).p(14).gap(12)
        .rounded(10).bg(t.chrome).border(1).border_color(cardBorder)
        .child(h_flex().items_center().justify_between().gap(8)
          .child(h_flex().items_center().gap(7).min_w(0)
            .child(svg("mods/doom-scroll/icon.svg").size(15).flex_none().text_color(toneColor))
            .child(div().text_size(11).font_semibold().text_color(t.foreground).truncate().child(platform.name)))
          .child(div().px(7).py(2).flex_none().rounded(99).bg(t.raised).border(1).border_color(cardBorder)
            .text_size(9).font_family("JetBrains Mono").text_color(toneColor).child(copy.badge)))
        .child(v_flex().gap(4)
          .child(div().text_size(14).font_semibold().text_color(t.foreground).child(copy.title))
          .child(div().text_size(11).text_color(t.muted).line_height(1.45).child(copy.hint)))
        .when(focusableAgents.length > 0, (el) => el.child(v_flex().gap(6).children(
          focusableAgents.map((agent, idx) => {
            const dotColor = agent.status === "blocked" ? t.blocked : agent.status === "done" ? t.done : agent.status === "working" ? t.working : t.dim;
            const icon = programIcon(agent, t, 14);
            return h_flex().id(`doom-focus-agent-${idx}`).w_full().px(10).py(7).gap(8).items_center()
              .rounded(6).bg(t.raised).border(1).border_color(t.border).cursor_pointer().role("button")
              .hover((s) => s.bg(t.hover))
              .on_click(() => view.focusAgent(agent.address))
              .child(div().size(7).flex_none().rounded_full().bg(dotColor))
              .when(Boolean(icon), (row) => row.child(icon))
              .child(v_flex().flex_1().min_w(0).gap(1)
                .child(div().text_size(11).font_medium().text_color(t.foreground).truncate().child(agentLabel(agent)))
                .child(div().text_size(9).text_color(t.dim).truncate().child(`Status: ${agent.status}`)))
              .child(div().px(7).py(3).rounded(4).bg(t.selected).text_size(10).text_color(t.accent).flex_none()
                .child("Focus ↵"));
          }),
        )))
        .child(h_flex().gap(6)
          .child(statCell("doom-stat-watch", "Today", formatDuration(stats.watchMs), t))
          .child(statCell("doom-stat-saves", "Saves", String(stats.saves), t))
          .child(statCell("doom-stat-scrolls", "Skips", String(stats.scrolls), t)))
        .when(showAuthButtons, (el) => el.child(h_flex().gap(6)
          .child(actionButton(
            "doom-lock-login",
            isMac && !view.prefs.useExternalBrowser ? `Sign in ${platform.short}` : `Login ${platform.short} ↗`,
            isMac && !view.prefs.useExternalBrowser
              ? `Open a full-size sign-in window connected directly to the embedded ${platform.name} player (QR code / email / OAuth)`
              : `Sign in to ${platform.name} in your external browser`,
            t,
            (_e, cx) => view.toggleLoginWindow(cx),
            false,
          ).flex_1())
          .when(isMac && !view.prefs.useExternalBrowser, (el) => el.child(actionButton(
            "doom-lock-import-cookies",
            "Import cookies",
            "Import cookies.txt or JSON exported from your external browser",
            t,
            (_e, cx) => view.importCookies(cx),
          ).flex_1()))))
        .when(Boolean(notice), (el) => el.child(div().text_size(10).text_color(t.accent).line_height(1.35).child(notice)))
        .child(div().text_size(10).text_color(t.dim).line_height(1.4)
          .child(focusableAgents.length > 0
            ? "Press Enter to jump straight to the agent. Content unlocks automatically while working."
            : "Content stays paused and hidden until an agent enters working status."))));
}

function unlockedBackdrop(view, c) {
  const { t, platform, bridgeStatus, bridgeError, isMac, gate, notice } = c;
  const body = v_flex().id("doom-live-backdrop").flex_1().w_full().min_h(0).p(16).gap(10)
    .items_center().justify_center().bg(t.canvas ?? t.surface);

  if (!isMac || view.prefs.useExternalBrowser) {
    body.child(v_flex().w_full().max_w(320).p(14).gap(10).rounded(8).bg(t.chrome).border(1).border_color(t.border)
      .child(h_flex().items_center().gap(6)
        .child(div().size(7).rounded_full().bg(t.working).loop("opacity", { from: 0.35, to: 1, period: 1100 }))
        .child(div().text_size(12).font_semibold().text_color(t.foreground).child(`${platform.name} unlocked`)))
      .child(div().text_size(11).text_color(t.muted).line_height(1.45)
        .child(view.prefs.useExternalBrowser
          ? "External browser mode is active. Open the feed in your signed-in browser while your agent works."
          : "Embedded native WebView is currently macOS-only. Open the feed in your browser while your agent works:"))
      .child(h_flex().gap(6)
        .child(actionButton("doom-open-external", `Open ${platform.short} ↗`, `Open ${platform.name} in your browser`, t,
          (_e, cx) => view.openExternal(cx), true).flex_1())
        .child(actionButton("doom-open-login-live", "Login ↗", `Sign in to ${platform.name} in your browser`, t,
          (_e, cx) => view.openLoginExternal(cx))))
      .when(Boolean(notice), (el) => el.child(div().text_size(10).text_color(t.accent).child(notice))));
    return body;
  }

  if (bridgeStatus === "compiling" || bridgeStatus === "starting") {
    body.child(v_flex().w_full().max_w(320).items_center().gap(8).p(14).rounded(8).bg(t.chrome).border(1).border_color(t.border)
      .child(svg("mods/workspace-chrome/spinner.svg").size(16).text_color(t.working).spin(900))
      .child(div().text_size(12).font_medium().text_color(t.foreground)
        .child(bridgeStatus === "compiling" ? "Compiling native WKWebView host (first run)…" : "Starting native player…"))
      .child(div().text_size(10).text_color(t.dim)
        .child("Cached locally after the first build (~2s).")));
    return body;
  }

  if (bridgeStatus === "error") {
    body.child(v_flex().w_full().max_w(320).p(14).gap(10).rounded(8).bg(t.chrome).border(1).border_color(t.blocked)
      .child(div().text_size(12).font_semibold().text_color(t.blocked).child("Native player error"))
      .child(div().text_size(10).text_color(t.muted).line_height(1.4).child(bridgeError ?? "Unable to start helper."))
      .child(h_flex().gap(6)
        .child(actionButton("doom-retry-bridge", "Retry", "Retry native player", t, (_e, cx) => view.restartBridge(cx), true).flex_1())
        .child(actionButton("doom-fallback-open", "Open in browser ↗", "Open feed externally", t, (_e, cx) => view.openExternal(cx)).flex_1())));
    return body;
  }

  body.child(v_flex().w_full().max_w(320).items_center().gap(6).p(14).rounded(8).bg(t.chrome).border(1).border_color(t.border)
    .child(h_flex().items_center().gap(6)
      .child(div().size(7).rounded_full().bg(t.working).loop("opacity", { from: 0.35, to: 1, period: 1100 }))
      .child(div().text_size(11).font_medium().text_color(t.foreground)
        .child(view.prefs.floating ? `${platform.name} running in floating window` : `${platform.name} live`)))
    .child(div().text_size(10).text_color(t.dim)
      .child(`${gate.workingAgents.length} agent${gate.workingAgents.length === 1 ? "" : "s"} working · will auto-lock on finish`)));

  return body;
}

function optionsView(view, c) {
  const { t, stats, platform, isMac, notice, signedIn } = c;
  const isSignedIn = Boolean(signedIn?.[platform.id]);

  return v_flex().id("doom-options-popover").flex_1().w_full().min_h(0).overflow_y_scrollbar().bg(t.surface)
    .child(v_flex().w_full().p(12).gap(12)
      .child(h_flex().items_center().justify_between().gap(8)
        .child(div().text_size(12).font_semibold().text_color(t.foreground).child("Doom Scroll Settings"))
        .child(toolButton("doom-options-close", "Done", "Close settings", t, (_e, cx) => view.toggleOptions(cx), true)))

      // Section 1: Unlock rule
      .child(v_flex().gap(6)
        .child(div().text_size(9).font_semibold().text_color(t.dim).child("UNLOCK RULE"))
        .children(Object.entries(SCOPE_LABELS).map(([scopeId, text]) => {
          const active = view.prefs.scope === scopeId;
          return h_flex().id(`doom-scope-${scopeId}`).w_full().px(10).py(7).gap(8).items_center()
            .rounded(6).bg(active ? t.selected : t.raised)
            .border(1).border_color(active ? t.accent : t.border)
            .text_color(active ? t.accent : t.foreground)
            .text_size(11).cursor_pointer().role("radio_button").checked(active)
            .hover((s) => s.bg(t.hover))
            .on_click((_e, cx) => view.setScope(scopeId, cx))
            .child(div().size(7).flex_none().rounded_full().bg(active ? t.accent : t.dim))
            .child(div().flex_1().min_w(0).truncate().child(text));
        })))

      // Section 2: Behavior & Window
      .child(v_flex().gap(6)
        .child(div().text_size(9).font_semibold().text_color(t.dim).child("BEHAVIOR & DISPLAY"))
        .child(switchRow(
          "doom-opt-blocked",
          "Lock on blocked agent",
          "Immediately lock feed if an agent asks for permission",
          view.prefs.lockOnBlocked,
          t,
          (_e, cx) => view.toggleLockOnBlocked(cx),
        ))
        .when(isMac, (el) => el.child(switchRow(
          "doom-opt-autoadvance",
          "Auto-advance clips",
          "Automatically skip to the next clip when one finishes",
          view.prefs.autoAdvance,
          t,
          (_e, cx) => view.toggleAutoAdvance(cx),
        )))
        .when(isMac, (el) => el.child(switchRow(
          "doom-opt-float",
          "Floating phone window",
          "Detach the player into a movable window",
          view.prefs.floating,
          t,
          (_e, cx) => view.toggleFloating(cx),
        )))
        .child(switchRow(
          "doom-opt-external",
          "External browser mode",
          "Open feeds in your default browser instead of embedded WKWebView",
          view.prefs.useExternalBrowser,
          t,
          (_e, cx) => view.toggleExternalBrowser(cx),
        ))
        .child(v_flex().gap(5).p(10).rounded(6).bg(t.raised).border(1).border_color(t.border)
          .child(h_flex().items_center().justify_between()
            .child(div().text_size(11).font_medium().text_color(t.foreground).child("Daily time limit"))
            .child(div().text_size(9).font_family("JetBrains Mono").text_color(t.dim)
              .child(view.prefs.dailyLimitMin > 0
                ? `${formatDuration(stats.watchMs)} / ${view.prefs.dailyLimitMin}m`
                : "Unlimited")))
          .child(h_flex().gap(5).children(DAILY_LIMIT_OPTIONS.map((opt) => {
            const active = view.prefs.dailyLimitMin === opt.minutes;
            return div().id(`doom-limit-${opt.minutes}`).flex_1().h(24).rounded(4)
              .bg(active ? t.selected : t.chrome)
              .border(1).border_color(active ? t.accent : t.border)
              .text_color(active ? t.accent : t.muted)
              .flex().items_center().justify_center().text_size(10).font_medium().cursor_pointer()
              .role("radio_button").checked(active)
              .hover((s) => s.bg(t.hover))
              .on_click((_e, cx) => view.setDailyLimit(opt.minutes, cx))
              .child(opt.label);
          })))))

      // Section 3: Accounts & Session
      .child(v_flex().gap(6)
        .child(h_flex().items_center().justify_between()
          .child(div().text_size(9).font_semibold().text_color(t.dim).child("ACCOUNT & SESSION"))
          .when(isMac && !view.prefs.useExternalBrowser, (el) => el.child(h_flex().items_center().gap(5)
            .child(div().size(6).rounded_full().bg(isSignedIn ? t.done : t.dim))
            .child(div().text_size(9).text_color(isSignedIn ? t.done : t.dim)
              .child(isSignedIn ? `Signed in (${platform.short})` : `Not signed in (${platform.short})`)))))
        .child(div().text_size(9).text_color(t.dim).line_height(1.4)
          .child(view.prefs.useExternalBrowser
            ? "External browser mode uses your already signed-in browser directly."
            : isSignedIn
              ? `${platform.name} session is active and persisted in the embedded player.`
              : "The embedded player has its own cookie store (separate from Chrome/Safari). Sign in once in the connected window (QR code works best) or import cookies.txt."))
        .child(h_flex().gap(6)
          .child(actionButton(
            "doom-opt-login",
            view.loginMode
              ? "Done signing in"
              : (isMac && !view.prefs.useExternalBrowser
                ? (isSignedIn ? `Switch ${platform.short} account` : `Sign in ${platform.short}`)
                : `Login ${platform.short} ↗`),
            isMac && !view.prefs.useExternalBrowser
              ? "Open full-size sign-in window sharing this player's session"
              : `Open ${platform.name} sign-in in your external browser`,
            t,
            (_e, cx) => view.toggleLoginWindow(cx),
            !isSignedIn,
          ).flex_1())
          .when(isMac && !view.prefs.useExternalBrowser, (el) => el.child(actionButton(
            "doom-opt-import-cookies",
            "Import cookies",
            "Import cookies.txt or JSON exported from Chrome/Safari/Firefox into the embedded player",
            t,
            (_e, cx) => view.importCookies(cx),
          ).flex_1())))
        .when(Boolean(notice), (el) => el.child(div().text_size(10).text_color(t.accent).line_height(1.35).child(notice))))

      // Section 4: Maintenance & Stats
      .child(v_flex().gap(6)
        .child(div().text_size(9).font_semibold().text_color(t.dim).child("SESSION & PLAYER"))
        .child(h_flex().gap(6)
          .child(statCell("doom-opt-stat-watch", "Today", formatDuration(stats.watchMs), t))
          .child(statCell("doom-opt-stat-saves", "Saves", String(stats.saves), t))
          .child(statCell("doom-opt-stat-best", "Best wait", formatDuration(stats.longestWaitMs), t)))
        .child(h_flex().gap(6)
          .when(isMac, (el) => el.child(actionButton("doom-opt-restart", "Restart player", "Restart native WebView host", t,
            (_e, cx) => view.restartBridge(cx)).flex_1()))
          .when(isMac && !view.prefs.useExternalBrowser, (el) => el.child(actionButton("doom-opt-clear-cookies", "Sign out", "Clear embedded player cookies and session", t,
            (_e, cx) => view.clearCookies(cx)).flex_1()))
          .child(actionButton("doom-opt-reset-stats", "Reset stats", "Clear today's Doom Scroll stats", t,
            (_e, cx) => view.resetStats(cx)).flex_1()))
        .child(div().text_size(9).text_color(t.dim).line_height(1.4).child(LABELS.keysHint))));
}

export function doomScrollPanel(view, c) {
  const { t, gate, platform, overlay, sessionMs, canSwitch, signedIn } = c;
  const dotColor = gate.unlocked ? t.working : gate.reason === "blocked" ? t.blocked : gate.reason === "done" ? t.done : t.dim;
  const compactToolbar = view.viewWidth < 330;
  const isSignedIn = Boolean(signedIn?.[platform.id]);
  const showToolbarSignIn = !compactToolbar && (!isSignedIn || view.loginMode) && !view.prefs.useExternalBrowser;

  const root = v_flex().id("doom-scroll-root").relative().size_full().min_w(0).min_h(0)
    .bg(t.surface).text_color(t.foreground)
    .track_focus(view.focus).accessibility_label(LABELS.panelAria)
    .on_mouse_down("left", () => view.focus.focus())
    .on_key_down((event, cx) => view.keyDown(event, cx))
    .on_size_change((size, cx) => {
      const zoom = settings().zoom ?? 1;
      const width = Math.floor(size.width / zoom);
      const height = Math.floor(size.height / zoom);
      if (width !== view.viewWidth || height !== view.viewHeight) {
        view.viewWidth = width;
        view.viewHeight = height;
        cx.notify();
      }
    });

  // Top toolbar (36px) — responsive at any panel width (280px..900px) with crisp pixel icons
  root.child(h_flex().id("doom-toolbar").h(36).px(6).flex_none().gap(2).items_center()
    .border_b(1).border_color(t.border).bg(t.chrome).overflow_hidden()
    .children(PLATFORM_ORDER.map((id) => platformPill(view, id, t)))
    .child(div().flex_1().min_w(4))
    .when(showToolbarSignIn, (el) => el.child(toolButton(
      "doom-login-ext",
      view.loginMode ? "Done" : (c.isMac ? "Sign in" : "Login ↗"),
      c.isMac
        ? `Open connected sign-in window for ${platform.name} (persists directly in this panel)`
        : `Sign in to ${platform.name} in your external browser`,
      t,
      (_e, cx) => view.toggleLoginWindow(cx),
      view.loginMode,
    )))
    .child(toolButton(
      "doom-mute",
      pixelIcon(view.prefs.muted ? "soundOff" : "soundOn", view.prefs.muted ? t.accent : t.muted),
      view.prefs.muted ? "Unmute audio [M]" : "Mute audio [M]",
      t,
      (_e, cx) => view.toggleMute(cx),
      view.prefs.muted,
    ))
    .child(toolButton("doom-reload", pixelIcon("reload", t.muted), "Reload feed [R]", t, (_e, cx) => view.reloadFeed(cx))
      .disabled(!gate.unlocked || view.prefs.useExternalBrowser)
      .opacity(gate.unlocked && !view.prefs.useExternalBrowser ? 1 : 0.35))
    .child(toolButton("doom-options", pixelIcon("options", view.optionsOpen ? t.accent : t.muted), "Doom Scroll settings", t,
      (_e, cx) => view.toggleOptions(cx), view.optionsOpen))
    .child(toolButton("doom-close", pixelIcon("close", t.muted), overlay ? "Close Doom Scroll" : "Hide panel", t, () => view.dismiss())));

  // Main stage — strictly flex_1 between toolbar and bottom strip
  const stageContent = view.optionsOpen
    ? optionsView(view, c)
    : view.loginMode
      ? loginActiveView(view, c)
      : gate.unlocked
        ? unlockedBackdrop(view, c)
        : lockScreen(view, c);

  root.child(v_flex().id("doom-stage").relative().flex_1().w_full().min_h(0).min_w(0).overflow_hidden()
    .on_size_change((size, cx) => {
      view.recordStageSize(size, cx);
    })
    .on_mouse_move((event, cx) => {
      if (event?.bounds) view.recordStageBounds(event.bounds, cx);
    })
    .on_mouse_down("left", (event, cx) => {
      if (event?.bounds) view.recordStageBounds(event.bounds, cx);
    })
    .child(stageContent));

  // Bottom live agent strip (38px) — always anchored at bottom with subtle live status bar
  const leadAgent = gate.unlocked ? gate.primaryAgent : gate.focusAgent;
  const leadIcon = programIcon(leadAgent, t, 13);
  const agentName = gate.unlocked
    ? (gate.workingAgents.length > 1
      ? `${gate.workingAgents.length} agents working`
      : agentLabel(gate.primaryAgent))
    : gate.focusAgent ? agentLabel(gate.focusAgent) : "No active agent";
  const stripBarColor = gate.unlocked ? t.working : (gate.reason === "blocked" || gate.reason === "quota") ? t.blocked : t.border;
  const speedText = `${view.prefs.playbackSpeed}×`;
  const embeddedLive = gate.unlocked && !view.prefs.useExternalBrowser;

  root.child(h_flex().id("doom-agent-strip").relative().h(38).px(8).flex_none().gap(4).items_center()
    .bg(t.chrome)
    .child(div().absolute().top(0).left(0).right(0).h(2).bg(stripBarColor)
      .when(gate.unlocked, (el) => el.loop("opacity", { from: 0.4, to: 1, period: 1100 })))
    .child(div().size(7).flex_none().rounded_full().bg(dotColor)
      .when(gate.unlocked, (el) => el.loop("opacity", { from: 0.35, to: 1, period: 900 })))
    .when(Boolean(leadIcon), (el) => el.child(leadIcon))
    .child(v_flex().flex_1().min_w(0).gap(1)
      .child(div().text_size(10).font_medium().text_color(t.foreground).truncate().child(agentName))
      .child(div().text_size(9).font_family("JetBrains Mono").text_color(t.dim).truncate()
        .child(gate.unlocked
          ? `${LABELS.unlockedBadge} · ${formatDuration(sessionMs)}`
          : `${LABELS.lockedBadge} · ${platform.short}`)))
    .when(canSwitch && view.prefs.scope === "selected", (el) => el
      .child(toolButton("doom-prev-agent", "‹", "Previous agent", t, (_e, cx) => view.selectAgent(-1, cx)))
      .child(toolButton("doom-next-agent", "›", "Next agent", t, (_e, cx) => view.selectAgent(1, cx))))
    .when(embeddedLive, (el) => el.child(toolButton(
      "doom-speed",
      div().font_family("JetBrains Mono").text_size(9).child(speedText),
      `Playback speed ${speedText} (click or [ / ] to change)`,
      t,
      (_e, cx) => view.cycleSpeed(1, cx),
      view.prefs.playbackSpeed !== 1,
    )))
    .when(embeddedLive && !compactToolbar, (el) => el
      .child(toolButton("doom-back", pixelIcon("back", t.muted), "Back [Backspace]", t, (_e, cx) => view.goBack(cx)))
      .child(toolButton("doom-open-cur", pixelIcon("external", t.muted), "Open current clip in browser [O]", t, (_e, cx) => view.openCurrentInBrowser(cx))))
    .child(toolButton("doom-prev-clip", pixelIcon("up", t.muted), "Previous clip [K]", t, (_e, cx) => view.stepClip(-1, cx))
      .disabled(!embeddedLive).opacity(embeddedLive ? 1 : 0.35))
    .child(toolButton("doom-next-clip", pixelIcon("down", t.muted), "Next clip [J]", t, (_e, cx) => view.stepClip(1, cx))
      .disabled(!embeddedLive).opacity(embeddedLive ? 1 : 0.35)));

  return root;
}
