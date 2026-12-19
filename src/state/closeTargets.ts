// Which tabs a "Close Other Tabs" request may still close: the request is
// bound to the session and keep tab it started with, and every tab is checked
// against that session again when it is about to close.

import type { SessionInfo } from "../nex/types";

export function tabInSession(sessions: readonly SessionInfo[], session: number, tab: number) {
  return sessions.find((s) => s.id === session)?.tabs.find((t) => t.id === tab);
}

export function otherTabsInSession(sessions: readonly SessionInfo[], session: number, keep: number): number[] {
  if (!tabInSession(sessions, session, keep)) return [];
  return sessions.find((s) => s.id === session)!.tabs.filter((t) => t.id !== keep).map((t) => t.id);
}
