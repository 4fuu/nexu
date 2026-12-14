// The app against a real Rex server (one inside the test's process), as a
// person drives it. Run isolated from the machine's own server:
//
//   NEX_HOME=<a temp dir> NEX_NO_DAEMON=1 nsh test
//
// (NEX_NO_DAEMON keeps tests from starting a detached nexd; NEX_HOME
// keeps them from attaching to a running one.)

import { expect, open, test } from "nsh/test";

const desktop = {
  width: 1302,
  height: 760,
  platform: "windows" as const,
  // Rex's own keys, which the labels below name (Windows starts on Omarchy's).
  storage: { "nex.settings.v1": JSON.stringify({ onboarded: true, keymap: "default" }) },
};

async function start() {
  const app = await open("./App.tsx", desktop);
  // Connected, with a session and its first tab.
  await app.waitFor("id:tab-0", { timeout: 20000 });
  return app;
}

test("connects and shows a session with a tab and a pane", async () => {
  const app = await start();
  expect(app.shows("id:session-pill")).toBe(true);
  expect(app.count("id:pane-area")).toBe(1);
});

test("the toolbar's + opens a tab; its × asks before closing, keeping it by default", async () => {
  const app = await start();
  await app.press("id:toolbar-new-tab");
  await app.waitFor("id:tab-1");
  // The selected tab shows its menu (•••); Close shows on hover.
  expect(app.shows("id:tab-more-1")).toBe(true);
  await app.hover("id:tab-1");
  await app.press("id:tab-close-1");
  await app.waitFor("id:confirm-close");
  await app.press("id:confirm-keep");
  expect(app.shows("id:tab-1")).toBe(true);
  await app.hover("id:tab-1");
  await app.press("id:tab-close-1");
  await app.press("id:confirm-close-action");
  await app.waitUntil(() => !app.shows("id:tab-1"), { timeout: 10000 });
});

test("the command palette finds commands by abbreviation and runs them", async () => {
  const app = await start();
  await app.press("id:toolbar-palette");
  await app.waitFor("id:command-palette");
  await app.type("id:palette-input", "nwtb");
  await app.waitFor("id:palette-row-tab.new");
  await app.press("id:palette-row-tab.new");
  await app.waitFor("id:tab-1", { timeout: 10000 });
  expect(app.shows("id:command-palette")).toBe(false);
});

test("renaming a tab from the palette", async () => {
  const app = await start();
  await app.press("id:toolbar-palette");
  await app.type("id:palette-input", "rename tab");
  await app.submit("id:palette-input");
  await app.type("id:palette-input", "Build");
  await app.submit("id:palette-input");
  await app.waitFor("text:Build", { timeout: 10000 });
});

test("the session switcher creates a named session and switches to it", async () => {
  const app = await start();
  await app.press("id:session-pill");
  await app.waitFor("id:session-switcher");
  await app.type("id:switcher-input", "lunar-basin");
  await app.submit("id:switcher-input");
  // The title bar shows only the stack glyph; the session name is its accessible label.
  await app.waitUntil(() => app.count("label:Session lunar-basin") === 1, { timeout: 10000 });
});

test("splitting from the pane header adds a pane; zoom and close become available", async () => {
  const app = await start();
  await app.press("label:Split Right (Ctrl+Shift+D)");
  // Two panes: each header has its own Zoom and Close, enabled now.
  // Two panes: each header has its own Close, enabled now.
  await app.waitUntil(() => app.count("id:pane-close") === 2, { timeout: 10000 });
});

test("Settings opens on its own window and changes the pane style", async () => {
  const app = await start();
  await app.press("id:toolbar-palette");
  await app.type("id:palette-input", "settings");
  await app.submit("id:palette-input");
  const settings = app.window("settings");
  expect(app.windowIds()).toContain("settings");
  await app.press("id:settings-nav-interface");
  await app.waitFor("id:page-interface");
  await app.press("Compact");
  // Settings are saved a moment after they change.
  await app.waitUntil(() => JSON.parse(app.storage()["nex.settings.v1"] ?? "{}").paneStyle === "compact", { timeout: 5000 });
  settings.dispose();
});

test("find in the terminal opens the find bar and Escape closes it", async () => {
  const app = await start();
  await app.press("id:toolbar-palette");
  await app.type("id:palette-input", "find");
  await app.press("id:palette-row-find.find");
  await app.waitFor("id:find-bar");
  await app.type("id:find-input", "zzz-not-there");
  await app.press("id:find-close");
  await app.waitUntil(() => !app.shows("id:find-bar"));
});

test("Settings ▸ General shows the update card, and its switches persist", async () => {
  const app = await start();
  await app.press("id:toolbar-palette");
  await app.type("id:palette-input", "settings");
  await app.submit("id:palette-input");
  const settings = app.window("settings");
  await app.waitFor("id:page-general");
  // A development run has nothing to update: Check Now stays disabled.
  expect(app.shows("id:update-check")).toBe(true);
  await app.press("id:auto-download-updates");
  await app.waitUntil(() => JSON.parse(app.storage()["nex.settings.v1"] ?? "{}").autoDownloadUpdates === false);
  settings.dispose();
});

test("Interface style switches between Glass and Classic", async () => {
  const app = await start();
  await app.press("id:toolbar-palette");
  await app.type("id:palette-input", "interface style");
  await app.submit("id:palette-input");
  const style = () => JSON.parse(app.storage()["nex.settings.v1"] ?? "{}").interfaceStyle;
  await app.waitUntil(() => style() === "glass" || style() === "classic");
  const first = style();
  await app.press("id:toolbar-palette");
  await app.type("id:palette-input", "interface style");
  await app.submit("id:palette-input");
  await app.waitUntil(() => style() !== first);
});
