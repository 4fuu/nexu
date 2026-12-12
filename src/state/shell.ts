// The shell new panes start (Settings ▸ Terminal ▸ Shell): "auto" for the
// platform's default, or one of the shells installed here (Nushell,
// PowerShell, …). The server keeps the choice, so the first pane of the
// next launch starts it too.

import { computed, effect } from "nsh";
import { Nex } from "nex-native";
import * as A from "../nex/actions";
import { status } from "../nex/client";
import { settings } from "./settings";

export interface ShellChoice {
  id: string;
  name: string;
  command: string[];
}

/** The shells found on this machine, read once. */
export const shellChoices = computed<ShellChoice[]>(() => {
  try {
    return JSON.parse(Nex.shells()) as ShellChoice[];
  } catch {
    return [];
  }
});

/** The command the setting names; `null` for the default (also when the
 * chosen shell is no longer installed). */
export function shellCommand(id: string): string[] | null {
  if (id === "auto") return null;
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
