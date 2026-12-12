// Settings (⌘,): a window of its own, 816 × 850, Rex's layout: a 214 pt
// sidebar (search, the server's status row, then the categories) and the
// detail area (back/forward, the page title, 560 pt of grouped cards).
// Only settings this app honors are shown.

import { computed, platform, Scroll, signal, Text, View } from "nsh";
import { TitleBar } from "nsh/base";
import { Window } from "nsh/desktop";
import { status } from "../rex/client";
import { settingsOpen, settingsPage } from "../state/ui";
import { AppIcon, Icon, IconButton, PanelSearch, type IconName } from "../ui";
import { InterfacePage, PanesPage, TabsPage } from "./InterfacePages";
import { ThemesPage } from "./ThemesPage";
import { TerminalPage } from "./TerminalPage";
import { ShortcutsPage } from "./ShortcutsPage";
import { NotificationsPage, StatusPage } from "./NotificationsPages";
import { DeveloperPage, ServerPage } from "./ServerPages";

type Tone = Parameters<typeof AppIcon>[0]["tone"];

interface PageDef {
  id: string;
  title: string;
  icon: IconName;
  tone: Tone;
  /** Shown in the sidebar (sub-pages keep their parent selected). */
  parent?: string;
  keywords?: string;
}

export const PAGES: PageDef[] = [
  { id: "server", title: "Server", icon: "server", tone: "server", keywords: "rexd stop address clients" },
  { id: "interface", title: "Interface", icon: "window", tone: "interface", keywords: "appearance color scheme toolbar panes animation" },
  { id: "tabs", title: "Tabs", icon: "window", tone: "interface", parent: "interface", keywords: "tab icons fill numbers" },
  { id: "panes", title: "Panes", icon: "window", tone: "interface", parent: "interface", keywords: "padding fade focus follows mouse closing" },
  { id: "themes", title: "Themes", icon: "palette", tone: "themes", keywords: "color theme dark light tint" },
  { id: "terminal", title: "Terminal", icon: "terminal", tone: "terminal", keywords: "font cursor contrast selection links" },
  { id: "shortcuts", title: "Shortcuts", icon: "command", tone: "shortcuts", keywords: "keys keybinding record" },
  { id: "notifications", title: "Notifications", icon: "bell", tone: "notifications", keywords: "activity sounds status working blocked error done" },
  { id: "status:working", title: "Working", icon: "bell", tone: "notifications", parent: "notifications" },
  { id: "status:blocked", title: "Blocked", icon: "bell", tone: "notifications", parent: "notifications" },
  { id: "status:error", title: "Error", icon: "bell", tone: "notifications", parent: "notifications" },
  { id: "status:done", title: "Done", icon: "bell", tone: "notifications", parent: "notifications" },
  { id: "developer", title: "Developer", icon: "hammer", tone: "developer", keywords: "diagnostics debug version" },
];

const GROUPS = [["interface", "themes"], ["terminal", "shortcuts", "notifications"], ["developer"]];

/** Back/forward history of the pages visited. */
const history = signal<string[]>([]);
const forward = signal<string[]>([]);

export function goTo(page: string) {
  if (page === settingsPage()) return;
  history.update((h) => [...h, settingsPage()]);
  forward.set([]);
  settingsPage.set(page);
}

function back() {
  const h = history();
  if (h.length === 0) return;
  forward.update((f) => [settingsPage(), ...f]);
  settingsPage.set(h[h.length - 1]);
  history.set(h.slice(0, -1));
}

function fwd() {
  const f = forward();
  if (f.length === 0) return;
  history.update((h) => [...h, settingsPage()]);
  settingsPage.set(f[0]);
  forward.set(f.slice(1));
}

function SidebarRow(props: { page: PageDef }) {
  const selected = () => {
    const cur = PAGES.find((p) => p.id === settingsPage());
    return settingsPage() === props.page.id || cur?.parent === props.page.id;
  };
  return (
    <View
      testID={`settings-nav-${props.page.id}`}
      role="tab"
      accessibilityLabel={props.page.title}
      accessibilityState={{ selected: selected() }}
      class={`h-8 flex-row items-center gap-2 px-1.5 rounded-[8px] ${selected() ? "bg-sidebar-primary" : "hover:bg-tab-hover"}`}
      onPress={() => goTo(props.page.id)}
    >
      <AppIcon icon={props.page.icon} tone={props.page.tone} />
      <Text class={`text-[13px] text-foreground ${selected() ? "font-semibold" : ""}`}>{props.page.title}</Text>
    </View>
  );
}

function Sidebar() {
  const query = signal("");
  const matches = computed(() => {
    const q = query().trim().toLowerCase();
    if (!q) return null;
    return PAGES.filter((p) => `${p.title} ${p.keywords ?? ""}`.toLowerCase().includes(q));
  });
  const st = status;
  return (
    <View class="w-[214px] bg-sidebar px-2 gap-3.5" style={{ paddingTop: platform.os === "macos" ? 52 : 14 }}>
      <PanelSearch placeholder="Search Settings" value={query()} onChange={(v) => query.set(v)} alt testID="settings-search" />
      <If
        when={matches()}
        else={
          <View class="gap-3">
            <View
              class={`h-10 flex-row items-center gap-2 px-1.5 rounded-[8px] ${settingsPage() === "server" ? "bg-sidebar-primary" : "bg-muted"}`}
              onPress={() => goTo("server")}
              role="tab"
              accessibilityLabel="Server"
            >
              <View class="w-7 h-7 rounded-full bg-chart-2 items-center justify-center">
                <Icon name="server" size={14} tone="selection-row-foreground" />
              </View>
              <View>
                <Text class="text-[13px] font-semibold text-foreground">Server</Text>
                <Text class="text-[11px] text-fg-muted">
                  {st().state === "connected" ? "Running" : st().state === "connecting" ? "Connecting…" : "Not connected"}
                </Text>
              </View>
            </View>
            {GROUPS.map((g) => (
              <View class="gap-0">
                {g.map((id) => (
                  <SidebarRow page={PAGES.find((p) => p.id === id)!} />
                ))}
              </View>
            ))}
          </View>
        }
      >
        {(list) => (
          <View>
            {list().length === 0 ? <Text class="text-[12px] text-fg-muted px-2">No Results</Text> : null}
            {list().map((p) => (
              <SidebarRow page={p} />
            ))}
          </View>
        )}
      </If>
    </View>
  );
}

function Page() {
  const id = () => settingsPage();
  return (
    <>
      {id() === "server" ? <ServerPage /> : null}
      {id() === "interface" ? <InterfacePage /> : null}
      {id() === "tabs" ? <TabsPage /> : null}
      {id() === "panes" ? <PanesPage /> : null}
      {id() === "themes" ? <ThemesPage /> : null}
      {id() === "terminal" ? <TerminalPage /> : null}
      {id() === "shortcuts" ? <ShortcutsPage /> : null}
      {id() === "notifications" ? <NotificationsPage /> : null}
      {id().startsWith("status:") ? <StatusPage kind={id().slice(7) as any} /> : null}
      {id() === "developer" ? <DeveloperPage /> : null}
    </>
  );
}

export function SettingsWindow() {
  const title = () => PAGES.find((p) => p.id === settingsPage())?.title ?? "Settings";
  return (
    <Window
      id="settings"
      open={settingsOpen()}
      onOpenChange={(e) => settingsOpen.set(e.open)}
      title={`Settings - ${title()}`}
      titleBar={{ style: "hidden", height: 52 }}
      minSize={{ width: 720, height: 520 }}
      closeOnEscape
    >
      <View class="flex-1 flex-row bg-settings-detail" testID="settings-window">
        <Sidebar />
        <View class="flex-1">
          <TitleBar class="h-[52px]">
            <View class="flex-1 h-full flex-row items-center gap-3 px-2">
              <View class="flex-row items-center h-[35px] rounded-full bg-nav-pill px-1">
                <IconButton icon="chevronLeft" label="Back" disabled={history().length === 0} onPress={back} />
                <View class="w-px h-4 bg-nav-pill-border" />
                <IconButton icon="chevronRight" label="Forward" disabled={forward().length === 0} onPress={fwd} />
              </View>
              <Text role="header" class="text-[15px] font-bold text-foreground">
                {title()}
              </Text>
            </View>
          </TitleBar>
          <Scroll class="flex-1">
            <View class="self-center w-full max-w-[600px] px-5 pt-3 pb-8">
              <Page />
            </View>
          </Scroll>
        </View>
      </View>
    </Window>
  );
}
