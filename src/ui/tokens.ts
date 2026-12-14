// Rex's design tokens. Colours are semantic theme tokens (theme.json, read
// with `token()` or `bg-*` / `text-*` / `border-*` classes, tinted at run
// time by the terminal theme); everything else is here: radii, spacing,
// sizes, type and motion, all measured from Rex's own screens (1 pt = 1
// screenshot pixel). Features never use raw values: they use these and the
// `ui` components built on them.

import { token, type Tokens } from "nsh";
import { settings } from "../state/settings";

/** Every colour role the app draws with (theme.json). */
export type ColorToken = keyof Tokens;

/** A colour token's value now (reactive). */
export function color(name: ColorToken): string {
  return token(name) as string;
}

export const radius = {
  /** Text fields, keycaps, swatches. */
  field: 6,
  /** Popover and sidebar rows, search fields. */
  row: 8,
  /** Settings cards, tiles. */
  card: 10,
  /** Panes (Comfortable). */
  pane: 8,
  /** Popovers: palette, switcher, activity, find. */
  panel: 12,
  /** Sheets. */
  sheet: 16,
  /** Capsules: buttons, tabs, toggles, segmented controls. */
  full: 999,
} as const;

/** Rex's spacing scale. */
export const space = { 0: 0, 0.5: 2, 1: 4, 1.5: 6, 2: 8, 2.5: 10, 3: 12, 3.5: 14, 4: 16, 5: 20, 6: 24, 7: 28 } as const;

export const size = {
  toolbar: 46,
  tab: 30,
  tabWidth: 240,
  paneHeader: 32,
  paneInset: 8,
  panelRow: 28,
  panelField: 30,
  panelPadding: 6,
  paletteWidth: 331,
  paletteTop: 75,
  switcherWidth: 212,
  activityWidth: 301,
  activityRow: 44,
  formRow: 39,
  formRowTall: 46,
  sidebarRow: 32,
  sidebarWidth: 214,
  settingsContent: 560,
  toggle: { w: 36, h: 20, knob: 16 },
  segmented: 28,
  button: 24,
  buttonLarge: 30,
  textField: 24,
  shortcutChip: { w: 160, h: 24 },
  icon: { sm: 12, md: 14, lg: 16 },
} as const;

/** Type scale (system font; terminal text uses the terminal font). */
export const type = {
  caption: "text-[11px]",
  footnote: "text-[11px] text-fg-muted",
  body: "text-[13px]",
  bodyStrong: "text-[13px] font-semibold",
  label: "text-[12px]",
  title: "text-[15px] font-bold",
  sheetTitle: "text-[17px] font-bold",
  hero: "text-[26px] font-bold",
  mono: "font-mono text-[12px]",
} as const;

/** Motion: durations in ms and easings, scaled by Settings ▸ Interface ▸
 * Animation (Snappy, Natural, Off). Terminal content never animates. */
export const motion = {
  /** Hover washes, pressed fills. */
  hover: 120,
  /** Popovers appearing, rows sliding. */
  popover: 160,
  /** Sheets and dialogs. */
  sheet: 220,
  /** Toasts sliding in. */
  toast: 240,
  easeOut: "cubic-bezier(0.2, 0.8, 0.2, 1)",
  easeInOut: "cubic-bezier(0.4, 0, 0.2, 1)",
  spring: "spring(620, 36)",
} as const;

/** A duration as the person's animation style has it. */
export function duration(ms: number): number {
  const s = settings().animationStyle;
  if (s === "off") return 0;
  return s === "natural" ? Math.round(ms * 1.6) : ms;
}

/** Transition style for colour changes (hover, press, selection). */
export function colorTransition() {
  return { transitionProperty: "colors", transitionDuration: duration(motion.hover), transitionTimingFunction: motion.easeOut } as const;
}

/** Transition style for a popup's entrance (opacity and a small scale). */
export function popTransition() {
  return {
    transitionProperty: "opacity, transform",
    transitionDuration: duration(motion.popover),
    transitionTimingFunction: settings().animationStyle === "natural" ? motion.spring : motion.easeOut,
  } as const;
}

/** The popover shadow. */
export const shadow = {
  panel: "0 12px 32px rgba(0,0,0,0.45), 0 2px 6px rgba(0,0,0,0.3)",
  toast: "0 8px 24px rgba(0,0,0,0.4)",
  /** Under Liquid Glass: soft, so the glass edge does the separating. */
  glass: "0 10px 30px rgba(0,0,0,0.18), 0 1px 3px rgba(0,0,0,0.12)",
  knob: "0 1px 2px rgba(0,0,0,0.35)",
} as const;
