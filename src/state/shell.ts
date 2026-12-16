// The shell new panes start, on Windows (Settings ▸ Terminal ▸ Shell, the
// palette's Choose Default Shell…): "auto" for PowerShell, or one of the
// shells installed here (PowerShell 7, Windows PowerShell, Nushell, Command
// Prompt). A tab can also start another one (New Tab with Shell…, the
// toolbar's ⌄ beside +). macOS and Linux always start the login shell.
// The server keeps the choice, so the first pane of the next launch starts
// it too.

import { computed, effect, platform } from "nsh";
import { Nex } from "nex-native";
import * as A from "../nex/actions";
import { status } from "../nex/client";
import { settings } from "./settings";

export interface ShellChoice {
  id: string;
  name: string;
  command: string[];
}

/** Whether shells can be chosen here: Windows only. */
export const shellsChoosable = platform.os === "windows";

/** The shells found on this machine, read once (none off Windows). */
export const shellChoices = computed<ShellChoice[]>(() => {
  if (!shellsChoosable) return [];
  try {
    return JSON.parse(Nex.shells()) as ShellChoice[];
  } catch {
    return [];
  }
});

/** The command the setting names; `null` for the default (also when the
 * chosen shell is no longer installed). */
export function shellCommand(id: string): string[] | null {
  if (!shellsChoosable || id === "auto") return null;
  return shellChoices().find((s) => s.id === id)?.command ?? null;
}

/** Tells the server the chosen shell whenever it or the connection changes. */
export function startShellSync() {
  effect(() => {
    const s = status();
    if (s.state !== "connected") return;
    void s.generation;
    void A.setShell(shellCommand(settings().shell));
  });
}

/** The default shell's name, as menus show it ("PowerShell"). */
export function defaultShellName(): string {
  const id = settings().shell;
  if (id !== "auto") {
    const c = shellChoices().find((x) => x.id === id);
    if (c) return c.name;
  }
  return shellChoices()[0]?.name ?? "PowerShell";
}

/** Opens a tab in the current session running shell `id`. */
export function newTabWithShell(id: string) {
  const c = shellChoices().find((x) => x.id === id);
  if (c) void A.newTab({ command: c.command });
}
