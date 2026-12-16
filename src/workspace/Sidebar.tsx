// The sidebar (View ▸ Toggle Sidebar), shown by default, as Rex lays it
// out: the window's full height down its left edge on the window's own
// ground, its title bar on top (the sidebar toggle, then Activity, the
// Command Palette and New Tab), then every session: its name as a small
// muted label and its tabs as rows under it (the program's tile, the tab's
// title and where it is), the selected tab lit with its Close. At the
// bottom, Settings and New Session. With the sidebar open the tabs live
// here: there is no toolbar above the panes, which start at the window's
// top.

import { computed, Scroll, signal, Text, View } from "nsh";
import { TitleBar } from "nsh/base";
import { Menu } from "nsh/desktop";
import * as A from "../nex/actions";
import { currentSessionId, currentTab, sessions } from "../nex/client";
import type { SessionInfo, TabInfo } from "../nex/types";
import { requestCloseSession, requestCloseTab } from "../state/closing";
import { bindingsOf, commandsById, openSettings } from "../state/commands";
import { setSetting } from "../state/settings";
import { newTabWithShell, shellChoices } from "../state/shell";
import { openPalette, overlay } from "../state/ui";
import { colorTransition, glassOn, IconButton, shortcutLabel, ShellTile, StatusDot } from "../ui";
import { tabActivity, tabTitle, tabTitleParts } from "./titles";
import { TitleLabel } from "./TitleLabel";

/** The sidebar's width, in points. */
export const SIDEBAR_WIDTH = 260;

function hint(id: string, fallback?: string): string {
  const c = commandsById.get(id);
  const k = c ? bindingsOf(c)[0] : undefined;
  const title = (fallback ?? c?.title ?? "").replace("...", "");
  return k ? `${title} (${shortcutLabel(k)})` : title;
}

function TabRow(props: { session: SessionInfo; tab: TabInfo; index: number }) {
  const lit = computed(() => currentSessionId() === props.session.id && currentTab()?.id === props.tab.id);
  const hovered = signal(false);
  const activity = () => tabActivity(props.tab);
  const menu = () =>
    Menu.popup([
      { label: "Rename Tab…", onSelect: () => openPalette({ kind: "renameTab", tab: props.tab.id }) },
      { label: props.tab.muted ? "Unmute Tab" : "Mute Tab", onSelect: () => A.muteTab(props.tab.id, !props.tab.muted) },
      { type: "separator" },
      { label: "Close Tab", onSelect: () => requestCloseTab(props.tab.id) },
    ]);
  const fill = () => (lit() ? (glassOn() ? "bg-glass-pressed" : "bg-tab") : glassOn() ? "hover:bg-glass-hover" : "hover:bg-tab-hover");
  return (
    <View
      testID={`sidebar-tab-${props.index}`}
      role="tab"
      accessibilityLabel={tabTitle(props.tab)}
      accessibilityState={{ selected: lit() }}
      class={`h-[34px] flex-row items-center gap-2.5 pl-2 pr-1 rounded-[10px] ${fill()}`}
      style={colorTransition()}
      onMouseEnter={() => hovered.set(true)}
      onMouseLeave={() => hovered.set(false)}
      onPress={(e: any) => {
        if (e?.clicks === 2) return openPalette({ kind: "renameTab", tab: props.tab.id });
        currentSessionId.set(props.session.id);
        void A.selectTab(props.tab.id);
      }}
      onContextMenu={() => void menu()}
    >
      <ShellTile size={20} />
      <TitleLabel class="flex-1" parts={tabTitleParts(props.tab)} mainClass={lit() ? "text-foreground" : "text-tab-foreground-inactive"} />
      {lit() || hovered() ? (
        <IconButton testID={`sidebar-tab-close-${props.index}`} variant="pane" icon="close" label={hint("tab.close", "Close Tab")} onPress={() => requestCloseTab(props.tab.id)} />
      ) : activity() !== "Idle" ? (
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
  const menu = () =>
    Menu.popup([
      { label: "New Tab", onSelect: () => void A.newTab({ session: props.session.id }) },
      { label: "Rename Session…", onSelect: () => openPalette({ kind: "renameSession", session: props.session.id }) },
      { type: "separator" },
      { label: "Close Session", onSelect: () => requestCloseSession(props.session.id) },
    ]);
  return (
    <View class={props.index > 0 ? "mt-4" : ""}>
      <View
        testID={`sidebar-session-${props.index}`}
        role="button"
        accessibilityLabel={`Session ${props.session.name}`}
        accessibilityState={{ selected: current() }}
        class="h-7 flex-row items-center pl-2 pr-1"
        onMouseEnter={() => hovered.set(true)}
        onMouseLeave={() => hovered.set(false)}
        onPress={() => currentSessionId.set(props.session.id)}
        onContextMenu={() => void menu()}
      >
        <Text class={`flex-1 line-clamp-1 text-[12px] ${current() ? "text-fg-secondary" : "text-fg-muted"}`}>{props.session.name}</Text>
        {hovered() ? (
          <IconButton variant="pane" icon="plus" label="New Tab in Session" onPress={() => void A.newTab({ session: props.session.id })} />
        ) : null}
      </View>
      <View class="gap-0.5">
        <Each of={props.session.tabs} key={(t) => t.id}>
          {(t, i) => <TabRow session={props.session} tab={t()} index={i()} />}
        </Each>
      </View>
    </View>
  );
}

export function SessionSidebar() {
  const shellMenu = () =>
    void Menu.popup(shellChoices().map((c) => ({ label: c.name, onSelect: () => newTabWithShell(c.id) })));
  return (
    <View testID="session-sidebar" class="h-full" style={{ width: SIDEBAR_WIDTH }}>
      {/* Its title bar: it moves the window, and keeps clear of macOS's
          traffic lights; the controls take their presses. */}
      <TitleBar class="h-[40px]">
        <View class="flex-1 h-full flex-row items-center gap-0.5 pl-2 pr-1">
          <IconButton
            variant="toolbar"
            icon="sidebar"
            testID="session-pill"
            label={hint("view.toggleSidebar")}
            onPress={() => setSetting("sidebarVisible", false)}
          />
          <View class="flex-1" />
          <IconButton
            variant="toolbar"
            testID="toolbar-activity"
            icon="eye"
            label={hint("view.toggleActivity", "Show Activity")}
            pressed={overlay()?.kind === "activity"}
            onPress={() => overlay.set(overlay()?.kind === "activity" ? null : { kind: "activity" })}
          />
          <IconButton
            variant="toolbar"
            testID="toolbar-palette"
            icon="command"
            label={hint("app.commandPalette")}
            pressed={overlay()?.kind === "palette"}
            onPress={() => openPalette()}
          />
          <View class="flex-row items-center" onContextMenu={shellChoices().length > 0 ? shellMenu : undefined}>
            <IconButton variant="toolbar" testID="toolbar-new-tab" icon="plus" label={hint("tab.new")} onPress={() => void A.newTab()} />
            {shellChoices().length > 1 ? (
              <IconButton variant="menu" testID="toolbar-new-tab-shell" icon="chevronDown" label="New Tab with Shell" onPress={shellMenu} />
            ) : null}
          </View>
        </View>
      </TitleBar>
      <Scroll class="flex-1">
        <View class="px-2 pt-1 pb-2">
          <Each of={sessions()} key={(s) => s.id}>
            {(s, i) => <SessionGroup session={s()} index={i()} />}
          </Each>
        </View>
      </Scroll>
      <View class="h-10 flex-row items-center px-2 gap-0.5">
        <IconButton variant="toolbar" icon="gear" testID="sidebar-settings" label={hint("app.settings")} onPress={() => openSettings("general")} />
        <View class="flex-1" />
        <IconButton variant="toolbar" icon="stackPlus" testID="sidebar-new-session" label={hint("session.new")} onPress={() => void A.newSession()} />
      </View>
    </View>
  );
}
