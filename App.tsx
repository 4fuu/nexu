// Nex: a client of the Nex session server, which owns sessions, their tabs,
// split layouts and terminals (`nexd`, or a server inside the app when none
// runs). Closing the window detaches; programs keep running in `nexd`.

import { startShellSync } from "./src/state/shell";
import { cleanup, computed, effect, keymap, mount, platform, untracked, View } from "nsh";
import { Nex } from "nex-native";
import { Window, type WindowRef } from "nsh/desktop";
import { currentSession, currentSessionId, reconcileSession, sessions, startRex, status, tabOfPane } from "./src/nex/client";
import * as A from "./src/nex/actions";
import { applyAppearance } from "./src/state/appearance";
import { bindingsOf, commands, setFullScreenToggle, setNoticeDismiss } from "./src/state/commands";
import { startNotifications } from "./src/state/notify";
import { startUpdates } from "./src/state/updates";
import { loadSettings, settings } from "./src/state/settings";
import { toasts } from "./src/state/toasts";
import { mainWindow, overlay, ownWindowControls, windowFocused } from "./src/state/ui";
import { color, glassGround, glassOn, windowMaterial } from "./src/ui";
import { Toolbar } from "./src/workspace/Toolbar";
import { PaneArea } from "./src/workspace/Panes";
import { SessionSidebar } from "./src/workspace/Sidebar";


/** Whether the sidebar layout is on. A boolean of its own: the layout
 * switch must not follow every setting (`settings()` is a new object each
 * time one changes), or any change would rebuild the workspace, its
 * terminals and the onboarding's step with it. */
const sidebarOpen = computed(() => settings().sidebarVisible);
import { CommandPalette } from "./src/overlays/CommandPalette";
import { SessionSwitcher } from "./src/overlays/SessionSwitcher";
import { ActivityPopover } from "./src/overlays/ActivityPopover";
import { ConfirmClose, Toasts } from "./src/overlays/Notices";
import { SettingsWindow } from "./src/settings/SettingsWindow";
import { DiagnosticsWindow } from "./src/diagnostics/DiagnosticsWindow";
import { loadCustomThemes } from "./src/state/customThemes";
import { tabTitle } from "./src/workspace/titles";
import { Onboarding } from "./src/onboarding/Onboarding";

function showPane(pane: number) {
  const where = tabOfPane(pane);
  if (!where) return;
  currentSessionId.set(where.session.id);
  A.selectTab(where.tab.id);
  A.focusPane(pane);
}

/** Every command's keystrokes, bound app-wide and rebound when Settings
 * changes them. */
function bindShortcuts() {
  effect(() => {
    settings().shortcuts;
    untracked(() => {
      const table: Record<string, (e: { keystroke: string }) => void> = {};
      for (const c of commands) {
        for (const k of bindingsOf(c)) {
          // The first command bound to a key performs it.
          if (table[k]) continue;
          table[k] = () => {
            if (c.enabled && !c.enabled()) return;
            c.run();
          };
        }
      }
      for (const [k, run] of Object.entries(table)) {
        try {
          cleanup(keymap.bind(k, run, { when: "always", overFocused: true }));
        } catch {
          // A keystroke the platform keeps for itself is left unbound.
        }
      }
      // Windows' shell takes most Win+key combinations before the window
      // sees them: the app takes its Super shortcuts (Omarchy's) with a
      // keyboard hook while one of its windows is in front. Win+Space stays
      // the system's: it switches the input method.
      if (platform.os === "windows") {
        const isSuper = (k: string) => /(^|\+)(super|win|cmd)\+/i.test(k);
        const superKeys = Object.keys(table).filter((k) => isSuper(k) && !/\+space$/i.test(k));
        if (superKeys.length > 0) {
          const stop = Nex.captureSuperKeys(superKeys, (k: string) => table[k]?.({ keystroke: k }));
          cleanup(() => void stop.then((s) => s()));
        }
      }
    });
  });
}

function Workspace() {
  // The window shows a session: the most recently active, or a new one
  // once connected to a server that has none.
  let creating = false;
  effect(() => {
    const st = status();
    const all = sessions();
    untracked(() => {
      if (st.state !== "connected") return;
      if (all.length === 0) {
        // One at a time: the request answers before the model shows the new
        // session, so `creating` holds until a session is there (or the
        // request failed), or a second one would start.
        if (!creating) {
          creating = true;
          A.newSession().then((id) => {
            if (id == null) creating = false;
          }, () => (creating = false));
        }
        return;
      }
      creating = false;
      reconcileSession();
    });
  });

  return (
    <View
      class={`flex-1 ${glassOn() ? "" : "bg-chrome"}`}
      // Glass: the whole window is one sheet of glass (what is behind the
      // window shows through, blurred), lightly tinted with the chrome.
      style={glassOn() ? glassGround(color("chrome")) : undefined}
      testID="workspace"
    >
      {sidebarOpen() ? (
        // Rex's sidebar layout: the sidebar the window's full height, the
        // panes from the window's top beside it, no toolbar above them.
        <View class="flex-1 flex-row">
          <SessionSidebar />
          <View class="flex-1" style={{ paddingTop: 8, paddingRight: 8, paddingBottom: 8 }}>
            <PaneArea windowControls={ownWindowControls} />
            <Onboarding />
          </View>
        </View>
      ) : (
        <>
          <Toolbar />
          <View class="flex-1 flex-row" style={{ paddingLeft: 8, paddingRight: 8, paddingBottom: 8 }}>
            <View class="flex-1">
              <PaneArea windowControls={false} />
              <Onboarding />
            </View>
          </View>
        </>
      )}
      <If when={overlay()?.kind === "palette"}>
        <CommandPalette />
      </If>
      <If when={overlay()?.kind === "switcher"}>
        <SessionSwitcher />
      </If>
      <If when={overlay()?.kind === "activity"}>
        <ActivityPopover />
      </If>
      <Toasts onShowPane={showPane} />
      <ConfirmClose />
    </View>
  );
}

function App() {
  let win: WindowRef | undefined;
  loadSettings();
  void loadCustomThemes();
  applyAppearance();
  bindShortcuts();
  startNotifications(showPane);
  startRex();
  startShellSync();
  startUpdates();
  setFullScreenToggle(() => {
    const w = win as any;
    w?.toggleFullScreen?.() ?? w?.setFullScreen?.(!w?.state?.().fullScreen);
  });
  setNoticeDismiss(() => toasts.set([]));

  const title = () => {
    const s = currentSession();
    const t = s?.tabs.find((x) => x.id === s.active_tab);
    return t && s ? `${tabTitle(t)} - ${s.name}` : "Nex";
  };

  return (
    <>
      <Window
        id="main"
        ref={(r) => {
          win = r;
          mainWindow.set(r);
        }}
        title={title()}
        // macOS keeps its traffic lights in a hidden title bar (with the
        // sidebar, the panes' headers are the top edge: 8 + 32 pt);
        // elsewhere the window is frameless and draws its own buttons.
        titleBar={ownWindowControls ? undefined : { style: "hidden", height: sidebarOpen() ? 40 : 46 }}
        frame={ownWindowControls ? "none" : undefined}
        minSize={{ width: 520, height: 320 }}
        // Where the user left it: its place, size and mode, kept under its id.
        restoreBounds
        transparent={windowMaterial().transparent}
        backdrop={windowMaterial().backdrop}
        onFocusChange={(e) => windowFocused.set(e.focused)}
      >
        <Workspace />
      </Window>
      <SettingsWindow />
      <DiagnosticsWindow />
    </>
  );
}

mount(App);
