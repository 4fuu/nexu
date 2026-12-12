// Tile art: miniatures drawn inside `Tile`s to show what a choice looks
// like (a window in a colour scheme, a terminal theme, a pane style, an
// animation style). Settings ▸ Interface and ▸ Themes draw the same kinds
// of tiles; onboarding's Appearance step draws these.

import { Text, View } from "nsh";
import type { ColorScheme, PaneStyle, AnimationStyle } from "../state/settings";
import type { TerminalTheme } from "../state/themes";

function traffic() {
  return (
    <View class="flex-row gap-0.5">
      <View class="w-1 h-1 rounded-full bg-status-error" />
      <View class="w-1 h-1 rounded-full bg-status-blocked" />
      <View class="w-1 h-1 rounded-full bg-chart-2" />
    </View>
  );
}

/** A mini window in a colour scheme: Auto is half light, half dark. */
export function SchemeArt(props: { scheme: ColorScheme }) {
  const half = (dark: boolean) => (
    <View class={`flex-1 p-1.5 gap-1 ${dark ? "bg-chrome" : "bg-card"}`}>
      {traffic()}
      <View class={`flex-1 rounded-[3px] border ${dark ? "border-pane-border bg-pane" : "border-preview-border"}`} />
    </View>
  );
  return (
    <View class="flex-1 flex-row bg-toolbar-pressed p-2">
      {props.scheme === "auto" ? (
        <>
          {half(false)}
          {half(true)}
        </>
      ) : (
        half(props.scheme === "dark")
      )}
    </View>
  );
}

/** A mini window with two panes: Comfortable insets rounded panes from
 * the chrome; Compact draws them edge to edge with a hairline. */
export function PaneStyleArt(props: { style: PaneStyle }) {
  const compact = () => props.style === "compact";
  return (
    <View class="flex-1 bg-toolbar-pressed p-2">
      <View class="flex-1 rounded-[4px] bg-chrome border border-chrome-border p-1 gap-1">
        {traffic()}
        <View class={`flex-1 flex-row ${compact() ? "gap-px bg-pane-border" : "gap-1"}`}>
          <View class={`flex-1 bg-pane ${compact() ? "" : "rounded-[3px] border border-pane-border"}`} />
          <View class={`flex-1 bg-pane ${compact() ? "" : "rounded-[3px] border border-pane-border"}`} />
        </View>
      </View>
    </View>
  );
}

/** A pane sliding in: Snappy leaves a short trail, Natural a long soft one,
 * Off none. */
export function AnimationArt(props: { style: AnimationStyle }) {
  const trail = () => (props.style === "off" ? [] : props.style === "natural" ? [0.15, 0.3, 0.5] : [0.35]);
  return (
    <View class="flex-1 bg-toolbar-pressed p-2">
      <View class="flex-1 rounded-[4px] bg-chrome border border-chrome-border p-1 gap-1">
        {traffic()}
        <View class="flex-1 flex-row items-stretch gap-1 justify-end">
          {trail().map((o) => (
            <View class="w-2 rounded-[2px] bg-status-working" style={{ opacity: o }} />
          ))}
          <View class="w-8 rounded-[3px] bg-pane border border-pane-border-active" />
        </View>
      </View>
    </View>
  );
}

/** A terminal theme in its own colours (they are data, not chrome): "Aa",
 * a "~/" chip, the cursor and the eight standard ANSI colours. */
export function ThemeArt(props: { theme: TerminalTheme }) {
  const t = () => props.theme;
  return (
    <View class="flex-1 p-2 justify-between" style={{ backgroundColor: t().background }}>
      <View class="flex-row items-center gap-2">
        <Text class="text-[17px]" style={{ color: t().foreground }}>
          Aa
        </Text>
        <View class="h-5 px-1.5 rounded-[4px] justify-center" style={{ backgroundColor: t().foreground }}>
          <Text class="font-mono text-[11px] font-bold" style={{ color: t().background }}>
            ~/
          </Text>
        </View>
        <View class="w-2.5 h-5 rounded-[2px]" style={{ backgroundColor: t().cursor }} />
      </View>
      <View class="flex-row">
        {t()
          .ansi.slice(0, 8)
          .map((c, i) => (
            <View class="w-3 h-3 rounded-full" style={{ backgroundColor: c, marginLeft: i === 0 ? 0 : -1, borderWidth: 1, borderColor: t().background }} />
          ))}
      </View>
    </View>
  );
}
