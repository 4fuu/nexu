// Settings ▸ Interface ▸ Interface style: Classic draws Rex's opaque
// chrome; Glass puts the window on the system material (its blur of the
// desktop), lets the terminals' ground show it through, and floats the
// toolbar's controls and the popovers on Liquid Glass (macOS 26 and later;
// a backdrop blur elsewhere). Colours stay theme tokens: glass only lowers
// their opacity.

import { computed } from "nsh";
import { settings } from "../state/settings";

/** Whether the interface is Glass. */
export const glassOn = computed(() => settings().interfaceStyle === "glass");

/** How much of each surface's own colour stays over the glass. */
export const glassAlpha = {
  /** The window ground around the panes: a wash of the theme. */
  ground: 0.8,
  /** A pane's terminal ground: enough to keep text legible. */
  pane: 0.96,
  /** Popovers over Liquid Glass. */
  panel: 0.72,
  /** The selected tab: a lighter pill inside the tab strip's glass. */
  tab: 0.55,
} as const;

/** `#rrggbb` (or `#rrggbbaa`) at opacity `a`; other forms come back as they are. */
export function translucent(c: string, a: number): string {
  const m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(c.trim());
  if (!m) return c;
  const v = parseInt(m[1], 16);
  const base = m[2] ? parseInt(m[2], 16) / 255 : 1;
  return `rgba(${(v >> 16) & 255}, ${(v >> 8) & 255}, ${v & 255}, ${+(base * a).toFixed(3)})`;
}

/** The style of a control floating on Liquid Glass: the material, a blur
 * to fall back to, and no fill of its own (a fill hides the glass). */
export function glassControl(interactive = true) {
  return {
    glassEffect: (interactive ? "regular interactive" : "regular") as "regular interactive" | "regular",
    backdropFilter: "blur(20px) saturate(1.6)",
  };
}
