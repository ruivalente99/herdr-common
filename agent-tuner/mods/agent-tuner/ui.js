import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { PROVIDER_ORDER, PROVIDER_PROFILES } from "./providers.js";

function chipButton(id, label, t, onClick, { active = false, accent = false, tip = label } = {}) {
  const border = active ? t.accent : accent ? t.working : t.border;
  const fg = active ? t.accent : accent ? t.working : t.foreground;
  const bg = active ? t.selected : t.raised;
  return div().id(id).h(25).px(9).rounded(6)
    .bg(bg).border(1).border_color(border).text_color(fg)
    .flex().items_center().justify_center().text_size(10.5).font_medium()
    .cursor_pointer().role("button").tooltip(tip)
    .hover((el) => el.bg(t.hover))
    .on_click(onClick)
    .child(label);
}

function optionCard(id, title, sub, active, t, onClick, tip) {
  return v_flex().id(id).flex_1().py(8).px(8).gap(2).rounded(8)
    .bg(active ? t.selected : t.raised)
    .border(1).border_color(active ? t.accent : t.border)
    .items_center().justify_center().cursor_pointer().role("button")
    .tooltip(tip ?? `${title}${sub ? ` · ${sub}` : ""}`)
    .hover((el) => el.bg(t.hover))
    .on_click(onClick)
    .child(div().text_size(11).font_semibold().text_color(active ? t.accent : t.foreground).child(title))
    .when(Boolean(sub), (el) =>
      el.child(div().text_size(9).text_color(t.muted).child(sub)),
    );
}

/**
 * Compact status-bar pill when mounted with `{ compact: true }`.
 */
export function compactTunerView({ profile, liveInfo, primaryAgent, t, onOpen }) {
  const modelLabel = liveInfo?.model ?? profile.short;
  const effortLabel = liveInfo?.effort ? `· ${liveInfo.effort}` : "";

  return h_flex().id("agent-tuner-compact-pill").h(22).px(8).gap(6).rounded(6)
    .items_center().cursor_pointer().role("button")
    .bg(t.raised).border(1).border_color(primaryAgent ? t.border : t.dim)
    .tooltip(`Agent Tuner · ${profile.label}${liveInfo?.model ? ` (${liveInfo.model})` : ""}`)
    .hover((el) => el.bg(t.hover))
    .on_click(onOpen)
    .child(svg("mods/agent-tuner/icon.svg").size(12).flex_none().text_color(t.accent))
    .child(div().text_size(10.5).font_medium().text_color(t.foreground).child(modelLabel))
    .when(Boolean(effortLabel), (el) =>
      el.child(div().text_size(9.5).text_color(t.muted).child(effortLabel)),
    );
}

/**
 * Full Agent Tuner floating window (Model, Effort, Presets & Quick Commands).
 */
export function fullTunerView({
  t,
  profile,
  detectedKey,
  prefs,
  primaryAgent,
  targetCount,
  liveInfo,
  lastAction,
  canClose,
  onClose,
  onSelectProvider,
  onToggleScope,
  onApplyPreset,
  onSelectModel,
  onSelectEffort,
  onQuickAction,
}) {
  const activeModelLow = String(liveInfo?.model ?? "").toLowerCase();
  const activeEffortLow = String(liveInfo?.effort ?? "").toLowerCase();

  return v_flex().size_full().p(14).gap(11).bg(t.chrome).text_color(t.foreground)
    // Header
    .child(
      h_flex().w_full().items_center().justify_between().gap(8)
        .child(
          h_flex().gap(8).items_center()
            .child(svg("mods/agent-tuner/icon.svg").size(18).flex_none().text_color(t.accent))
            .child(
              v_flex().gap(1)
                .child(div().text_size(13.5).font_semibold().text_color(t.foreground).child("Agent Tuner"))
                .child(
                  div().text_size(10).text_color(t.muted)
                    .child(primaryAgent
                      ? `${primaryAgent.space_name || "Workspace"} · ${profile.label}${liveInfo?.model ? ` · ${liveInfo.model}` : ""}`
                      : "No active agent detected"),
                ),
            ),
        )
        .child(
          h_flex().gap(6).items_center()
            .child(chipButton(
              "tuner-scope",
              prefs.scope === "space" ? `Space (${targetCount})` : "Focused (1)",
              t,
              onToggleScope,
              {
                active: prefs.scope === "space",
                tip: "Apply changes to focused agent only, or all agents of this provider in the active Space",
              },
            ))
            .when(canClose, (el) =>
              el.child(chipButton("tuner-close", "✕", t, onClose, { tip: "Close Agent Tuner window" })),
            ),
        ),
    )

    // Provider tabs (Auto-detected + manual override)
    .child(
      h_flex().w_full().gap(5).items_center()
        .children(
          PROVIDER_ORDER.map((key) => {
            const p = PROVIDER_PROFILES[key];
            const isSelected = profile.key === key;
            const isAuto = !prefs.overrideProvider && detectedKey === key;
            return chipButton(
              `tuner-prov-${key}`,
              isAuto ? `${p.short} •` : p.short,
              t,
              () => onSelectProvider(key === detectedKey ? null : key),
              {
                active: isSelected,
                tip: `Switch controls to ${p.label}${key === detectedKey ? " (auto-detected)" : ""}`,
              },
            );
          }),
        ),
    )

    // 1-Click Presets
    .child(
      v_flex().w_full().p(10).gap(7).rounded(9).bg(t.surface).border(1).border_color(t.border)
        .child(
          h_flex().w_full().items_center().justify_between()
            .child(div().text_size(10).font_semibold().text_color(t.muted).child("1-CLICK PRESETS"))
            .child(div().text_size(9.5).text_color(t.dim).child("Model + Effort combo")),
        )
        .child(
          h_flex().w_full().gap(7)
            .children(
              profile.presets.map((preset) =>
                optionCard(
                  `tuner-preset-${preset.id}`,
                  preset.label,
                  preset.sub,
                  false,
                  t,
                  () => onApplyPreset(preset),
                  `Apply ${preset.label} (${preset.sub})`,
                ),
              ),
            ),
        ),
    )

    // Model selector
    .child(
      v_flex().w_full().p(10).gap(7).rounded(9).bg(t.surface).border(1).border_color(t.border)
        .child(
          h_flex().w_full().items_center().justify_between()
            .child(div().text_size(10).font_semibold().text_color(t.muted).child("MODEL"))
            .when(Boolean(liveInfo?.model), (el) =>
              el.child(div().text_size(9.5).text_color(t.accent).child(`Current: ${liveInfo.model}`)),
            ),
        )
        .child(
          h_flex().w_full().gap(7)
            .children(
              profile.models.map((m) =>
                optionCard(
                  `tuner-model-${m.id}`,
                  m.label,
                  m.sub,
                  Boolean(activeModelLow && m.id !== "picker" && activeModelLow.includes(m.id.toLowerCase())),
                  t,
                  () => onSelectModel(m),
                  m.command ?? m.key ?? m.label,
                ),
              ),
            ),
        ),
    )

    // Effort / Thinking selector (shown for providers supporting effort levels)
    .when(profile.efforts.length > 0, (el) =>
      el.child(
        v_flex().w_full().p(10).gap(7).rounded(9).bg(t.surface).border(1).border_color(t.border)
          .child(
            h_flex().w_full().items_center().justify_between()
              .child(div().text_size(10).font_semibold().text_color(t.muted).child("EFFORT / THINKING"))
              .when(Boolean(liveInfo?.effort), (inner) =>
                inner.child(div().text_size(9.5).text_color(t.accent).child(`Current: ${liveInfo.effort}`)),
              ),
          )
          .child(
            h_flex().w_full().gap(7)
              .children(
                profile.efforts.map((ef) =>
                  optionCard(
                    `tuner-effort-${ef.id}`,
                    ef.label,
                    null,
                    Boolean(activeEffortLow && activeEffortLow === ef.id),
                    t,
                    () => onSelectEffort(ef),
                    ef.command ?? ef.key ?? ef.label,
                  ),
                ),
              ),
          ),
      ),
    )

    // Session Quick Commands
    .child(
      v_flex().w_full().p(10).gap(7).rounded(9).bg(t.surface).border(1).border_color(t.border)
        .child(div().text_size(10).font_semibold().text_color(t.muted).child("SESSION CONTROLS"))
        .child(
          h_flex().w_full().gap(6)
            .children(
              profile.actions.map((act) =>
                chipButton(`tuner-act-${act.id}`, act.label, t, () => onQuickAction(act), {
                  tip: act.tip,
                }),
              ),
            ),
        ),
    )

    // Footer status
    .child(
      h_flex().w_full().px(10).py(7).rounded(8).bg(t.background).border(1).border_color(t.border)
        .items_center().justify_between()
        .child(
          div().text_size(10).text_color(lastAction ? t.done : t.dim)
            .child(lastAction ?? "Tip: OpenDeck keys/dials can trigger presets directly"),
        )
        .child(div().text_size(9.5).text_color(t.dim).child("Ctrl+Shift+M")),
    );
}
