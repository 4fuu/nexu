// Settings (⌘,): a window of its own, 816 × 850, Rex's layout: a 214 pt
// sidebar (search, then the categories) and the
// detail area (back/forward, the page title, 560 pt of grouped cards).
// Only settings this app honors are shown.

import { computed, platform, Scroll, signal, Text, View } from "nsh";
import { TitleBar } from "nsh/base";
import { Window } from "nsh/desktop";
import { settingsOpen, settingsPage } from "../state/ui";
import { AppIcon, IconButton, NavPill, SearchField, type IconName } from "../ui";
import { InterfacePage, PanesPage, TabsPage } from "./InterfacePages";
import { ThemesPage } from "./ThemesPage";
import { AdvancedFontPage, TerminalPage } from "./TerminalPage";
import { ShortcutsPage, shortcutsMenu } from "./ShortcutsPage";
import { NotificationsPage, StatusPage } from "./NotificationsPages";
import { DeveloperPage } from "./DeveloperPage";
import { GeneralPage } from "./GeneralPage";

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
  { id: "general", title: "General", icon: "gear", tone: "general", keywords: "update version check install automatic" },
  { id: "interface", title: "Interface", icon: "window", tone: "interface", keywords: "appearance color scheme toolbar panes animation" },
  { id: "tabs", title: "Tabs", icon: "window", tone: "interface", parent: "interface", keywords: "tab icons fill numbers" },
  { id: "panes", title: "Panes", icon: "window", tone: "interface", parent: "interface", keywords: "padding fade focus follows mouse closing" },
  { id: "themes", title: "Themes", icon: "palette", tone: "themes", keywords: "color theme dark light tint" },
  { id: "terminal", title: "Terminal", icon: "terminal", tone: "terminal", keywords: "font cursor contrast selection links" },
  { id: "terminal:font", title: "Advanced Font Settings", icon: "terminal", tone: "terminal", parent: "terminal", keywords: "character spacing fallback fonts" },
  { id: "shortcuts", title: "Shortcuts", icon: "command", tone: "shortcuts", keywords: "keys keybinding record" },
  { id: "notifications", title: "Notifications", icon: "bell", tone: "notifications", keywords: "activity sounds status working blocked error done" },
  { id: "status:working", title: "Working", icon: "bell", tone: "notifications", parent: "notifications" },
  { id: "status:blocked", title: "Blocked", icon: "bell", tone: "notifications", parent: "notifications" },
  { id: "status:error", title: "Error", icon: "bell", tone: "notifications", parent: "notifications" },
  { id: "status:done", title: "Done", icon: "bell", tone: "notifications", parent: "notifications" },
  { id: "developer", title: "Developer", icon: "hammer", tone: "developer", keywords: "diagnostics debug version" },
];

const GROUPS = [["general"], ["interface", "themes"], ["terminal", "shortcuts", "notifications"], ["developer"]];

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
  return (
    <View class="w-[214px] bg-sidebar px-2 gap-3.5" style={{ paddingTop: platform.os === "macos" ? 52 : 14 }}>
      <SearchField sidebar placeholder="Search Settings" value={query()} onChange={(v) => query.set(v)} testID="settings-search" />
      <If
        when={matches()}
        else={
          <View class="gap-3">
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
      {id() === "general" ? <GeneralPage /> : null}
      {id() === "interface" ? <InterfacePage /> : null}
      {id() === "tabs" ? <TabsPage /> : null}
      {id() === "panes" ? <PanesPage /> : null}
      {id() === "themes" ? <ThemesPage /> : null}
      {id() === "terminal" ? <TerminalPage /> : null}
      {id() === "terminal:font" ? <AdvancedFontPage /> : null}
      {id() === "shortcuts" ? <ShortcutsPage /> : null}
      {id() === "notifications" ? <NotificationsPage /> : null}
      {id().startsWith("status:") ? <StatusPage kind={id().slice(7) as any} /> : null}
      {id() === "developer" ? <DeveloperPage /> : null}
    </>
  );
}

/** The detail's title bar: back/forward, the page title and, on
 * Shortcuts, the Configuration menu (TitleBar keeps clear of the
 * window controls itself). */
function DetailTitleBar(props: { title: string }) {
  return (
    <TitleBar class="h-[52px]">
      <View class="flex-1 h-full flex-row items-center gap-3 pl-2.5 pr-2">
        <NavPill canBack={history().length > 0} canForward={forward().length > 0} onBack={back} onForward={fwd} />
        <Text role="header" class="flex-1 text-[15px] font-bold text-foreground">
          {props.title}
        </Text>
        {settingsPage() === "shortcuts" ? (
          <IconButton variant="toolbar" icon="dots" label="Configuration" testID="shortcuts-menu" onPress={() => void shortcutsMenu()} />
        ) : null}
      </View>
    </TitleBar>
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
      defaultSize={{ width: 816, height: 850 }}
      minSize={{ width: 720, height: 520 }}
      closeOnEscape
    >
      <View class="flex-1 flex-row bg-settings-detail" testID="settings-window">
        <Sidebar />
        <View class="flex-1">
          <DetailTitleBar title={title()} />
          <Scroll class="flex-1" testID="settings-scroll">
            <View class="self-center w-full max-w-[600px] px-5 pt-3 pb-8">
              <Page />
            </View>
          </Scroll>
        </View>
      </View>
    </Window>
  );
}
