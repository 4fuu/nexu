// Nex: a client of the Nex session server, which owns sessions, their tabs,
// split layouts and terminals (`nexd`, or a server inside the app when none
// runs). Closing the window detaches; programs keep running in `nexd`.

import { startShellSync } from "./src/state/shell";
import { cleanup, effect, keymap, mount, untracked, View } from "nsh";
import { Window, type WindowRef } from "nsh/desktop";
import { currentSession, currentSessionId, reconcileSession, sessions, startRex, status, tabOfPane } from "./src/nex/client";
import * as A from "./src/nex/actions";
import { applyAppearance } from "./src/state/appearance";
import { bindingsOf, commands, setFullScreenToggle, setNoticeDismiss } from "./src/state/commands";
import { startNotifications } from "./src/state/notify";
import { startUpdates } from "./src/state/updates";
import { loadSettings, settings } from "./src/state/settings";
import { toasts } from "./src/state/toasts";
import { overlay, windowFocused } from "./src/state/ui";
import { color, glassAlpha, glassOn, translucent } from "./src/ui";
import { Toolbar } from "./src/workspace/Toolbar";
import { PaneArea } from "./src/workspace/Panes";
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
      if (all.length === 0 && !creating) {
        creating = true;
        A.newSession().finally(() => (creating = false));
        return;
      }
      reconcileSession();
    });
  });

  return (
    <View
      class={`flex-1 ${glassOn() ? "" : "bg-chrome"}`}
      // Glass: the whole window is one sheet of Liquid Glass (what is behind
      // the window shows through, blurred), lightly tinted with the chrome.
      style={
        glassOn()
          ? {
              glassEffect: "regular",
              glassTintColor: translucent(color("chrome"), glassAlpha.ground),
              backdropFilter: "blur(30px) saturate(1.4)",
              backgroundColor: "transparent",
            }
          : undefined
      }
      testID="workspace"
    >
      <Toolbar />
      <View class="flex-1 flex-row" style={{ paddingLeft: 8, paddingRight: 8, paddingBottom: 8 }}>
        <View class="flex-1">
          <PaneArea />
          <Onboarding />
        </View>
      </View>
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
        ref={(r) => (win = r)}
        title={title()}
        titleBar={{ style: "hidden", height: 46 }}
        minSize={{ width: 520, height: 320 }}
        transparent={glassOn()}
        backdrop="none"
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
