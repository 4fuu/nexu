// Closing names what will end and defaults to keeping it running (Rex's
// rule), unless Settings ▸ Interface ▸ Closing says otherwise: "Never"
// closes at once, "If a program is running" asks only when a pane that
// would close is not an idle shell at its prompt.

import * as A from "../rex/actions";
import { model, paneInfo, sessions } from "../rex/client";
import { layoutPanes } from "../rex/types";
import { settings } from "./settings";
import { confirmClose } from "./ui";

function busy(panes: number[]): boolean {
  return panes.some((id) => {
    const p = paneInfo(id);
    return !!p && !p.at_prompt;
  });
}

function ask(panes: number[], title: string, body: string, confirm: string, run: () => void) {
  const mode = settings().closeConfirm;
  if (mode === "never" || (mode === "ifRunning" && !busy(panes))) {
    run();
    return;
  }
  confirmClose.set({ title, body, confirm, run });
}

function programName(id: number): string {
  const p = paneInfo(id);
  return p?.name || p?.title || p?.program || "the program";
}

export function requestClosePane(pane: number) {
  ask([pane], "Close this pane?", `${programName(pane)} will end. Programs in other panes keep running.`, "Close Pane", () =>
    A.closePane(pane),
  );
}

export function requestCloseTab(tab: number) {
  const t = model()
    .sessions.flatMap((s) => s.tabs)
    .find((x) => x.id === tab);
  if (!t) return;
  const panes = layoutPanes(t.layout);
  const what = panes.length === 1 ? programName(panes[0]) : `${panes.length} programs`;
  ask(panes, "Close this tab?", `${what} will end.`, "Close Tab", () => A.closeTab(tab));
}

export function requestCloseSession(session: number) {
  const s = sessions().find((x) => x.id === session);
  if (!s) return;
  const panes = s.tabs.flatMap((t) => layoutPanes(t.layout));
  ask(
    panes,
    `Close the session “${s.name}”?`,
    `Its ${s.tabs.length === 1 ? "tab" : `${s.tabs.length} tabs`} and ${panes.length === 1 ? "program" : `${panes.length} programs`} will end.`,
    "Close Session",
    () => A.closeSession(session),
  );
}
