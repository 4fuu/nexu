// The toolbar, unified with the title bar (46 pt): the session pill (the
// session's name; opens the Session Switcher), the session's tabs as
// pills, then Show Activity (eye), the Command Palette (⌘) and New Tab
// (+). The window's own controls stay where the platform puts them
// (traffic lights before, Windows' caption buttons after), and the bar
// moves the window.

import { computed, platform, signal, Text, View } from "nsh";
import { TitleBar } from "nsh/base";
import { Menu } from "nsh/desktop";
import * as A from "../nex/actions";
import { currentSession, currentTab, paneInfo } from "../nex/client";
import type { TabInfo } from "../nex/types";
import { layoutPanes } from "../nex/types";
import { bindingsOf, commandsById } from "../state/commands";
import { requestCloseTab } from "../state/closing";
import { settings } from "../state/settings";
import { openPalette, overlay } from "../state/ui";
import { color, colorTransition, glassAlpha, glassControl, glassOn, translucent, Icon, IconButton, ProgressBar, ShellTile, StatusDot, shortcutLabel } from "../ui";
import { tabActivity, tabBell, tabProgress, tabTitle } from "./titles";

function hint(commandId: string): string {
  const c = commandsById.get(commandId);
  const k = c ? bindingsOf(c)[0] : undefined;
  const s = shortcutLabel(k);
  return c ? (s ? `${c.title.replace("...", "")} (${s})` : c.title) : "";
}

function SessionPill() {
  const open = computed(() => overlay()?.kind === "switcher");
  return (
    <View
      testID="session-pill"
      role="button"
      accessibilityLabel={`Session ${currentSession()?.name ?? ""}`}
      tooltip={`${currentSession()?.name ?? "Nex"} — ${hint("session.change")}`}
      class={`h-[30px] w-[30px] items-center justify-center rounded-full ${
        open() ? "bg-session-pill" : "hover:bg-session-pill"
      }`}
      style={colorTransition()}
      onPress={() => overlay.set(open() ? null : { kind: "switcher" })}
    >
      {/* Rex shows the session as a bare stack glyph; its name lives in the tooltip and the switcher. */}
      <Icon name="stack" size={16} tone={open() ? "foreground" : "toolbar-icon"} />
    </View>
  );
}

/** The shell icon with the tab's activity as a mark on its corner. */
function TabIcon(props: { tab: TabInfo }) {
  const act = () => tabActivity(props.tab);
  const bell = () => tabBell(props.tab);
  const showMark = () => settings().activityInTabs && (act() !== "Idle" || bell());
  return (
    <View>
      <ShellTile />
      {showMark() ? (
        <View class="absolute -top-[3px] -right-[3px]">
          <StatusDot activity={act() !== "Idle" ? act() : "Blocked"} size={9} ring />
        </View>
      ) : null}
    </View>
  );
}

function TabPill(props: { tab: TabInfo; index: number }) {
  const hovered = signal(false);
  const active = () => currentTab()?.id === props.tab.id;
  const fill = () => settings().tabsFill;
  const progress = () => tabProgress(props.tab);
  const title = () => tabTitle(props.tab);

  const menu = () =>
    Menu.popup([
      { label: "Rename Tab…", onSelect: () => openPalette({ kind: "renameTab", tab: props.tab.id }) },
      { label: props.tab.muted ? "Unmute Tab" : "Mute Tab", onSelect: () => A.muteTab(props.tab.id, !props.tab.muted) },
      { type: "separator" },
      { label: "Move Tab Left", shortcut: bindingsOf(commandsById.get("tab.moveBackward")!)[0], disabled: props.index === 0, onSelect: () => A.moveTab(props.tab.id, props.index - 1) },
      {
        label: "Move Tab Right",
        shortcut: bindingsOf(commandsById.get("tab.moveForward")!)[0],
        disabled: props.index >= (currentSession()?.tabs.length ?? 1) - 1,
        onSelect: () => A.moveTab(props.tab.id, props.index + 1),
      },
      { type: "separator" },
      { label: "Close Other Tabs", disabled: (currentSession()?.tabs.length ?? 1) < 2, onSelect: () => closeOthers(props.tab.id) },
      { label: "Close Tab", shortcut: bindingsOf(commandsById.get("tab.close")!)[0], onSelect: () => requestCloseTab(props.tab.id) },
    ]);

  return (
    <View
      testID={`tab-${props.index}`}
      role="tab"
      accessibilityLabel={title()}
      accessibilityState={{ selected: active() }}
      class={`h-[30px] flex-row items-center overflow-hidden rounded-full pl-[6px] pr-[4px] gap-2.5 border ${
        active()
          ? glassOn()
            ? "border-glass-rim"
            : "bg-tab border-tab-border"
          : "border-transparent hover:bg-tab-hover"
      } ${fill() ? "flex-1 min-w-[120px] max-w-[320px]" : "w-[240px]"}`}
      style={{ flexShrink: 1, minWidth: 44, ...colorTransition(), ...(active() && glassOn() ? { backgroundColor: translucent(color("tab"), glassAlpha.tab) } : {}) }}
      onMouseEnter={() => hovered.set(true)}
      onMouseLeave={() => hovered.set(false)}
      onPress={(e: any) => {
        if (e?.clicks === 2) openPalette({ kind: "renameTab", tab: props.tab.id });
        else A.selectTab(props.tab.id);
      }}
      onContextMenu={() => menu()}
    >
      <TabIcon tab={props.tab} />
      {settings().showTabNumbers ? <Text class="text-[11px] text-fg-muted">{props.index + 1}</Text> : null}
      <Text class={`line-clamp-1 flex-1 text-[13px] ${active() ? "text-tab-foreground" : "text-tab-foreground-inactive"}`}>
        {title()}
      </Text>
      {props.tab.muted ? <Icon name="bellOff" size={12} tone="fg-muted" /> : null}
      {/* Rex: the selected tab ends in its menu (•••); a hovered tab offers Close. */}
      {hovered() ? (
        <IconButton testID={`tab-close-${props.index}`} icon="close" label="Close Tab" onPress={() => requestCloseTab(props.tab.id)} />
      ) : active() ? (
        <IconButton testID={`tab-more-${props.index}`} icon="dots" label="Tab Menu" onPress={() => menu()} />
      ) : (
        <View class="w-6" />
      )}
      {progress() != null ? <ProgressBar value={progress()!} class="absolute left-4 right-4 bottom-[3px]" /> : null}
    </View>
  );
}

async function closeOthers(keep: number) {
  const s = currentSession();
  if (!s) return;
  for (const t of s.tabs) if (t.id !== keep) await A.closeTab(t.id);
}

export function Toolbar() {
  const tabs = computed(() => currentSession()?.tabs ?? []);
  const mac = platform.os === "macos";
  const hidden = () => settings().toolbarBehavior === "hidden";
  return (
    <TitleBar class={`h-[46px] ${hidden() ? "hidden" : ""}`}>
      <View class="flex-1 h-full flex-row items-center gap-2.5" style={{ paddingLeft: mac ? 6 : 10, paddingRight: 8 }}>
        <SessionPill />
        {/* Under glass, Rex holds every tab in one glass capsule; the selected
            tab is a lighter pill inside it rather than a glass of its own. */}
        <View class="flex-1 flex-row items-center overflow-hidden px-1 -mx-1 py-1 -my-1">
          <View
            testID="tab-strip"
            class={`flex-row items-center gap-1.5 overflow-hidden ${glassOn() ? "rounded-full p-[3px]" : ""}`}
            style={{ flexShrink: 1, ...(glassOn() ? glassControl(false) : {}) }}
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
          <IconButton variant="toolbar" testID="toolbar-new-tab" icon="plus" label={hint("tab.new")} onPress={() => A.newTab()} />
        </View>
      </View>
    </TitleBar>
  );
}

export { paneInfo, layoutPanes };
