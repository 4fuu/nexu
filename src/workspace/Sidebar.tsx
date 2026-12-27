// The sidebar (View ▸ Toggle Sidebar), shown by default, as Rex lays it
// out: the window's full height down its left edge on the window's own
// ground, its title bar on top (the sidebar toggle, then Activity, the
// Command Palette and New Tab), then every session: its name as a small
// muted label and its tabs as rows under it (the program's tile, the tab's
// title and where it is), the selected tab lit with its Close. At the
// bottom, Settings and New Session. With the sidebar open the tabs live
// here: there is no toolbar above the panes, which start at the window's
// top.

import { cleanup, computed, LayoutAnimation, platform, reduceMotion, Scroll, signal, Text, View, type ViewRef } from "nsh";
import { registerTabTarget, tabDropKey } from "../state/paneDrag";
import { TitleBar } from "nsh/base";
import { currentWindow, Menu } from "nsh/desktop";
import * as A from "../nex/actions";
import { canMoveToSession, currentSessionId, currentTab, paneInfo, sessions } from "../nex/client";
import type { SessionInfo, TabInfo } from "../nex/types";
import { requestCloseSession, requestCloseTab } from "../state/closing";
import { bindingsOf, commandsById, openSettings } from "../state/commands";
import { dragTabLeave, dragTabOver, dropTab, grabTab, isDraggedTab, lifted, measureTabsBar, registerTabsBar, sessionShiftStyle, tabGrab, tabShiftStyle, type TabPlace } from "../state/tabDrag";
import { setSetting, settings } from "../state/settings";
import { shellChoices } from "../state/shell";
import { focusTerminalIfFree, openPalette, overlay, ownWindowControls, terminalFocused, windowMaximized } from "../state/ui";
import { beginWindowMenuRequest, color, colorTransition, closeWindowMenuFor, drawnMenus, duration, glassOn, IconButton, MenuItem, MenuSeparator, motion, openMeasuredWindowMenu, openWindowMenu, popupMenuWidth, selectedGlass, sidebarBevel, translucent, WindowControls, shortcutLabel, StatusDot, TabIconStack, Tip } from "../ui";
import { tabActivity, tabTitle, tabTitleParts, tabTooltip } from "./titles";
import { TitleLabel } from "./TitleLabel";
import { NewTabShellControl } from "./ShellMenu";
import { MoveToSessionSubmenu, moveToSessionItem, selectedEdge } from "./tabMove";

/** The sidebar's default width, and how narrow and wide its edge drags it. */
export const SIDEBAR_WIDTH = 260;
const MIN_WIDTH = 180;
const MAX_WIDTH = 420;
const clampWidth = (w: number) => Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, w)));

/** While the edge is dragged, the width it is at (saved when let go). */
const liveWidth = signal<number | null>(null);
let resizing: { x: number; width: number } | null = null;

/** Which side the sidebar is on (Toolbar layout ▸ Left or Right). */
export const sidebarSide = computed<"left" | "right">(() => (settings().toolbarLayout === "right" ? "right" : "left"));

/** Whether the sidebar is shown: a sidebar layout, and not hidden. */
export const sidebarOpen = computed(() => {
  const l = settings().toolbarLayout;
  return (l === "left" || l === "right") && settings().sidebarVisible;
});

/** How the pointer's travel widens the sidebar: rightward on the left,
 * leftward on the right. */
const widening = (dx: number) => (sidebarSide() === "right" ? -dx : dx);

/** Hidden in a bar layout, the sidebar keeps its content until the slide out
 * ends; then it is unmounted so no hidden controls remain in the tree. */
const closingSidebar = signal(false);
let hideContentTimer: ReturnType<typeof setTimeout> | null = null;
let hideContentGeneration = 0;

/** How long the sidebar's slide lasts: none with animation off or reduced motion. */
function slideDuration(): number {
  return reduceMotion() ? 0 : duration(motion.sheet);
}

/** Slides the next layout change: the sidebar's width, the panes beside it and
 * newly mounted content move together from the frames on screen. */
function slideSidebar(ms: number): void {
  if (ms > 0) {
    LayoutAnimation.configureNext({
      duration: ms,
      create: { type: "easeInEaseOut", property: "opacity", duration: ms },
      update: { type: "easeInEaseOut", duration: ms },
    });
  }
}

function cancelHideContent(): void {
  hideContentGeneration++;
  if (hideContentTimer != null) {
    clearTimeout(hideContentTimer);
    hideContentTimer = null;
  }
  if (closingSidebar()) closingSidebar.set(false);
}

function holdContentForClose(ms: number): void {
  cancelHideContent();
  if (ms <= 0 || !sidebarOpen()) return;
  closingSidebar.set(true);
  const generation = hideContentGeneration;
  hideContentTimer = setTimeout(() => {
    if (generation !== hideContentGeneration) return;
    hideContentTimer = null;
    if (closingSidebar()) closingSidebar.set(false);
  }, ms + 40);
}

/** Shows or hides the sidebar, sliding. Shown from a bar layout (Above or
 * Below), it comes in on the left. */
export function setSidebarVisible(visible: boolean): void {
  const s = settings();
  if (visible) {
    const bar = s.toolbarLayout === "above" || s.toolbarLayout === "below";
    if (!bar && s.sidebarVisible) return;
    const ms = slideDuration();
    cancelHideContent();
    slideSidebar(ms);
    if (bar) setSetting("toolbarLayout", "left");
    if (!s.sidebarVisible) setSetting("sidebarVisible", true);
    return;
  }
  if (!s.sidebarVisible) return;
  if (sidebarOpen()) {
    const ms = slideDuration();
    holdContentForClose(ms);
    slideSidebar(ms);
  }
  setSetting("sidebarVisible", false);
}

/** Moves the sidebar's tabs above the panes, sliding. */
export function moveTabsAbove(): void {
  if (!sidebarOpen()) return;
  const ms = slideDuration();
  holdContentForClose(ms);
  slideSidebar(ms);
  setSetting("toolbarLayout", "above");
}

/** The sidebar's width now. */
export const sidebarWidth = computed(() => liveWidth() ?? clampWidth(settings().sidebarWidth ?? SIDEBAR_WIDTH));

/** The pointer moved over the window: follows it while the edge is dragged. */
export function sidebarResizeMove(e: any): void {
  const x = e?.pagePosition?.x;
  if (!resizing || x == null) return;
  liveWidth.set(clampWidth(resizing.width + widening(x - resizing.x)));
}

/** The button was let go: the width is kept. */
export function sidebarResizeEnd(): void {
  if (!resizing) return;
  resizing = null;
  const w = liveWidth();
  liveWidth.set(null);
  if (w != null) setSetting("sidebarWidth", w);
}

/** The sidebar's inner edge (toward the panes): drag to resize,
 * double-press for the default. */
function ResizeEdge() {
  return (
    <View
      testID={sidebarOpen() ? "sidebar-resize" : undefined}
      class={`absolute top-0 bottom-0 w-[5px] ${sidebarSide() === "right" ? "left-0" : "right-0"}`}
      style={{ cursor: "col-resize" }}
      onPressDown={(e: any) => {
        const x = e?.pagePosition?.x;
        if (x != null) resizing = { x, width: sidebarWidth() };
      }}
      onPress={(e: any) => {
        if (e?.clicks === 2) setSetting("sidebarWidth", SIDEBAR_WIDTH);
      }}
      onPanEnd={(e) => {
        // A drag made of pan events (no moves reach the window): its end.
        if (resizing && !e.cancelled) liveWidth.set(clampWidth(resizing.width + widening(e.translation.x)));
        sidebarResizeEnd();
      }}
    />
  );
}

function hint(id: string, fallback?: string): string {
  const c = commandsById.get(id);
  const k = c ? bindingsOf(c)[0] : undefined;
  const title = (fallback ?? c?.title ?? "").replace("...", "");
  return k ? `${title} (${shortcutLabel(k)})` : title;
}

function TabRow(props: { session: SessionInfo; tab: TabInfo; index: number }) {
  const lit = computed(() => currentSessionId() === props.session.id && currentTab()?.id === props.tab.id);
  const hovered = signal(false);
  const windows = drawnMenus();
  const windowId = windows ? currentWindow().id : "main";
  // A pane dragged here moves into this tab.
  let el: any;
  let moreRef: ViewRef | null = null;
  let openedByMore = false;
  let priorTerminal: number | null = null;
  let menuId: number | null = null;
  let cancelMeasure: (() => void) | null = null;
  const dropKey = `sidebar-tab-${props.tab.id}`;
  cleanup(registerTabTarget(dropKey, props.tab.id, () => (sidebarOpen() ? el : null)));
  cleanup(() => {
    cancelMeasure?.();
    if (menuId != null) closeWindowMenuFor(windowId, menuId, "unmount");
  });
  const dropLit = () => tabDropKey() === dropKey;
  const activity = () => tabActivity(props.tab);
  const menuLabels = () => ["Rename Tab…", props.tab.muted ? "Unmute Tab" : "Mute Tab", "Move Tab Up", "Move Tab Down", "Move to Session", "Close Tab"];
  const menuWidth = () => popupMenuWidth(menuLabels(), 0, [bindingsOf(commandsById.get("tab.moveBackward")!)[0], bindingsOf(commandsById.get("tab.moveForward")!)[0]]);
  const muted = () => props.tab.muted;
  const select = () => {
    currentSessionId.set(props.session.id);
    void A.selectTab(props.tab.id);
  };
  const nativeMenu = () => {
    beginWindowMenuRequest(windowId);
    return Menu.popup([
      { label: "Rename Tab…", onSelect: () => openPalette({ kind: "renameTab", tab: props.tab.id }) },
      { label: props.tab.muted ? "Unmute Tab" : "Mute Tab", onSelect: () => A.muteTab(props.tab.id, !props.tab.muted) },
      { type: "separator" },
      { label: "Move Tab Up", shortcut: bindingsOf(commandsById.get("tab.moveBackward")!)[0], disabled: props.index === 0, onSelect: () => A.moveTab(props.tab.id, props.index - 1) },
      {
        label: "Move Tab Down",
        shortcut: bindingsOf(commandsById.get("tab.moveForward")!)[0],
        disabled: props.index >= props.session.tabs.length - 1,
        onSelect: () => A.moveTab(props.tab.id, props.index + 1),
      },
      moveToSessionItem(props.tab.id),
      { type: "separator" },
      { label: "Close Tab", onSelect: () => requestCloseTab(props.tab.id) },
    ]);
  };
  const openAt = (x: number, y: number, fromMore: boolean) => {
    openedByMore = fromMore;
    priorTerminal = terminalFocused();
    const width = menuWidth();
    menuId = openWindowMenu(windowId, {
      x,
      y,
      width,
      maxWidth: width,
      onClose: (reason) => {
        if (reason === "cancel") {
          if (openedByMore && moreRef) moreRef.focus();
          else if (priorTerminal != null && paneInfo(priorTerminal)) focusTerminalIfFree(priorTerminal);
        }
        openedByMore = false;
        priorTerminal = null;
        menuId = null;
      },
      content: (
        <>
          <MenuItem label="Rename Tab…" onSelect={() => openPalette({ kind: "renameTab", tab: props.tab.id })} />
          <MenuItem
            label={muted() ? "Unmute Tab" : "Mute Tab"}
            onSelect={() => A.muteTab(props.tab.id, !props.tab.muted)}
          />
          <MenuSeparator />
          <MenuItem
            testID="sidebar-tab-menu-move-up"
            label="Move Tab Up"
            shortcut={bindingsOf(commandsById.get("tab.moveBackward")!)[0]}
            disabled={props.index === 0}
            onSelect={() => A.moveTab(props.tab.id, props.index - 1)}
          />
          <MenuItem
            testID="sidebar-tab-menu-move-down"
            label="Move Tab Down"
            shortcut={bindingsOf(commandsById.get("tab.moveForward")!)[0]}
            disabled={props.index >= props.session.tabs.length - 1}
            onSelect={() => A.moveTab(props.tab.id, props.index + 1)}
          />
          <MoveToSessionSubmenu tab={props.tab.id} />
          <MenuSeparator />
          <MenuItem label="Close Tab" onSelect={() => requestCloseTab(props.tab.id)} />
        </>
      ),
    });
  };
  const openBelowRow = () => {
    cancelMeasure?.();
    cancelMeasure = openMeasuredWindowMenu(windowId, () => el?.measure?.(), (m) => {
      cancelMeasure = null;
      openAt(m.pagePosition.x, m.pagePosition.y + m.bounds.size.height, true);
    });
  };
  const openMenu = () => {
    if (!windows) return void nativeMenu();
    openBelowRow();
  };
  // Lit: Rex's pill of glass; else a wash on hover (with the same 1 pt rim,
  // clear, so the row doesn't shift when lit).
  const fill = () => (lit() ? "" : glassOn() ? "hover:bg-glass-hover" : "hover:bg-tab-hover");
  const shift = () => tabShiftStyle(props.tab.id, "Y", ROW_STEP);
  return (
    <View
      testID={sidebarOpen() ? `sidebar-tab-${props.index}` : undefined}
      ref={(r: any) => (el = r)}
      role="tab"
      accessibilityLabel={tabTitle(props.tab)}
      tooltip={<Tip text={tabTooltip(props.tab)} />}
      accessibilityState={{ selected: lit() }}
      class={`h-[30px] flex-row items-center gap-2 pl-1.5 pr-1 rounded-full data-dragging:opacity-0 ${fill()}`}
      dragValue={{ tab: props.tab.id }}
      style={
        dropLit()
          ? { ...shift(), borderWidth: 1, borderColor: color("ring"), backgroundColor: translucent(color("ring"), 0.18) }
          : lit()
            ? { ...shift(), ...selectedGlass(), ...(glassOn() ? { borderWidth: 1, borderColor: selectedEdge() } : { paddingLeft: 7, paddingRight: 5 }) }
            : { ...shift(), borderWidth: 1, borderColor: "transparent" }
      }
      onMouseEnter={() => hovered.set(true)}
      onMouseLeave={() => hovered.set(false)}
      // A touch, not a press: its buttons take theirs, but still drag it.
      onTouchStart={(e) => grabTab(e, el, 8)}
      // A tab is selected as it is pressed, so a dragged tab is the one shown.
      onPressDown={() => {
        if (!lit()) select();
      }}
      onPress={(e: any) => {
        if (e?.clicks === 2) return openPalette({ kind: "renameTab", tab: props.tab.id });
        if (!lit()) select();
      }}
      onContextMenu={
        windows
          ? (e) => openAt(e.pagePosition.x, e.pagePosition.y, false)
          : () => void nativeMenu()
      }
    >
      <TabIconStack tab={props.tab} active={lit()} size={22} />
      <TitleLabel class="flex-1" parts={tabTitleParts(props.tab)} mainClass={lit() ? "font-medium text-foreground" : "text-tab-foreground-inactive"} />
      {hovered() ? (
        <IconButton testID={sidebarOpen() ? `sidebar-tab-close-${props.index}` : undefined} variant="tab" icon="close" label={hint("tab.close", "Close Tab")} onPress={() => requestCloseTab(props.tab.id)} />
      ) : lit() ? (
        <IconButton
          ref={windows ? (r) => (moreRef = r) : undefined}
          testID={sidebarOpen() ? `sidebar-tab-more-${props.index}` : undefined}
          variant="tab"
          icon="dots"
          label="Tab Menu"
          onPress={() => openMenu()}
        />
      ) : settings().activityInTabs && activity() !== "Idle" ? (
        <View class="w-6 items-center">
          <StatusDot activity={activity()} />
        </View>
      ) : null}
    </View>
  );
}

function SessionGroup(props: { session: SessionInfo; index: number }) {
  const current = computed(() => currentSessionId() === props.session.id);
  const hovered = signal(false);
  const windows = drawnMenus();
  const windowId = windows ? currentWindow().id : "main";
  let menuId: number | null = null;
  let priorTerminal: number | null = null;
  cleanup(() => {
    if (menuId != null) closeWindowMenuFor(windowId, menuId, "unmount");
  });
  const menuLabels = () => ["New Tab", "Rename Session…", "Close Session"];
  const menuWidth = () => popupMenuWidth(menuLabels());
  const nativeMenu = () => {
    beginWindowMenuRequest(windowId);
    return Menu.popup([
      { label: "New Tab", onSelect: () => void A.newTab({ session: props.session.id }) },
      { label: "Rename Session…", onSelect: () => openPalette({ kind: "renameSession", session: props.session.id }) },
      { type: "separator" },
      { label: "Close Session", onSelect: () => requestCloseSession(props.session.id) },
    ]);
  };
  const openAt = (x: number, y: number) => {
    priorTerminal = terminalFocused();
    const width = menuWidth();
    menuId = openWindowMenu(windowId, {
      x,
      y,
      width,
      maxWidth: width,
      onClose: (reason) => {
        if (reason === "cancel" && priorTerminal != null && paneInfo(priorTerminal)) focusTerminalIfFree(priorTerminal);
        priorTerminal = null;
        menuId = null;
      },
      content: (
        <>
          <MenuItem label="New Tab" onSelect={() => void A.newTab({ session: props.session.id })} />
          <MenuItem label="Rename Session…" onSelect={() => openPalette({ kind: "renameSession", session: props.session.id })} />
          <MenuSeparator />
          <MenuItem label="Close Session" onSelect={() => requestCloseSession(props.session.id)} />
        </>
      ),
    });
  };
  return (
    <View class={props.index > 0 ? "mt-4" : ""} style={sessionShiftStyle(props.session.id, ROW_STEP)}>
      <View
        testID={sidebarOpen() ? `sidebar-session-${props.index}` : undefined}
        role="button"
        accessibilityLabel={`Session ${props.session.name}`}
        accessibilityState={{ selected: current() }}
        class="h-7 flex-row items-center pl-2 pr-1"
        onMouseEnter={() => hovered.set(true)}
        onMouseLeave={() => hovered.set(false)}
        onPress={() => currentSessionId.set(props.session.id)}
        onContextMenu={
          windows
            ? (e) => openAt(e.pagePosition.x, e.pagePosition.y)
            : () => void nativeMenu()
        }
      >
        <Text class={`flex-1 line-clamp-1 text-[12px] ${current() ? "text-fg-secondary" : "text-fg-muted"}`}>{props.session.name}</Text>
        {hovered() ? (
          <IconButton variant="pane" icon="plus" label="New Tab in Session" onPress={() => void A.newTab({ session: props.session.id })} />
        ) : null}
      </View>
      {/* Without tabs it is as high as with its last tab dragged away. */}
      <View class="gap-0.5" style={{ marginTop: props.session.tabs.length === 0 ? -2 : 0 }}>
        <Each of={props.session.tabs} key={(t) => t.id}>
          {(t, i) => <TabRow session={props.session} tab={t()} index={i()} />}
        </Each>
      </View>
    </View>
  );
}

/** The list's layout, which a dragged tab's place is read from: its padding,
 * a session's name (`h-7`), its rows (30 pt, 2 apart), and the space before
 * the next session (`mt-4`). */
const LIST_PADDING = 4;
const NAME_HEIGHT = 28;
const ROW_STEP = 32;
const SESSION_GAP = 14;

/** The gap nearest a tab dragged with its center at `y`, and where in the
 * list it is. Only in its own session unless `across`. */
export function nearestPlace(all: Pick<SessionInfo, "id" | "tabs">[], tab: number, y: number, across: boolean): { place: TabPlace; landY: number } | null {
  let best: { place: TabPlace; landY: number } | null = null;
  let distance = Infinity;
  let top = LIST_PADDING;
  for (const s of all) {
    const others = s.tabs.filter((t) => t.id !== tab).length;
    const open = across || others < s.tabs.length;
    const height = NAME_HEIGHT + others * ROW_STEP + SESSION_GAP;
    for (let index = 0; open && index <= others; index++) {
      const at = top + NAME_HEIGHT + index * ROW_STEP;
      if (Math.abs(at - y) < distance) {
        distance = Math.abs(at - y);
        best = { place: { session: s.id, index }, landY: at };
      }
    }
    top += height;
  }
  return best;
}

export function SessionSidebar() {
  const right = () => sidebarSide() === "right";
  const shown = () => sidebarOpen();
  const compactSide = () =>
    settings().paneStyle === "compact" && (settings().toolbarLayout === "left" || settings().toolbarLayout === "right");
  const contentShown = () => compactSide() || shown() || closingSidebar();
  let listEl: any;
  cleanup(registerTabTarget("sidebar-bar", null, () => (shown() ? listEl : null)));
  let tabsEl: any;
  cleanup(registerTabsBar(() => tabsEl));
  const listHeight = signal(0);
  // Replaced by the tab bar during a drag, it hears no leave.
  cleanup(dragTabLeave);
  cleanup(() => cancelHideContent());
  // Narrowed, the title bar drops secondary buttons (Activity, then Command
  // Palette) instead of clipping + against the sidebar's edge.
  const titleRoom = () =>
    sidebarWidth() - (!right() && platform.os === "macos" ? 80 : 0) - (shellChoices().length > 1 ? 16 : 0);
  const showPalette = () => titleRoom() >= 118;
  const showActivity = () => titleRoom() >= 152;
  return (
    <View
      testID="session-sidebar"
      // Compact panes start at Rex's two-line bevel divider (on the side
      // toward them); comfortable ones float apart.
      class="h-full overflow-hidden"
      accessibilityElementsHidden={!shown()}
      style={{ width: shown() ? sidebarWidth() : 0, pointerEvents: shown() ? undefined : "none" }}
    >
      {contentShown() ? (
        // Its content keeps its width against the window's edge, so as the
        // sidebar narrows it slides out toward that edge rather than
        // squeezing.
        <View
          class={`absolute top-0 bottom-0 ${right() ? "left-0" : "right-0"}`}
          style={{ width: sidebarWidth() }}
          desktop={{ windowDrag: true }}
        >
          {/* On the right off macOS, the window's own buttons sit above it, at
              the window's top right corner. */}
          {shown() && right() && ownWindowControls ? (
            <TitleBar class="h-[32px]">
              <View class="flex-1 h-full flex-row">
                <View class="flex-1" />
                <WindowControls maximized={windowMaximized()} />
              </View>
            </TitleBar>
          ) : null}
          {/* Its title bar: it moves the window, and keeps clear of macOS's
              traffic lights; the controls take their presses. The sidebar
              button sits at the window's edge, on either side. */}
          <TitleBar class="h-[40px]">
            <View class={`flex-1 h-full items-center gap-0.5 pl-2 pr-1 ${right() ? "flex-row-reverse" : "flex-row"}`}>
              <IconButton
                variant="toolbar"
                icon={right() ? "sidebarRight" : "sidebar"}
                testID={shown() ? "session-pill" : undefined}
                label={hint("view.toggleSidebar")}
                onPress={() => setSidebarVisible(false)}
              />
              <View class="flex-1" />
              <View class="flex-row items-center gap-0.5">
                {showActivity() ? (
                  <IconButton
                    variant="toolbar"
                    testID={shown() ? "toolbar-activity" : undefined}
                    icon="eye"
                    label={hint("view.toggleActivity", "Show Activity")}
                    pressed={overlay()?.kind === "activity"}
                    onPress={() => overlay.set(overlay()?.kind === "activity" ? null : { kind: "activity" })}
                  />
                ) : null}
                {showPalette() ? (
                  <IconButton
                    variant="toolbar"
                    testID={shown() ? "toolbar-palette" : undefined}
                    icon="command"
                    label={hint("app.commandPalette")}
                    pressed={overlay()?.kind === "palette"}
                    onPress={() => openPalette()}
                  />
                ) : null}
                <NewTabShellControl newTabLabel={hint("tab.new")} testIDs={shown()} />
              </View>
            </View>
          </TitleBar>
          {/* The list's free space: a pane dragged here becomes a tab. */}
          <Scroll
            ref={(r: any) => (listEl = r)}
            class="flex-1 mx-1 rounded-[12px] border border-transparent"
            onLayout={(e) => listHeight.set(Math.max(0, e.bounds.size.height - 2))}
            // A tab held near its edge scrolls it.
            onScroll={() => lifted() && measureTabsBar()}
            style={
              tabDropKey() === "sidebar-bar"
                ? { ...colorTransition(), borderColor: color("ring"), backgroundColor: translucent(color("ring"), 0.1) }
                : colorTransition()
            }
          >
            <View
              ref={(r: any) => (tabsEl = r)}
              class="px-1 pt-1 pb-2"
              // Under the last tab too: there a tab goes to the end.
              style={{ minHeight: listHeight() }}
              canDrop={isDraggedTab}
              onDragOver={(e) =>
                isDraggedTab(e.value) &&
                dragTabOver(e.value.tab, nearestPlace(sessions(), e.value.tab, e.y - tabGrab().y + 15, canMoveToSession())?.place ?? null, e)
              }
              onDragEnter={measureTabsBar}
              onDragLeave={dragTabLeave}
              onDrop={(e) => {
                if (!isDraggedTab(e.value)) return;
                const to = nearestPlace(sessions(), e.value.tab, e.y - tabGrab().y + 15, canMoveToSession());
                if (to) dropTab(e.value.tab, to.place, { x: LIST_PADDING, y: to.landY });
                // The tab closed as it was let go: a drop is told no leave.
                else dragTabLeave();
              }}
            >
              <Each of={sessions()} key={(s) => s.id}>
                {(s, i) => <SessionGroup session={s()} index={i()} />}
              </Each>
            </View>
          </Scroll>
          <View class="h-10 flex-row items-center px-2 gap-0.5">
            <IconButton variant="toolbar" icon="gear" testID={shown() ? "sidebar-settings" : undefined} label={hint("app.settings")} onPress={() => openSettings()} />
            <View class="flex-1" />
            <IconButton variant="toolbar" icon="stackPlus" testID={shown() ? "sidebar-new-session" : undefined} label={hint("session.new")} onPress={() => void A.newSession()} />
          </View>
          {settings().paneStyle === "compact" ? (
            <View
              class={`absolute top-0 bottom-0 w-[2px] ${right() ? "left-0 flex-row-reverse" : "right-0 flex-row"}`}
              style={{ pointerEvents: "none" }}
            >
              <View class="w-px h-full" style={{ backgroundColor: sidebarBevel().inner }} />
              <View class="w-px h-full" style={{ backgroundColor: sidebarBevel().outer }} />
            </View>
          ) : null}
          <ResizeEdge />
        </View>
      ) : null}
    </View>
  );
}
