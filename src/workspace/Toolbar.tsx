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
import { currentSession, currentTab, paneInfo, sessionOfTab } from "../nex/client";
import type { TabInfo } from "../nex/types";
import { layoutPanes } from "../nex/types";
import { bindingsOf, commandsById } from "../state/commands";
import { requestCloseOtherTabs, requestCloseTab } from "../state/closing";
import { settings } from "../state/settings";
import { openPalette, overlay, ownWindowControls, terminalFocused, terminalRef, windowMaximized } from "../state/ui";
import { color, colorTransition, closeWindowMenuFor, drawnMenus, glassOn, openMeasuredWindowMenu, openWindowMenu, selectedGlass, translucent, Icon, IconButton, MenuItem, MenuSeparator, popupMenuWidth, ProgressBar, shortcutLabel, TabIconStack, WindowControls } from "../ui";
import { tabProgress, tabTitle, tabTitleParts, tabTooltip } from "./titles";
import { TitleLabel } from "./TitleLabel";
import { setSidebarVisible, sidebarOpen } from "./Sidebar";
import { NewTabShellControl } from "./ShellMenu";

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
      tooltip={hint("view.toggleSidebar")}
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

function TabPill(props: { tab: TabInfo; index: number }) {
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
    "Close Other Tabs",
    "Close Tab",
  ];
  const menuWidth = () =>
    popupMenuWidth(menuLabels(), 0, [shortcut("tab.moveBackward"), shortcut("tab.moveForward"), shortcut("tab.close")]);
  const muted = () => props.tab.muted;

  const nativeMenu = () => {
    const session = sessionOfTab(props.tab.id);
    const sessionId = session?.id ?? null;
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
      { type: "separator" },
      {
        label: "Close Other Tabs",
        disabled: !canCloseOthers,
        onSelect: () => {
          if (sessionId != null) requestCloseOtherTabs(sessionId, props.tab.id);
        },
      },
      { label: "Close Tab", shortcut: shortcut("tab.close"), onSelect: () => requestCloseTab(props.tab.id) },
    ]);
  };

  const openAt = (x: number, y: number, fromMore: boolean) => {
    openedByMore = fromMore;
    priorTerminal = terminalFocused();
    const session = sessionOfTab(props.tab.id);
    const sessionId = session?.id ?? null;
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
          else if (priorTerminal != null && paneInfo(priorTerminal)) terminalRef(priorTerminal)?.focus();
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
          <MenuSeparator />
          <MenuItem
            testID="tab-menu-close-others"
            label="Close Other Tabs"
            disabled={!canCloseOthers}
            onSelect={() => {
              if (sessionId != null) requestCloseOtherTabs(sessionId, props.tab.id);
            }}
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
      ref={(r: any) => (el = r)}
      role="tab"
      accessibilityLabel={title()}
      accessibilityState={{ selected: active() }}
      class={`h-[30px] flex-row items-center overflow-hidden rounded-full pl-[6px] pr-[4px] gap-2.5 border ${
        active()
          ? glassOn()
            ? ""
            : "bg-tab border-tab-border"
          : `border-transparent ${glassOn() ? "hover:bg-glass-hover" : "hover:bg-tab-hover"}`
      } ${fill() ? "flex-1 min-w-[120px] max-w-[320px]" : "w-[240px]"}`}
      style={{
        flexShrink: 1,
        minWidth: 44,
        ...colorTransition(),
        // The glass draws its own edge: the border's point goes to the padding.
        ...(dropLit() ? dropLitStyle() : active() && glassOn() ? { ...selectedGlass(), borderWidth: 0, paddingLeft: 7, paddingRight: 5 } : {}),
      }}
      tooltip={tabTooltip(props.tab)}
      onMouseEnter={() => hovered.set(true)}
      onMouseLeave={() => hovered.set(false)}
      onPress={(e: any) => {
        if (e?.clicks === 2) openPalette({ kind: "renameTab", tab: props.tab.id });
        else A.selectTab(props.tab.id);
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
          style={tabDropKey() === "toolbar-bar" ? { ...colorTransition(), ...dropLitStyle() } : colorTransition()}
        >
          <View
            testID="tab-strip"
            class={`flex-row items-center gap-1.5 overflow-hidden ${glassOn() ? "p-[3px]" : ""}`}
            style={{ flexShrink: 1 }}
          >
            <Each of={tabs()} key={(t) => t.id}>
              {(tab, i) => <TabPill tab={tab()} index={i()} />}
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
        {ownWindowControls && !below() ? <WindowControls class="self-start" maximized={windowMaximized()} height={40} /> : null}
      </View>
    </TitleBar>
  );
}

export { paneInfo, layoutPanes };
