// The toolbar, unified with the title bar (46 pt): the session pill (the
// session's name; opens the Session Switcher), the session's tabs as
// pills, then Show Activity (eye), the Command Palette (⌘) and New Tab
// (+). The window's own controls stay where the platform puts them
// (traffic lights before, Windows' caption buttons after), and the bar
// moves the window.

import { cleanup, computed, platform, signal, Text, View, type ViewRef } from "nsh";
import { registerTabTarget, tabDropKey } from "../state/paneDrag";
import { TitleBar } from "nsh/base";
import { currentWindow, Menu } from "nsh/desktop";
import * as A from "../nex/actions";
import { canMoveToSession, currentSession, currentTab, paneInfo, sessionOfTab } from "../nex/client";
import type { TabInfo } from "../nex/types";
import { layoutPanes } from "../nex/types";
import { bindingsOf, commandsById } from "../state/commands";
import { closeOtherTabsAction, requestCloseTab } from "../state/closing";
import { dragTabLeave, dragTabOver, dropTab, dropTabAway, grabTab, isDraggedTab, measureTabsBar, registerTabsBar, tabGrab, tabShiftStyle, type TabPlace } from "../state/tabDrag";
import { settings } from "../state/settings";
import { focusTerminalIfFree, openPalette, overlay, ownWindowControls, terminalFocused, windowMaximized } from "../state/ui";
import { beginWindowMenuRequest, color, colorTransition, closeWindowMenuFor, drawnMenus, glassOn, openMeasuredWindowMenu, openWindowMenu, selectedGlass, translucent, Icon, IconButton, MenuItem, MenuSeparator, popupMenuWidth, ProgressBar, shortcutLabel, TabIconStack, Tip, WindowControls } from "../ui";
import { tabProgress, tabTitle, tabTitleParts, tabTooltip } from "./titles";
import { TitleLabel } from "./TitleLabel";
import { setSidebarVisible, sidebarOpen } from "./Sidebar";
import { NewTabShellControl } from "./ShellMenu";
import { MoveToSessionSubmenu, moveToSessionItem, selectedEdge } from "./tabMove";

function hint(commandId: string): string {
  const c = commandsById.get(commandId);
  const k = c ? bindingsOf(c)[0] : undefined;
  const s = shortcutLabel(k);
  return c ? (s ? `${c.title.replace("...", "")} (${s})` : c.title) : "";
}

/** The sessions' button: it shows and hides the session sidebar (the
 * Session Switcher stays on its key and in the palette). */
function SessionPill() {
  const open = sidebarOpen;
  return (
    <View
      testID="session-pill"
      role="button"
      accessibilityLabel={`Sessions: ${currentSession()?.name ?? ""}`}
      accessibilityState={{ selected: open() }}
      tooltip={<Tip text={hint("view.toggleSidebar")} />}
      class={`h-[30px] w-[30px] items-center justify-center rounded-full ${
        open() ? "bg-session-pill" : "hover:bg-session-pill"
      }`}
      style={colorTransition()}
      onPress={() => setSidebarVisible(!open())}
    >
      {/* Rex shows the session as a bare stack glyph; its name lives in the tooltip and the switcher. */}
      <Icon name="stack" size={16} tone={open() ? "foreground" : "toolbar-icon"} />
    </View>
  );
}

/** Lit as a drop target for a dragged pane: the accent's ring and wash. */
function dropLitStyle() {
  return { borderColor: color("ring"), backgroundColor: translucent(color("ring"), 0.18) };
}

/** The narrowest a tab gets; past that, the bar clips the last ones. */
const PILL_MIN_WIDTH = 44;
/** The space before the tab bar's pills (`px-1` and its border). */
const BAR_PADDING = 5;

function TabPill(props: { tab: TabInfo; index: number; step: number; onElement?: (el: any) => void; onMeasure?: () => void }) {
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
  const dropKey = `tab-${props.tab.id}`;
  cleanup(registerTabTarget(dropKey, props.tab.id, () => el));
  cleanup(() => {
    cancelMeasure?.();
    props.onElement?.(null);
    if (menuId != null) closeWindowMenuFor(windowId, menuId, "unmount");
  });
  const dropLit = () => tabDropKey() === dropKey;
  const active = () => currentTab()?.id === props.tab.id;
  const fill = () => settings().tabsFill;
  const progress = () => tabProgress(props.tab);
  const title = () => tabTitle(props.tab);
  const shortcut = (id: string) => bindingsOf(commandsById.get(id)!)[0];
  const menuLabels = () => [
    "Rename Tab…",
    props.tab.muted ? "Unmute Tab" : "Mute Tab",
    "Move Tab Left",
    "Move Tab Right",
    "Move to Session",
    "Close Other Tabs",
    "Close Tab",
  ];
  const menuWidth = () =>
    popupMenuWidth(menuLabels(), 0, [shortcut("tab.moveBackward"), shortcut("tab.moveForward"), shortcut("tab.close")]);
  const muted = () => props.tab.muted;

  const nativeMenu = () => {
    beginWindowMenuRequest(windowId);
    const session = sessionOfTab(props.tab.id);
    const closeOthers = session && closeOtherTabsAction(session.id, props.tab.id);
    const canCloseOthers = (session?.tabs.length ?? 0) > 1;
    return Menu.popup([
      { label: "Rename Tab…", onSelect: () => openPalette({ kind: "renameTab", tab: props.tab.id }) },
      { label: props.tab.muted ? "Unmute Tab" : "Mute Tab", onSelect: () => A.muteTab(props.tab.id, !props.tab.muted) },
      { type: "separator" },
      { label: "Move Tab Left", shortcut: shortcut("tab.moveBackward"), disabled: props.index === 0, onSelect: () => A.moveTab(props.tab.id, props.index - 1) },
      {
        label: "Move Tab Right",
        shortcut: shortcut("tab.moveForward"),
        disabled: props.index >= (session?.tabs.length ?? 1) - 1,
        onSelect: () => A.moveTab(props.tab.id, props.index + 1),
      },
      moveToSessionItem(props.tab.id),
      { type: "separator" },
      {
        label: "Close Other Tabs",
        disabled: !canCloseOthers,
        onSelect: closeOthers,
      },
      { label: "Close Tab", shortcut: shortcut("tab.close"), onSelect: () => requestCloseTab(props.tab.id) },
    ]);
  };

  const openAt = (x: number, y: number, fromMore: boolean) => {
    openedByMore = fromMore;
    priorTerminal = terminalFocused();
    const session = sessionOfTab(props.tab.id);
    const closeOthers = session && closeOtherTabsAction(session.id, props.tab.id);
    const canCloseOthers = (session?.tabs.length ?? 0) > 1;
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
          <MenuItem testID="tab-menu-rename" label="Rename Tab…" onSelect={() => openPalette({ kind: "renameTab", tab: props.tab.id })} />
          <MenuItem
            testID="tab-menu-mute"
            label={muted() ? "Unmute Tab" : "Mute Tab"}
            onSelect={() => A.muteTab(props.tab.id, !props.tab.muted)}
          />
          <MenuSeparator />
          <MenuItem
            testID="tab-menu-move-left"
            label="Move Tab Left"
            shortcut={shortcut("tab.moveBackward")}
            disabled={props.index === 0}
            onSelect={() => A.moveTab(props.tab.id, props.index - 1)}
          />
          <MenuItem
            testID="tab-menu-move-right"
            label="Move Tab Right"
            shortcut={shortcut("tab.moveForward")}
            disabled={props.index >= (session?.tabs.length ?? 1) - 1}
            onSelect={() => A.moveTab(props.tab.id, props.index + 1)}
          />
          <MoveToSessionSubmenu tab={props.tab.id} />
          <MenuSeparator />
          <MenuItem
            testID="tab-menu-close-others"
            label="Close Other Tabs"
            disabled={!canCloseOthers}
            onSelect={closeOthers}
          />
          <MenuItem testID="tab-menu-close" label="Close Tab" shortcut={shortcut("tab.close")} onSelect={() => requestCloseTab(props.tab.id)} />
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

  return (
    <View
      testID={`tab-${props.index}`}
      ref={(r: any) => {
        el = r;
        props.onElement?.(r);
      }}
      role="tab"
      accessibilityLabel={title()}
      accessibilityState={{ selected: active() }}
      class={`h-[30px] flex-row items-center overflow-hidden rounded-full pl-[6px] pr-[4px] gap-2.5 border data-dragging:opacity-0 ${
        active()
          ? glassOn()
            ? ""
            : "bg-tab border-tab-border"
          : `border-transparent ${glassOn() ? "hover:bg-glass-hover" : "hover:bg-tab-hover"}`
      } ${fill() ? "flex-1 min-w-[120px] max-w-[320px]" : "w-[240px]"}`}
      style={{
        flexShrink: 1,
        minWidth: PILL_MIN_WIDTH,
        ...tabShiftStyle(props.tab.id, "X", props.step),
        ...(dropLit()
          ? dropLitStyle()
          : active() && glassOn()
            ? { ...selectedGlass(), borderColor: selectedEdge() }
            : {}),
      }}
      dragValue={{ tab: props.tab.id }}
      // The bar around it moves the window; a tab moves itself.
      desktop={{ windowDrag: false }}
      tooltip={<Tip text={tabTooltip(props.tab)} />}
      onMouseEnter={() => hovered.set(true)}
      onMouseLeave={() => hovered.set(false)}
      // A touch, not a press: its buttons take theirs, but still drag it.
      onTouchStart={(e) => {
        props.onMeasure?.();
        grabTab(e, el, 10);
      }}
      // A tab is selected as it is pressed, so a dragged tab is the one shown.
      onPressDown={() => {
        if (!active()) void A.selectTab(props.tab.id);
      }}
      onPress={(e: any) => {
        if (e?.clicks === 2) openPalette({ kind: "renameTab", tab: props.tab.id });
        else if (!active()) void A.selectTab(props.tab.id);
      }}
      onContextMenu={
        windows
          ? (e) => openAt(e.pagePosition.x, e.pagePosition.y, false)
          : () => void nativeMenu()
      }
    >
      <TabIconStack tab={props.tab} active={active()} size={22} />
      {settings().showTabNumbers ? <Text class="text-[11px] text-fg-muted">{props.index + 1}</Text> : null}
      <TitleLabel class="flex-1" parts={tabTitleParts(props.tab)} mainClass={active() ? "text-tab-foreground" : "text-tab-foreground-inactive"} />
      {props.tab.muted ? <Icon name="bellOff" size={12} tone="fg-muted" /> : null}
      {/* Rex: the selected tab ends in its menu (•••); a hovered tab offers Close. */}
      {hovered() ? (
        <IconButton testID={`tab-close-${props.index}`} icon="close" label="Close Tab" onPress={() => requestCloseTab(props.tab.id)} />
      ) : active() ? (
        <IconButton
          ref={windows ? (r) => (moreRef = r) : undefined}
          testID={`tab-more-${props.index}`}
          icon="dots"
          label="Tab Menu"
          onPress={() => openMenu()}
        />
      ) : (
        <View class="w-6" />
      )}
      {progress() != null ? <ProgressBar value={progress()!} class="absolute left-4 right-4 bottom-[3px]" /> : null}
    </View>
  );
}

/** The tab bar: above the panes, or below them (Toolbar layout ▸ Below),
 * where the window's buttons and macOS's traffic lights are not its own. */
export function Toolbar(props: { position?: "above" | "below" }) {
  const below = () => props.position === "below";
  const tabs = computed(() => currentSession()?.tabs ?? []);
  let barEl: any;
  cleanup(registerTabTarget("toolbar-bar", null, () => barEl));
  cleanup(registerTabsBar(() => barEl));
  // Replaced by the sidebar during a drag, it hears no leave.
  cleanup(dragTabLeave);
  const pillEls = new Map<number, any>();
  let barOrigin = { x: 0, y: 0 };
  let pillRects: { id: number; x: number; w: number }[] = [];
  const pillStep = signal(246);
  const barHeight = signal(0);
  let measureSeq = 0;
  // Measure the pills in the layout they rest in, before the drag shifts them.
  const measurePills = () => {
    const seq = ++measureSeq;
    const measuredTabs = tabs().map(async (t) => {
      const m = await pillEls.get(t.id)?.measure?.();
      return m ? { id: t.id, x: m.pagePosition.x, w: m.bounds.size.width } : null;
    });
    void Promise.all([barEl?.measure?.(), ...measuredTabs]).then(([b, ...ms]: any[]) => {
      if (seq !== measureSeq || !b) return;
      barOrigin = { x: b.pagePosition.x, y: b.pagePosition.y };
      pillRects = ms.filter((m: any) => m != null).map((m: any) => ({ id: m.id, x: m.x - barOrigin.x, w: m.w }));
      const sorted = [...pillRects].sort((a, b) => a.x - b.x);
      if (sorted.length > 1) pillStep.set(sorted[1].x - sorted[0].x);
      else if (sorted.length === 1) pillStep.set(sorted[0].w + 6);
    });
  };
  /** The place nearest `tab` dragged with the pointer at `x` of the bar.
   * Of another session (the shown one changed under the drag), it has one
   * more; refused when the running server cannot move across sessions. */
  const placeAt = (tab: number, x: number): TabPlace | null => {
    const s = currentSession();
    if (!s) return null;
    const owner = sessionOfTab(tab);
    if (owner && owner.id !== s.id && !canMoveToSession()) return null;
    const pointerCenter = x - tabGrab().x + tabGrab().width / 2;
    let rects = pillRects.filter((r) => r.id !== tab && s.tabs.some((t) => t.id === r.id)).sort((a, b) => a.x - b.x);
    if (rects.length === 0) {
      const step = pillStep();
      rects = s.tabs.filter((t) => t.id !== tab).map((t, i) => ({ id: t.id, x: BAR_PADDING + i * step, w: Math.max(PILL_MIN_WIDTH, step - 6) }));
    }
    let index = 0;
    for (const r of rects) if (pointerCenter > r.x + r.w / 2) index++;
    return { session: s.id, index };
  };
  const mac = platform.os === "macos";
  const hidden = () => settings().toolbarBehavior === "hidden";
  return (
    <TitleBar class={`h-[46px] ${hidden() ? "hidden" : ""}`}>
      <View class="flex-1 h-full flex-row items-center gap-2.5" style={{ paddingLeft: mac && !below() ? 6 : 10, paddingRight: ownWindowControls && !below() ? 0 : 8 }}>
        <SessionPill />
        {/* Under glass the selected tab is the one pill of glass, as in the
            sidebar; the strip has none of its own, or the two rims would nest. */}
        {/* The bar's free space: a pane dragged here becomes a tab. */}
        <View
          ref={(r: any) => (barEl = r)}
          class="flex-1 flex-row items-center overflow-hidden px-1 -mx-1 py-1 -my-1 rounded-full border border-transparent"
          onLayout={(e) => barHeight.set(e.bounds.size.height)}
          canDrop={isDraggedTab}
          onDragOver={(e) => isDraggedTab(e.value) && dragTabOver(e.value.tab, placeAt(e.value.tab, e.x), e)}
          onDragEnter={() => {
            measureTabsBar();
            measurePills();
          }}
          onDragLeave={dragTabLeave}
          onDrop={(e) => {
            if (!isDraggedTab(e.value)) return;
            const place = placeAt(e.value.tab, e.x);
            if (!place) return dropTabAway();
            dropTab(e.value.tab, place, { x: BAR_PADDING + place.index * pillStep(), y: (barHeight() - 30) / 2 });
          }}
          style={tabDropKey() === "toolbar-bar" ? { ...colorTransition(), ...dropLitStyle() } : colorTransition()}
        >
          <View
            testID="tab-strip"
            class={`flex-row items-center gap-1.5 overflow-hidden ${glassOn() ? "p-[3px]" : ""}`}
            style={{ flexShrink: 1 }}
          >
            <Each of={tabs()} key={(t) => t.id}>
              {(tab, i) => (
                <TabPill
                  tab={tab()}
                  index={i()}
                  step={pillStep()}
                  onElement={(el) => {
                    if (el) pillEls.set(tab().id, el);
                    else pillEls.delete(tab().id);
                  }}
                  onMeasure={measurePills}
                />
              )}
            </Each>
          </View>
        </View>
        {/* Rex keeps these plain glyphs; only the pressed one gets its circle. */}
        <View class="flex-row items-center gap-0.5">
          <IconButton
            variant="toolbar"
            testID="toolbar-activity"
            icon="eye"
            label={hint("view.toggleActivity") || "Show Activity"}
            pressed={overlay()?.kind === "activity"}
            onPress={() => overlay.set(overlay()?.kind === "activity" ? null : { kind: "activity" })}
          />
          <IconButton variant="toolbar" testID="toolbar-palette" icon="command" label={hint("app.commandPalette")} pressed={overlay()?.kind === "palette"} onPress={() => openPalette()} />
          {/* Windows: the ⌄ beside + opens a tab with another shell, as
              Windows Terminal's; right-clicking + or ⌄ opens the same menu at the pointer. */}
          <NewTabShellControl newTabLabel={hint("tab.new")} below={below()} />
        </View>
        {/* Off macOS the window draws its own buttons, at the bar's end. */}
        {ownWindowControls && !below() ? <WindowControls maximized={windowMaximized()} /> : null}
      </View>
    </TitleBar>
  );
}

export { paneInfo, layoutPanes };
