// Tile art: miniatures drawn inside `Tile`s to show what a choice looks
// like (a window in a colour scheme, a terminal theme, a pane style, an
// animation style). Settings ▸ Interface and ▸ Themes draw the same kinds
// of tiles; onboarding's Appearance step draws these.

import { Text, View } from "nsh";
import type { ColorScheme, InterfaceStyle, PaneStyle, AnimationStyle } from "../state/settings";
import { glassControl } from "./glass";
import type { TerminalTheme } from "../state/themes";
import { color } from "./tokens";

function traffic() {
  return (
    <View class="flex-row gap-0.5">
      <View class="w-1 h-1 rounded-full bg-status-error" />
      <View class="w-1 h-1 rounded-full bg-status-blocked" />
      <View class="w-1 h-1 rounded-full bg-chart-2" />
    </View>
  );
}

/** Rex's blue wallpaper behind the appearance tiles' mini windows: a deep
 * navy field crossed by two lighter diagonal bands. */
function wallpaper() {
  const [deep, mid, hi] = [color("art-wallpaper"), color("art-wallpaper-mid"), color("art-wallpaper-hi")];
  return {
    backgroundColor: deep,
    backgroundImage: [
      `linear-gradient(118deg, transparent 0%, transparent 46%, ${hi} 46%, ${mid} 70%, transparent 70%)`,
      `linear-gradient(62deg, transparent 0%, transparent 30%, ${mid} 30%, ${deep} 58%, transparent 58%)`,
      `linear-gradient(160deg, ${mid} 0%, ${deep} 100%)`,
    ].join(", "),
  };
}

/** A mini window (44 × 40 pt): traffic lights, a wide pane over two. */
function MiniWindow(props: { dark: boolean }) {
  const d = () => props.dark;
  const pane = () => `rounded-[3px] border ${d() ? "bg-art-pane-dark border-art-pane-dark-border" : "bg-art-pane-light border-art-pane-light-border"}`;
  return (
    <View
      class={`w-[44px] h-[40px] rounded-[6px] p-[3px] gap-[2px] border border-art-window-edge ${d() ? "bg-art-window-dark" : "bg-art-window-light"}`}
    >
      <View class="flex-row gap-[1.5px] pl-px">
        <View class="w-[3px] h-[3px] rounded-full bg-status-error" />
        <View class="w-[3px] h-[3px] rounded-full bg-status-blocked" />
        <View class="w-[3px] h-[3px] rounded-full bg-chart-2" />
      </View>
      <View class={`h-[13px] ${pane()}`} />
      <View class="flex-1 flex-row gap-[2px]">
        <View class={`flex-1 ${pane()}`} />
        <View class={`flex-1 ${pane()}`} />
      </View>
    </View>
  );
}

/** A mini window in a colour scheme on Rex's wallpaper: Light is a light
 * window, Dark a dark one, Auto light on the left and dark on the right. */
export function SchemeArt(props: { scheme: ColorScheme }) {
  return (
    <View class="flex-1 items-center justify-center" style={wallpaper()}>
      {props.scheme === "auto" ? (
        <View class="w-[44px] h-[40px]">
          <MiniWindow dark />
          <View class="absolute left-0 top-0 bottom-0 w-[22px] overflow-hidden">
            <MiniWindow dark={false} />
          </View>
        </View>
      ) : (
        <MiniWindow dark={props.scheme === "dark"} />
      )}
    </View>
  );
}

/** Rex's Interface style tiles: Classic a solid dark disc, Glass a disc
 * of Liquid Glass (a blur where the system has none), on the wallpaper. */
export function InterfaceStyleArt(props: { style: InterfaceStyle }) {
  return (
    <View class="flex-1 items-center justify-center" style={wallpaper()}>
      {props.style === "classic" ? (
        <View class="w-[40px] h-[40px] rounded-full bg-art-window-dark border border-art-window-edge" />
      ) : (
        <View class="w-[40px] h-[40px] rounded-full border border-glass-highlight" style={glassControl(false)} />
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
 * a "~/" chip in the theme's selection colour (`inverse`: the foreground,
 * as the default themes show it), the cursor as a rounded bar, and the
 * eight standard ANSI colours as an overlapping chain. */
export function ThemeArt(props: { theme: TerminalTheme; inverse?: boolean }) {
  const t = () => props.theme;
  return (
    <View class="flex-1 pt-2.5 pb-2 px-3 justify-between" style={{ backgroundColor: t().background }}>
      <View class="flex-row items-center pr-1">
        <Text class="text-[19px] flex-1" style={{ color: t().foreground }}>
          Aa
        </Text>
        <View class="h-[22px] w-6 rounded-[4px] items-center justify-center" style={{ backgroundColor: props.inverse ? t().foreground : t().selection }}>
          <Text class="text-[14px] font-medium" style={{ color: props.inverse ? t().background : t().foreground, opacity: props.inverse ? 1 : 0.72 }}>
            ~/
          </Text>
        </View>
        <View class="ml-1.5 w-3 h-[22px] rounded-[4px] items-center justify-end pb-[3px]" style={{ backgroundColor: t().cursor }}>
          <View class="w-1.5 h-[1.5px] rounded-full" style={{ backgroundColor: t().cursorText, opacity: 0.8 }} />
        </View>
      </View>
      <View class="flex-row">
        {t()
          .ansi.slice(0, 8)
          .map((c, i) => (
            <View class="w-[14px] h-[14px] rounded-full" style={{ backgroundColor: c, marginLeft: i === 0 ? 0 : -2, borderWidth: 1, borderColor: t().background }} />
          ))}
      </View>
    </View>
  );
}
