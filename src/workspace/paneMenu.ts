// The terminal query behind a pane menu, shared by the native and drawn
// menus: the menu's rows must be final when it opens, and a newer menu
// request in the same window or the pane going away drops a late result.

import type { NexTerminalRef } from "nex-native";
import { beginWindowMenuRequest, windowMenuRequestCurrent } from "../ui/menu";

export interface PaneMenuQuery {
  hasSelection: boolean;
  tracksMouse: boolean;
}

type MenuTerminal = Pick<NexTerminalRef, "hasSelection" | "tracksMouse">;

async function queryPaneMenu(ref: MenuTerminal | undefined, fallbackSelection: boolean): Promise<PaneMenuQuery> {
  if (!ref) return { hasSelection: fallbackSelection, tracksMouse: false };
  try {
    const [hasSelection, tracksMouse] = await Promise.all([ref.hasSelection(), ref.tracksMouse()]);
    return { hasSelection: !!hasSelection, tracksMouse: !!tracksMouse };
  } catch {
    return { hasSelection: fallbackSelection, tracksMouse: false };
  }
}

/** Registers a menu request in `windowId`, queries the terminal, and calls
 * `open` only if no newer menu request in that window and `current()` still
 * hold when the query settles. */
export async function openPaneMenuRequest(
  windowId: string,
  ref: MenuTerminal | undefined,
  fallbackSelection: boolean,
  current: () => boolean,
  open: (state: PaneMenuQuery) => void,
): Promise<void> {
  const request = beginWindowMenuRequest(windowId);
  const state = await queryPaneMenu(ref, fallbackSelection);
  if (!current() || !windowMenuRequestCurrent(windowId, request)) return;
  open(state);
}
