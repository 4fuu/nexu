// Rex Diagnostics (⇧⌘, / Ctrl+Shift+,): a window of its own, 960 × 640,
// Rex's layout: a 144 pt sidebar of pages (Rex Binary, Rex Server, Rex API,
// Network) whose selection is an accent capsule, the content under a
// transparent title bar (page name over "Diagnostics", a pill of page
// actions and the inspector toggle at the right), and a 279 pt inspector
// column. Only what this app really knows is shown: Rex's RexSync and GPU
// pages have nothing to report here and are left out.

import { effect, platform, Scroll, Text, View, type JSX } from "nsh";
import { TitleBar } from "nsh/base";
import { Window } from "nsh/desktop";
import { status } from "../rex/client";
import { diagnosticsOpen } from "../state/ui";
import { IconButton, NavItem, PillDivider, ToolbarPill, type IconName } from "../ui";
import { RexApiInspector, RexApiPage } from "./ApiPage";
import { NetworkInspector, NetworkPage } from "./NetworkPage";
import { refreshServerInfo, RexBinaryInspector, RexBinaryPage, RexServerInspector, RexServerPage, stopServer } from "./ServerPages";
import { clearNet, diagPage, inspectorOpen, refreshNet, sidebarOpen, type DiagPage } from "./state";

const PAGES: { id: DiagPage; title: string; icon: IconName }[] = [
  { id: "binary", title: "Rex Binary", icon: "terminal" },
  { id: "server", title: "Rex Server", icon: "server" },
  { id: "api", title: "Rex API", icon: "globe" },
  { id: "network", title: "Network", icon: "activity" },
];

const title = () => PAGES.find((p) => p.id === diagPage())?.title ?? "Diagnostics";

function Sidebar() {
  return (
    <View
      testID="diag-sidebar"
      class="w-[144px] bg-panel border-r border-panel-border px-2.5 gap-0"
      style={{ paddingTop: platform.os === "macos" ? 52 : 14 }}
    >
      {PAGES.map((p) => (
        <NavItem icon={p.icon} label={p.title} selected={diagPage() === p.id} onPress={() => diagPage.set(p.id)} testID={`diag-nav-${p.id}`} />
      ))}
    </View>
  );
}

/** The page's own actions in the title bar's pill. */
function PageActions() {
  return (
    <>
      {diagPage() === "server" ? (
        <>
          <IconButton icon="stop" label="Stop Server" disabled={status().state !== "connected"} onPress={stopServer} testID="diag-toolbar-stop" />
          <PillDivider />
          <IconButton icon="refresh" label="Refresh Server Info" disabled={status().state !== "connected"} onPress={() => void refreshServerInfo()} />
        </>
      ) : null}
      {diagPage() === "network" ? <IconButton icon="clear" label="Clear Trace" onPress={clearNet} /> : null}
    </>
  );
}

function Header() {
  return (
    <TitleBar class="h-[52px]">
      <View class="flex-1 h-full flex-row items-center gap-3 pl-3 pr-3">
        <IconButton
          icon="sidebar"
          label={sidebarOpen() ? "Hide Sidebar" : "Show Sidebar"}
          variant="toolbar"
          onPress={() => sidebarOpen.set(!sidebarOpen())}
          testID="diag-sidebar-toggle"
        />
        <View class="flex-1">
          <Text role="header" class="text-[13px] font-bold text-foreground">
            {title()}
          </Text>
          <Text class="text-[11px] text-fg-secondary">Diagnostics</Text>
        </View>
        {diagPage() === "server" || diagPage() === "network" ? (
          <ToolbarPill>
            <PageActions />
          </ToolbarPill>
        ) : null}
        <ToolbarPill>
          <IconButton
            icon="info"
            label={inspectorOpen() ? "Hide Inspector" : "Show Inspector"}
            pressed={inspectorOpen()}
            onPress={() => inspectorOpen.set(!inspectorOpen())}
            testID="diag-inspector-toggle"
          />
        </ToolbarPill>
      </View>
    </TitleBar>
  );
}

function Page(): JSX.Element {
  return (
    <>
      {diagPage() === "binary" ? <RexBinaryPage /> : null}
      {diagPage() === "server" ? <RexServerPage /> : null}
      {diagPage() === "api" ? <RexApiPage /> : null}
    </>
  );
}

function Inspector() {
  return (
    <View testID="diag-inspector" class="w-[279px] bg-card border-l border-separator">
      <Scroll class="flex-1">
        <View class="px-2.5 pt-2 pb-6">
          {diagPage() === "binary" ? <RexBinaryInspector /> : null}
          {diagPage() === "server" ? <RexServerInspector /> : null}
          {diagPage() === "api" ? <RexApiInspector /> : null}
          {diagPage() === "network" ? <NetworkInspector /> : null}
        </View>
      </Scroll>
    </View>
  );
}

/** The window's content (also mounted alone by the headless test). */
export function DiagnosticsContent() {
  // The trace and the server's facts are read while the window is open.
  effect(() => {
    if (!diagnosticsOpen()) return;
    refreshNet();
    const timer = setInterval(refreshNet, 500);
    return () => clearInterval(timer);
  });
  effect(() => {
    if (diagnosticsOpen() && status().state === "connected") void refreshServerInfo();
  });
  return (
    <View class="flex-1 flex-row bg-background" testID="diagnostics-window">
      {sidebarOpen() ? <Sidebar /> : null}
      <View class="flex-1">
        <Header />
        <View class="flex-1 flex-row">
          {diagPage() === "network" ? (
            <NetworkPage />
          ) : (
            <Scroll class="flex-1">
              <View class={`self-center w-full ${inspectorOpen() ? "px-2" : "max-w-[704px] px-4"} pt-3 pb-8`}>
                <Page />
              </View>
            </Scroll>
          )}
          {inspectorOpen() ? <Inspector /> : null}
        </View>
      </View>
    </View>
  );
}

export function DiagnosticsWindow() {
  return (
    <Window
      id="diagnostics"
      open={diagnosticsOpen()}
      onOpenChange={(e) => diagnosticsOpen.set(e.open)}
      title={`Rex Diagnostics - ${title()}`}
      titleBar={{ style: "hidden", height: 52 }}
      defaultSize={{ width: 960, height: 640 }}
      minSize={{ width: 760, height: 480 }}
      closeOnEscape
    >
      <DiagnosticsContent />
    </Window>
  );
}
