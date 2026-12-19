// The remaining Windows context menus, drawn in the app's own look
// (src/ui/menu) instead of the system's native Menu.popup: toolbar and
// sidebar tab menus, session menu, theme tiles, shortcuts configuration and
// the pane/terminal menu (which always targets the pane that was clicked).

import { expect, open, test, type App } from "nsh/test";

const BASE = { onboarded: true, revision: 8 } as const;

async function start(settings: object = {}, storage: object = {}, size = { width: 1000, height: 700 }): Promise<App> {
  const app = await open("../App.tsx", {
    platform: "windows",
    width: size.width,
    height: size.height,
    colorScheme: "dark",
    storage: {
      "nexu.settings.v1": JSON.stringify({ ...BASE, ...settings }),
      ...storage,
    },
  });
  await app.waitFor("id:pane-terminal", { timeout: 20000 });
  return app;
}

const stored = (app: App) => JSON.parse(app.storage()["nexu.settings.v1"] ?? "{}");

async function openSettings(app: App, page: string) {
  await app.keyboard.press("ctrl+,");
  await app.waitFor(`id:settings-nav-${page}`, { timeout: 10000 });
  await app.press(`id:settings-nav-${page}`);
  await app.waitFor(`id:page-${page}`);
}

test("the toolbar tab menu is drawn, keeps disabled and dynamic shortcuts, and blocks outside presses", async () => {
  const app = await start({ sidebarVisible: false, shortcuts: { "tab.moveBackward": "ctrl+alt+b" } });
  await app.press("id:tab-more-0");
  await app.waitFor("text:Rename Tab…");
  expect(app.menu()).toBe(null);
  expect(app.count("role:menu")).toBe(1);
  expect(app.texts()).toContain("Move Tab Left");
  expect(app.texts()).toContain("Close Other Tabs");
  expect(app.texts()).toContain("Ctrl+Alt+B");
  expect(app.enabled("text:Move Tab Left")).toBe(false);
  expect(app.enabled("text:Move Tab Right")).toBe(false);
  expect(app.enabled("text:Close Other Tabs")).toBe(false);
  await expect(app.press("text:Move Tab Left")).rejects.toMatchObject({ code: "ERR_NSH_TEST_DISABLED" });

  // Escape returns focus to the button that opened it, so Enter reopens it.
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("text:Rename Tab…"));
  await app.keyboard.press("enter");
  await app.waitFor("text:Rename Tab…");

  // A press outside closes the menu without pressing what is under it.
  await app.press("id:session-pill");
  await app.waitUntil(() => !app.shows("text:Rename Tab…"));
  expect(app.shows("id:session-sidebar")).toBe(false);

  // A second tab enables Move Tab Left / Close Other Tabs and moves the tab.
  await app.press("id:toolbar-new-tab");
  await app.waitFor("id:tab-1", { timeout: 10000 });
  await app.press("id:tab-more-1");
  await app.waitFor("text:Move Tab Left");
  expect(app.enabled("text:Move Tab Left")).toBe(true);
  expect(app.enabled("text:Move Tab Right")).toBe(false);
  expect(app.enabled("text:Close Other Tabs")).toBe(true);

  // Right-click opens at the pointer and Escape closes it.
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("text:Move Tab Left"));
  const tab = app.layout("id:tab-0")!;
  await app.rightClick("id:tab-0");
  await app.waitFor("text:Rename Tab…");
  const first = app.layout("id:tab-menu-rename")!;
  expect(Math.abs(first.x - (tab.x + tab.width / 2 + 5))).toBeLessThanOrEqual(2);
  expect(Math.abs(first.y - (tab.y + tab.height / 2 + 9))).toBeLessThanOrEqual(2);
  const item = app.layout("id:tab-menu-move-left")!;
  expect(item.x >= 0 && item.x + item.width <= 1000).toBe(true);
  expect(item.y >= 0 && item.y + item.height <= 700).toBe(true);
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("text:Move Tab Left"));
});

test("the sidebar tab and session menus are drawn from stable row triggers", async () => {
  const app = await start({ sidebarVisible: true, toolbarLayout: "left" });
  await app.waitFor("id:sidebar-tab-0", { timeout: 20000 });

  // Hovering the row swaps its more button for Close; the row still opens
  // the menu (the trigger is stable).
  await app.hover("id:sidebar-tab-0");
  await app.rightClick("id:sidebar-tab-0");
  await app.waitFor("text:Rename Tab…");
  expect(app.menu()).toBe(null);
  expect(app.texts()).toContain("Mute Tab");
  expect(app.texts()).toContain("Close Tab");
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("text:Rename Tab…"));

  await app.rightClick("id:sidebar-session-0");
  await app.waitFor("text:Rename Session…");
  expect(app.texts()).toContain("New Tab");
  expect(app.texts()).toContain("Close Session");
  await app.press("text:New Tab");
  await app.waitFor("id:sidebar-tab-1", { timeout: 10000 });
});

test("built-in and custom theme tiles open the drawn tile menu", async () => {
  const customThemes = {
    version: 1,
    themes: [
      {
        id: "custom-1",
        name: "Morning",
        background: "#fafafa",
        foreground: "#222222",
        cursor: "#222222",
        cursorText: "#fafafa",
        selection: "#ddeeff",
        selectionText: "#111111",
        ansi: Array.from({ length: 16 }, (_, i) => (i === 1 ? "#cc0000" : "#333333")),
      },
    ],
  };
  const app = await start({ sidebarVisible: false }, { "nexu.themes.v1": JSON.stringify(customThemes) });
  await openSettings(app, "themes");
  await app.waitFor("id:theme-tile-merino-light");
  await app.rightClick("id:theme-tile-merino-light");
  await app.waitFor("text:Duplicate…");
  expect(app.menu()).toBe(null);
  expect(app.count("text:Duplicate…")).toBe(1);
  expect(app.shows("text:Edit…")).toBe(false);
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("text:Duplicate…"));

  await app.waitFor("id:theme-tile-custom-1");
  await app.rightClick("id:theme-tile-custom-1");
  await app.waitFor("text:Edit…");
  expect(app.texts()).toContain("Duplicate…");
  expect(app.texts()).toContain("Delete…");
  // A press outside the menu closes it without selecting the tile under it.
  const beforeTheme = stored(app).darkTheme;
  await app.press("label:Merino Dark");
  await app.waitUntil(() => !app.shows("text:Edit…"));
  expect(stored(app).darkTheme).toBe(beforeTheme);
  await app.rightClick("id:theme-tile-custom-1");
  await app.waitFor("text:Edit…");
  await app.press("text:Edit…");
  await app.waitFor("text:Save & Apply", { timeout: 5000 });
});

test("custom theme delete still asks for confirmation", async () => {
  const customThemes = {
    version: 1,
    themes: [
      {
        id: "custom-1",
        name: "Morning",
        background: "#fafafa",
        foreground: "#222222",
        cursor: "#222222",
        cursorText: "#fafafa",
        selection: "#ddeeff",
        selectionText: "#111111",
        ansi: Array.from({ length: 16 }, (_, i) => (i === 1 ? "#cc0000" : "#333333")),
      },
    ],
  };
  const app = await start({ sidebarVisible: false }, { "nexu.themes.v1": JSON.stringify(customThemes) });
  app.onDialog((dialog) => {
    expect(dialog.title ?? "").toContain("Morning");
    return "Cancel";
  });
  await openSettings(app, "themes");
  await app.waitFor("id:theme-tile-custom-1");
  await app.rightClick("id:theme-tile-custom-1");
  await app.waitFor("text:Delete…");
  await app.press("text:Delete…");
  await app.waitUntil(() => app.dialogs().length === 1, { timeout: 5000 });
  expect(app.dialogs()[0].title ?? "").toContain("Morning");
  expect(app.storage()["nexu.themes.v1"] ?? "").toContain("Morning");
});

test("the shortcuts configuration menu is drawn, dynamic, and does not reset on outside presses", async () => {
  const app = await start({ sidebarVisible: false, shortcuts: { "pane.zoom": "ctrl+9" } });
  await openSettings(app, "shortcuts");
  await app.press("id:shortcuts-menu");
  await app.waitFor("id:shortcuts-reset");
  expect(app.menu()).toBe(null);
  expect(app.enabled("id:shortcuts-reset")).toBe(true);

  // A press outside closes the menu without navigating or resetting.
  await app.press("id:settings-nav-general");
  await app.waitUntil(() => !app.shows("id:shortcuts-reset"));
  expect(app.shows("id:page-shortcuts")).toBe(true);
  expect(Object.keys(stored(app).shortcuts ?? {})).toContain("pane.zoom");

  await app.press("id:shortcuts-menu");
  await app.waitFor("id:shortcuts-reset");
  await app.press("id:shortcuts-reset");
  await app.waitUntil(() => Object.keys(stored(app).shortcuts ?? {}).length === 0);
  await app.waitUntil(() => !app.shows("id:shortcuts-reset"));

  // With no overrides the single row is disabled and cannot run.
  await app.press("id:shortcuts-menu");
  await app.waitFor("id:shortcuts-reset");
  expect(app.enabled("id:shortcuts-reset")).toBe(false);
  await expect(app.press("id:shortcuts-reset")).rejects.toMatchObject({ code: "ERR_NSH_TEST_DISABLED" });
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("id:shortcuts-reset"));
  // Escape returns focus to the Configuration button.
  await app.keyboard.press("enter");
  await app.waitFor("id:shortcuts-reset");
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("id:shortcuts-reset"));
});

test("the terminal pane menu is drawn, targets the clicked pane, and stays in bounds", async () => {
  const app = await start({ sidebarVisible: false });
  await app.rightClick("id:pane-terminal");
  await app.waitFor("id:pane-menu-copy");
  expect(app.menu()).toBe(null);
  expect(app.count("role:menu")).toBe(1);
  expect(app.texts()).toContain("Split Right");
  expect(app.texts()).toContain("Find…");
  expect(app.texts()).toContain("Reset Terminal");
  expect(app.enabled("id:pane-menu-copy")).toBe(false);
  expect(app.enabled("text:Zoom Pane")).toBe(false);
  const item = app.layout("id:pane-menu-copy")!;
  expect(item.x >= 0 && item.x + item.width <= 1000).toBe(true);
  expect(item.y >= 0 && item.y + item.height <= 700).toBe(true);
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("id:pane-menu-copy"));

  // Header right-click opens the same menu synchronously.
  await app.rightClick("id:pane-header");
  await app.waitFor("id:pane-menu-copy");
  expect(app.menu()).toBe(null);
  await app.press("text:Find…");
  await app.waitFor("id:find-input", { timeout: 5000 });
});

test("the pane menu restores keyboard focus to the pane after an action and Escape", async () => {
  const app = await start({ sidebarVisible: false });
  await app.wait(1500);
  await app.type("id:pane-terminal", "printf '\\e]2;FOCUS_TITLE\\a'; echo FOCUSMARK; sleep 60 &");
  await app.keyboard.press("enter");
  await app.waitFor("text:FOCUS_TITLE", { timeout: 8000 });

  await app.rightClick("id:pane-terminal");
  await app.waitFor("id:pane-menu-copy");
  await app.press("text:Select All");
  await app.waitUntil(() => !app.shows("id:pane-menu-copy"));
  await app.keyboard.press("ctrl+shift+c");
  await app.waitUntil(() => (app.clipboard() ?? "").includes("FOCUSMARK"), { timeout: 5000 });

  // Put something else on the clipboard, then close the menu with Escape:
  // Ctrl+Shift+C copies the selection again only if the terminal has the
  // keyboard back.
  await app.keyboard.press("ctrl+shift+p");
  await app.type("id:palette-input", "copy version");
  await app.press("id:palette-row-app.copyVersion");
  await app.waitUntil(() => !(app.clipboard() ?? "").includes("FOCUSMARK"), { timeout: 5000 });
  await app.rightClick("id:pane-terminal");
  await app.waitFor("id:pane-menu-copy");
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("id:pane-menu-copy"));
  await app.keyboard.press("ctrl+shift+c");
  await app.waitUntil(() => (app.clipboard() ?? "").includes("FOCUSMARK"), { timeout: 5000 });
});

test("the pane menu walks with the keyboard, skipping disabled rows", async () => {
  const app = await start({ sidebarVisible: false });
  await app.rightClick("id:pane-terminal");
  await app.waitFor("id:pane-menu-copy");
  expect(app.enabled("id:pane-menu-copy")).toBe(false);
  // Copy is disabled, so Paste is the first enabled row focused on opening.
  expect(app.spanStyle("text:Paste").color).toBe("#ffffffff");
  await app.keyboard.press("down");
  await app.keyboard.press("enter");
  await app.waitUntil(() => !app.shows("id:pane-menu-copy"));
  // Select All ran through the menu: Copy becomes enabled for the selection.
  await app.rightClick("id:pane-terminal");
  await app.waitFor("id:pane-menu-copy");
  await app.waitUntil(() => app.enabled("id:pane-menu-copy"), { timeout: 5000 });
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("id:pane-menu-copy"));
});

test("the pane menu stays inside a small window and scrolls to its end", async () => {
  const app = await start({ sidebarVisible: false }, {}, { width: 520, height: 320 });
  await app.rightClick("id:pane-terminal");
  await app.waitFor("id:pane-menu-copy");
  const first = app.layout("id:pane-menu-copy")!;
  expect(first.x >= 4 && first.x + first.width <= 516).toBe(true);
  expect(first.y >= 4 && first.y + first.height <= 316).toBe(true);
  await app.scroll("id:pane-menu-copy", 2000);
  await app.wait(100);
  const last = app.layout("text:Reset Terminal")!;
  expect(last.x >= 0 && last.x + last.width <= 520).toBe(true);
  expect(last.y >= 0 && last.y + last.height <= 320).toBe(true);
  expect(last.clipped).toBe(false);
});

test("the pane menu splits, finds and copies in the right-clicked pane, not the focused one", async () => {
  const app = await start({ sidebarVisible: false });
  await app.press("label:Split Right (Ctrl+Shift+D)");
  await app.waitUntil(() => app.count("id:pane-header") === 2, { timeout: 10000 });
  await app.wait(1500);
  const area = app.layout("id:pane-area")!;
  const mid = area.x + area.width / 2;

  // The right pane is focused; splitting from the left terminal's menu must
  // add the split inside the left half.
  await app.rightClick("id:pane-terminal >> nth=0");
  await app.waitFor("id:pane-menu-copy");
  expect(app.enabled("text:Zoom Pane")).toBe(true);
  await app.press("text:Split Right");
  await app.waitUntil(() => app.count("id:pane-header") === 3, { timeout: 10000 });
  const headers = [0, 1, 2].map((i) => app.layout(`id:pane-header >> nth=${i}`)!);
  expect(headers.filter((h) => h.x + h.width / 2 < mid).length).toBe(2);

  // Find from the left pane's header opens its bar inside the left pane.
  const leftHeader = app.layout("id:pane-header >> nth=0")!;
  await app.rightClick("id:pane-header >> nth=0");
  await app.waitFor("id:pane-menu-copy");
  await app.press("text:Find…");
  await app.waitFor("id:find-bar");
  const bar = app.layout("id:find-bar")!;
  expect(Math.abs(bar.x + bar.width - (leftHeader.x + leftHeader.width - 10))).toBeLessThanOrEqual(2);
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("id:find-bar"));

  // Select all in the left pane, then focus the right pane (and select all
  // there too). Copy from the left pane's menu copies the left selection.
  const left = "id:pane-terminal >> nth=0";
  const right = "id:pane-terminal >> nth=2";
  await app.press("id:pane-header >> nth=0");
  await app.wait(150);
  await app.type(left, "printf '\\e]2;READY_LEFT\\a'; printf 'LEFT_COPY_MARK\\n'; sleep 60");
  await app.keyboard.press("enter");
  await app.waitFor("text:READY_LEFT", { timeout: 10000 });
  await app.press("id:pane-header >> nth=2");
  await app.wait(150);
  await app.type(right, "printf '\\e]2;READY_RIGHT\\a'; printf 'RIGHT_COPY_MARK\\n'; sleep 60");
  await app.keyboard.press("enter");
  await app.waitFor("text:READY_RIGHT", { timeout: 10000 });

  await app.rightClick(left);
  await app.waitFor("id:pane-menu-copy");
  await app.press("text:Select All");
  await app.rightClick(right);
  await app.waitFor("id:pane-menu-copy");
  await app.press("text:Select All");

  await app.rightClick(left);
  await app.waitFor("id:pane-menu-copy");
  await app.waitUntil(() => app.enabled("id:pane-menu-copy"), { timeout: 5000 });
  await app.press("id:pane-menu-copy");
  await app.waitUntil(() => (app.clipboard() ?? "").includes("LEFT_COPY_MARK"), { timeout: 5000 });
  expect(app.clipboard() ?? "").not.toContain("RIGHT_COPY_MARK");
  await app.waitUntil(() => !app.shows("id:pane-menu-copy"));
});
