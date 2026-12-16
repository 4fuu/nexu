// The terminal's font when none is chosen: the best monospace each system
// ships (Cascadia Mono on Windows 11, SF Mono on macOS), then the classics.
// Fonts are not bundled: the terminal draws on a canvas, which on Windows
// only finds installed families, while text measuring also finds the app's
// registered ones, so a bundled family would measure as monospace and draw
// as a proportional fallback.

import { platform } from "nsh";

/** The default family list, best first. */
export const TERMINAL_FONTS: string[] =
  platform.os === "windows"
    ? ["Cascadia Mono", "Cascadia Code", "Consolas"]
    : platform.os === "macos"
      ? ["SF Mono", "Menlo"]
      : ["JetBrains Mono", "Cascadia Mono", "DejaVu Sans Mono", "Liberation Mono", "Noto Sans Mono"];

/** The name Settings shows for the default family. */
export const TERMINAL_FONT: string = TERMINAL_FONTS[0];

/** The terminal's family list: the person's font and fallbacks, then the
 * defaults, so a family that is not installed still draws monospaced (the
 * terminal takes the first installed monospaced family of the list). */
export function terminalFamilies(family: string, fallbacks: string[]): string {
  return [family, ...fallbacks, ...TERMINAL_FONTS].filter(Boolean).join(", ");
}
