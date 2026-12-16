// Settings ▸ Interface ▸ Interface style: Classic draws Rex's opaque
// chrome; Glass puts the window on the system's see-through material and
// floats the toolbar's controls and the popovers on glass:
//
// - macOS 26 and later: Liquid Glass (`glassEffect`) over a transparent
//   window.
// - Windows 11: the window's Acrylic backdrop (the desktop behind it,
//   blurred by the compositor), switched on and off as the style changes;
//   popovers blur what the window draws behind them (`backdropFilter`).
// - Elsewhere: the same tints over an opaque window.
//
// Colours stay theme tokens: glass only lowers their opacity.

import { computed, platform } from "nsh";
import { settings } from "../state/settings";

/** Whether the interface is Glass. */
export const glassOn = computed(() => settings().interfaceStyle === "glass");

const mac = platform.os === "macos";
const windows = platform.os === "windows";

/** How much of each surface's own colour stays over the glass. The system
 * glass of macOS carries its own frost; Acrylic is clearer, so Windows keeps
 * a little more of each colour. */
export const glassAlpha = {
  /** The window ground around the panes: a wash of the theme. */
  ground: mac ? 0.38 : 0.32,
  /** A pane's terminal ground: enough to keep text legible. */
  pane: mac ? 0.62 : 0.55,
  /** Popovers and dialogs over glass. Off macOS the window's own blur does
   * not reach the terminals' canvases under a popover, so their text would
   * show through crisp: the panel keeps nearly all of its colour there. */
  panel: mac ? 0.32 : 0.95,
  /** Popovers and dialogs in Classic: the window only just showing. */
  panelClassic: 0.97,
} as const;

/** `#rrggbb` (or `#rrggbbaa`) at opacity `a`; other forms come back as they are. */
export function translucent(c: string, a: number): string {
  const m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(c.trim());
  if (!m) return c;
  const v = parseInt(m[1], 16);
  const base = m[2] ? parseInt(m[2], 16) / 255 : 1;
  return `rgba(${(v >> 16) & 255}, ${(v >> 8) & 255}, ${v & 255}, ${+(base * a).toFixed(3)})`;
}

/** The main window's attributes. Whether a window can show what is behind
 * it is fixed when it opens (before the settings load), and the style can
 * change while it is open, so the window always can: transparent on macOS,
 * on Acrylic on Windows. Classic paints an opaque ground over it. */
export function windowMaterial(): { transparent: boolean; backdrop: "none" | "popover" } {
  return { transparent: mac, backdrop: windows ? "popover" : "none" };
}

/** The style of the window's ground under Glass: Liquid Glass tinted with
 * the chrome on macOS, a wash of the chrome over Acrylic on Windows. */
export function glassGround(chrome: string) {
  if (mac) {
    return {
      glassEffect: "regular" as const,
      glassTintColor: translucent(chrome, glassAlpha.ground),
      backgroundColor: "transparent",
    };
  }
  return { backgroundColor: translucent(chrome, glassAlpha.ground) };
}

/** The style of a control floating on glass: the material, a blur to fall
 * back to, and no fill of its own (a fill hides the glass). */
export function glassControl(interactive = true) {
  return {
    glassEffect: (interactive ? "regular interactive" : "regular") as "regular interactive" | "regular",
    backdropFilter: "blur(24px) saturate(1.6)",
  };
}

/** A popover's or dialog's frosted fill: what is behind it blurred, under a
 * wash of the panel colour (clearer under Glass than in Classic). */
export function frosted(panel: string) {
  const glass = glassOn();
  return {
    ...(glass ? { glassEffect: "regular" as const } : {}),
    backdropFilter: glass ? "blur(28px) saturate(1.7)" : "blur(24px) saturate(1.4)",
    backgroundColor: translucent(panel, glass ? glassAlpha.panel : glassAlpha.panelClassic),
  };
}

/** A capsule on glass (the active tab): Liquid Glass on macOS; elsewhere,
 * where a blur of the window's own ground shows nothing, a wash of its
 * Classic fill so it still reads as raised. */
export function glassPill(fill: string) {
  return mac ? glassControl(false) : { backgroundColor: translucent(fill, 0.55) };
}

/** A window of the app's own beside the main one (Settings): on Windows it
 * always opens on Mica Alt, which Classic paints over, since a window's
 * material is fixed when it opens and the style can change while it is
 * open; on macOS it is transparent for the same reason. */
export function secondaryWindowMaterial(): { transparent: boolean; backdrop: "none" | "sidebar" } {
  return { transparent: mac, backdrop: windows ? "sidebar" : "none" };
}

/** The ground of a surface of a secondary window under Glass: the
 * material shows through a wash of `fill` (Liquid Glass on macOS). */
export function glassSurface(fill: string, alpha: number) {
  if (mac) return { glassEffect: "regular" as const, glassTintColor: translucent(fill, alpha), backgroundColor: "transparent" };
  return { backgroundColor: translucent(fill, alpha) };
}
