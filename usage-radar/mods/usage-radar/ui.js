import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import {
  BREAKDOWN_TABS,
  BUDGET_PRESETS,
  PERIODS,
  formatTokens,
  formatUsd,
  shortModelName,
} from "./config.js";
import { EMPTY_BUCKET, budgetState, buildChartBars, cacheHitRatio } from "./state.js";

function chipButton(id, label, t, onClick, { active = false, danger = false, tip = label } = {}) {
  const border = danger ? t.blocked : active ? t.accent : t.border;
  const fg = danger ? t.blocked : active ? t.accent : t.foreground;
  const bg = active ? t.selected : t.raised;
  return div().id(id).h(24).px(8).rounded(6)
    .bg(bg).border(1).border_color(border).text_color(fg)
    .flex().items_center().justify_center().text_size(10.5).font_medium()
    .cursor_pointer().role("button").tooltip(tip)
    .hover((el) => el.bg(t.hover))
    .on_click(onClick)
    .child(label);
}

function budgetColor(level, t) {
  if (level === "exceeded") return t.blocked ?? "#f43f5e";
  if (level === "warning") return t.working ?? "#f59e0b";
  return t.done ?? "#22c55e";
}

function kpiCard(title, value, sub, accentColor, t) {
  return v_flex().flex_1().p(9).gap(2).rounded(8)
    .bg(t.surface).border(1).border_color(t.border)
    .child(div().text_size(9.5).font_semibold().text_color(t.muted).child(title))
    .child(div().text_size(16).font_bold().text_color(accentColor ?? t.foreground).child(value))
    .child(div().text_size(9.5).text_color(t.dim).child(sub));
}

function breakdownRow(idx, item, maxCost, tabId, t) {
  const pct = maxCost > 0 ? Math.max(4, Math.round((item.costUsd / maxCost) * 100)) : 4;
  const displayName = tabId === "byModel" ? shortModelName(item.name) : String(item.name).slice(0, 22);
  const barWidth = Math.max(8, Math.round((pct / 100) * 190));

  return v_flex().id(`usage-row-${tabId}-${idx}`).w_full().gap(3).py(3)
    .child(
      h_flex().w_full().items_center().justify_between().gap(8)
        .child(div().text_size(10.5).font_medium().text_color(t.foreground).child(displayName))
        .child(
          h_flex().gap(8).items_center()
            .child(div().text_size(9.5).text_color(t.dim).child(`${formatTokens(item.totalTokens)} tok`))
            .child(div().text_size(10.5).font_semibold().text_color(t.accent).child(formatUsd(item.costUsd))),
        ),
    )
    .child(
      h_flex().w_full().h(5).rounded(3).bg(t.background).overflow_hidden()
        .child(div().h(5).w(barWidth).rounded(3).bg(idx === 0 ? t.accent : t.working)),
    );
}

/**
 * Compact status-bar pill when mounted with `{ compact: true }`.
 */
export function compactUsageView({ scan, prefs, t, onOpen }) {
  const today = scan?.periods?.today ?? EMPTY_BUCKET;
  const month = scan?.periods?.last30d ?? EMPTY_BUCKET;
  const shown = today.costUsd > 0 ? today : month;
  const labelPrefix = today.costUsd > 0 ? "" : "30d ";
  const bud = budgetState(today.costUsd, prefs.dailyBudgetUsd);
  const dotColor = budgetColor(bud.level, t);

  return h_flex().id("usage-radar-compact-pill").h(22).px(8).gap(6).rounded(6)
    .items_center().cursor_pointer().role("button")
    .bg(t.raised).border(1).border_color(bud.level === "exceeded" ? t.blocked : t.border)
    .tooltip(`Usage Radar · Today ${formatUsd(today.costUsd)} / $${prefs.dailyBudgetUsd} · 30d ${formatUsd(month.costUsd)}`)
    .hover((el) => el.bg(t.hover))
    .on_click(onOpen)
    .child(div().size(7).rounded(4).bg(dotColor))
    .child(svg("mods/usage-radar/icon.svg").size(12).flex_none().text_color(t.foreground))
    .child(div().text_size(10.5).font_medium().text_color(t.foreground).child(`${labelPrefix}${formatUsd(shown.costUsd)}`))
    .child(div().text_size(9.5).text_color(t.muted).child(formatTokens(shown.totalTokens)));
}

/**
 * Full Spend & Token Usage Dashboard floating window.
 */
export function fullUsageView({
  t,
  scan,
  prefs,
  scanning,
  lastError,
  agentLoad,
  canClose,
  onClose,
  onRefresh,
  onSelectPeriod,
  onSelectBreakdown,
  onCycleBudget,
  onToggleAlert,
}) {
  const periodBucket = scan?.periods?.[prefs.period] ?? EMPTY_BUCKET;
  const todayBucket = scan?.periods?.today ?? EMPTY_BUCKET;
  const windowBucket = scan?.periods?.window5h ?? EMPTY_BUCKET;
  const budget = budgetState(todayBucket.costUsd, prefs.dailyBudgetUsd);
  const bColor = budgetColor(budget.level, t);
  const cachePct = cacheHitRatio(periodBucket);
  const bars = buildChartBars(scan?.daily, 52);
  const rows = scan?.breakdowns?.[prefs.period]?.[prefs.breakdownTab] ?? [];
  const maxRowCost = rows.reduce((m, r) => Math.max(m, Number(r.costUsd) || 0), 0);
  const budgetFillPx = Math.max(budget.cost > 0 ? 6 : 0, Math.round((budget.pct / 100) * 448));

  return v_flex().size_full().p(14).gap(10).bg(t.chrome).text_color(t.foreground)
    // Header
    .child(
      h_flex().w_full().items_center().justify_between().gap(8)
        .child(
          h_flex().gap(8).items_center()
            .child(svg("mods/usage-radar/icon.svg").size(18).flex_none().text_color(t.accent))
            .child(
              v_flex().gap(1)
                .child(div().text_size(13.5).font_semibold().text_color(t.foreground).child("Usage Radar"))
                .child(
                  div().text_size(10).text_color(t.muted)
                    .child(`${scan?.filesScanned ?? 0} sessions · ${scan?.turnsScanned ?? 0} turns · ${agentLoad.working}/${agentLoad.total} agents working`),
                ),
            ),
        )
        .child(
          h_flex().gap(6).items_center()
            .child(chipButton("usage-refresh", scanning ? "Scanning…" : "Refresh", t, onRefresh, {
              active: scanning,
              tip: "Rescan local Claude, Codex, Pi, and Gemini session logs",
            }))
            .when(canClose, (el) =>
              el.child(chipButton("usage-close", "✕", t, onClose, { tip: "Close Usage Radar window" })),
            ),
        ),
    )

    // Period selector row
    .child(
      h_flex().w_full().gap(6).items_center()
        .children(
          PERIODS.map((p) =>
            chipButton(`usage-period-${p.id}`, p.label, t, () => onSelectPeriod(p.id), {
              active: prefs.period === p.id,
              tip: `Show spend & tokens for ${p.label}`,
            }),
          ),
        ),
    )

    // Top KPI cards
    .child(
      h_flex().w_full().gap(8)
        .child(kpiCard(
          "EST. SPEND",
          formatUsd(periodBucket.costUsd),
          `${periodBucket.turns} turns`,
          t.accent,
          t,
        ))
        .child(kpiCard(
          "TOKENS",
          formatTokens(periodBucket.totalTokens),
          `In ${formatTokens(periodBucket.inputTokens)} · Out ${formatTokens(periodBucket.outputTokens)}`,
          t.foreground,
          t,
        ))
        .child(kpiCard(
          "5H / BURN",
          `${formatUsd(scan?.burnRatePerHour ?? 0)}/h`,
          `5h: ${formatUsd(windowBucket.costUsd)} · Cache ${cachePct}%`,
          (scan?.burnRatePerHour ?? 0) > 5 ? t.blocked : t.done,
          t,
        )),
    )

    // Daily budget progress bar
    .child(
      v_flex().w_full().p(9).gap(6).rounded(8).bg(t.surface).border(1).border_color(t.border)
        .child(
          h_flex().w_full().items_center().justify_between()
            .child(
              div().text_size(10.5).font_semibold().text_color(t.foreground)
                .child(`Daily Budget Guard · ${formatUsd(budget.cost)} / $${budget.budget} (${budget.pct}%)`),
            )
            .child(
              h_flex().gap(6)
                .child(chipButton("usage-budget-cycle", `Limit: $${prefs.dailyBudgetUsd}`, t, onCycleBudget, {
                  tip: `Cycle daily budget preset (${BUDGET_PRESETS.map((v) => `$${v}`).join(", ")})`,
                }))
                .child(chipButton("usage-alert-toggle", prefs.alertEnabled ? "Alert: ON" : "Alert: OFF", t, onToggleAlert, {
                  active: prefs.alertEnabled,
                  tip: "Notify when today's spend exceeds your daily budget",
                })),
            ),
        )
        .child(
          h_flex().w_full().h(6).rounded(3).bg(t.background).overflow_hidden()
            .when(budgetFillPx > 0, (el) => el.child(div().h(6).w(budgetFillPx).rounded(3).bg(bColor))),
        ),
    )

    // 7-day bar chart
    .child(
      v_flex().w_full().p(10).gap(6).rounded(8).bg(t.background).border(1).border_color(t.border)
        .child(
          h_flex().w_full().items_center().justify_between()
            .child(div().text_size(10).font_semibold().text_color(t.muted).child("7-DAY SPEND TREND"))
            .child(div().text_size(9.5).text_color(t.dim).child(`7d total: ${formatUsd(scan?.periods?.last7d?.costUsd ?? 0)}`)),
        )
        .child(
          h_flex().w_full().h(74).gap(6).items_end()
            .children(
              bars.map((b) =>
                v_flex().id(`usage-day-${b.date}`).flex_1().h(74).justify_end().items_center().gap(3)
                  .tooltip(`${b.date}: ${formatUsd(b.costUsd)} (${formatTokens(b.totalTokens)} tok, ${b.turns} turns)`)
                  .child(div().text_size(8.5).text_color(b.costUsd > 0 ? t.muted : t.dim).child(b.costUsd > 0 ? formatUsd(b.costUsd) : ""))
                  .child(
                    div().w(24).h(b.heightPx).rounded(3)
                      .bg(b.isToday ? t.accent : b.costUsd > 0 ? t.working : t.border),
                  )
                  .child(div().text_size(9).font_medium().text_color(b.isToday ? t.foreground : t.dim).child(b.label)),
              ),
            ),
        ),
    )

    // Breakdown list (Models / Projects / Providers)
    .child(
      v_flex().w_full().flex_1().p(10).gap(6).rounded(8).bg(t.surface).border(1).border_color(t.border)
        .child(
          h_flex().w_full().items_center().justify_between()
            .child(
              h_flex().gap(5)
                .children(
                  BREAKDOWN_TABS.map((tab) =>
                    chipButton(`usage-tab-${tab.id}`, tab.label, t, () => onSelectBreakdown(tab.id), {
                      active: prefs.breakdownTab === tab.id,
                      tip: `Group spend by ${tab.label}`,
                    }),
                  ),
                ),
            )
            .child(
              div().text_size(9.5).text_color(t.dim)
                .child(`Cache read: ${formatTokens(periodBucket.cacheReadTokens)} · Think: ${formatTokens(periodBucket.thinkingTokens)}`),
            ),
        )
        .when(rows.length === 0, (el) =>
          el.child(
            v_flex().w_full().py(18).items_center().justify_center().gap(4)
              .child(div().text_size(11).text_color(t.muted).child("No usage recorded in this period."))
              .child(div().text_size(9.5).text_color(t.dim).child("Try switching to 7 Days or 30 Days above.")),
          ),
        )
        .when(rows.length > 0, (el) =>
          el.child(
            v_flex().w_full().gap(2)
              .children(rows.slice(0, 5).map((item, idx) => breakdownRow(idx, item, maxRowCost, prefs.breakdownTab, t))),
          ),
        ),
    )

    // Footer error / source info
    .when(Boolean(lastError), (el) =>
      el.child(div().text_size(9.5).text_color(t.blocked).child(`Scan warning: ${lastError}`)),
    );
}
