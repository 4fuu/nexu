// Pane menus in apps that take the mouse (Claude Code's full-screen view):
// Copy stays bound to the terminal's own selection, while an explicit
// Send Ctrl+C action targets the clicked pane in both the native and drawn
// menus. Opening or closing the menu, or Copy without a selection, never
// sends Ctrl+C.

import { expect, open, test, type App } from "nsh/test";

const BASE = { onboarded: true, keymap: "default", revision: 8, sidebarVisible: false } as const;

async function start(platform: "windows" | "macos"): Promise<App> {
  const app = await open("../App.tsx", {
    platform,
    width: 1000,
    height: 700,
    colorScheme: "dark",
    storage: { "nexu.settings.v1": JSON.stringify(BASE) },
  });
  await app.waitFor("id:pane-terminal", { timeout: 20000 });
  // A fresh session isolates this test from panes earlier tests left behind.
  const session = app.accessibility("id:session-pill")?.label;
  await app.keyboard.press(platform === "macos" ? "cmd+shift+n" : "ctrl+shift+n");
  await app.waitUntil(
    () => app.accessibility("id:session-pill")?.label !== session && app.count("id:pane-terminal") === 1,
    { timeout: 15000 },
  );
  await app.wait(300);
  return app;
}

/** Enables mouse tracking, then waits in raw mode for one byte. The pane
 * title carries `READY_<tag>` and then `GOT_<tag>` only when the byte is
 * Ctrl+C (0x03), or `BAD_<hex>` for any other byte. */
function rawCommand(tag: string): string {
  return `printf '\\e[?1000h'; stty raw -echo; printf '\\e]2;READY_${tag}\\a'; c=$(dd bs=1 count=1 2>/dev/null | od -An -tx1 | tr -d ' \\n'); stty sane; if [ "$c" = "03" ]; then printf '\\e]2;GOT_${tag}\\a'; else printf '\\e]2;BAD_%s\\a' "$c"; fi; sleep 2`;
}

function menuLabels(app: App): string[] {
  return (app.menu() ?? []).map((entry: any) => entry.label);
}

function menuEntry(app: App, label: string): any {
  return (app.menu() ?? []).find((entry: any) => entry.label === label);
}

async function splitRight(app: App, platform: "windows" | "macos") {
  await app.keyboard.press(platform === "macos" ? "cmd+d" : "ctrl+shift+d");
  await app.waitUntil(() => app.count("id:pane-header") === 2, { timeout: 10000 });
  await app.wait(1500);
}

test("the drawn pane menu keeps Copy selection-bound and adds an explicit Send Ctrl+C while the program takes the mouse", async () => {
  const app = await start("windows");

  // No mouse tracking: no Send Ctrl+C, and no selection leaves Copy disabled.
  await app.rightClick("id:pane-terminal");
  await app.waitFor("id:pane-menu-copy");
  expect(app.shows("id:pane-menu-send-ctrl-c")).toBe(false);
  expect(app.enabled("id:pane-menu-copy")).toBe(false);
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("id:pane-menu-copy"));

  await app.type(
    "id:pane-terminal",
    "printf '\\e]2;NORMAL_SELECT_MARK\\a'; printf 'NORMAL_SELECT_MARK\\n'; printf '\\e[?1000h'; sleep 60",
  );
  await app.keyboard.press("enter");
  await app.waitFor("text:NORMAL_SELECT_MARK", { timeout: 10000 });

  // The title bar keeps its menu without a Send Ctrl+C action.
  await app.rightClick("id:pane-header");
  await app.waitFor("id:pane-menu-copy");
  expect(app.shows("id:pane-menu-send-ctrl-c")).toBe(false);
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("id:pane-menu-copy"));

  // The program takes the mouse, but there is no terminal selection:
  // Copy stays disabled and Send Ctrl+C is the explicit action.
  await app.rightClick("id:pane-terminal");
  await app.waitFor("id:pane-menu-send-ctrl-c");
  expect(app.enabled("id:pane-menu-copy")).toBe(false);
  expect(app.enabled("id:pane-menu-send-ctrl-c")).toBe(true);
  await expect(app.press("id:pane-menu-copy")).rejects.toMatchObject({ code: "ERR_NSH_TEST_DISABLED" });

  // A terminal selection still enables Copy and copies normally.
  await app.press("text:Select All");
  await app.waitUntil(() => !app.shows("id:pane-menu-copy"));
  await app.rightClick("id:pane-terminal");
  await app.waitFor("id:pane-menu-send-ctrl-c");
  expect(app.enabled("id:pane-menu-copy")).toBe(true);
  await app.press("id:pane-menu-copy");
  await app.waitUntil(() => (app.clipboard() ?? "").includes("NORMAL_SELECT_MARK"), { timeout: 5000 });
});

test("the drawn pane menu Send Ctrl+C targets the clicked pane and never fires by itself", async () => {
  const app = await start("windows");
  await splitRight(app, "windows");
  const left = "id:pane-terminal >> nth=0";
  const right = "id:pane-terminal >> nth=1";

  // Both panes run mouse-tracking programs waiting for a Ctrl+C byte.
  await app.press("id:pane-header >> nth=1");
  await app.wait(150);
  await app.type(right, rawCommand("RIGHT"));
  await app.keyboard.press("enter");
  await app.waitFor("text:READY_RIGHT", { timeout: 10000 });

  await app.press("id:pane-header >> nth=0");
  await app.wait(150);
  await app.type(left, rawCommand("LEFT"));
  await app.keyboard.press("enter");
  await app.waitFor("text:READY_LEFT", { timeout: 10000 });

  // Focus the right pane, then open the left pane's menu.
  await app.press("id:pane-header >> nth=1");
  await app.wait(150);
  await app.rightClick(left);
  await app.waitFor("id:pane-menu-send-ctrl-c");
  expect(app.enabled("id:pane-menu-copy")).toBe(false);

  // Closing the menu with no selection sends nothing.
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("id:pane-menu-copy"));
  await app.wait(300);
  expect(app.shows("text:GOT_LEFT")).toBe(false);
  expect(app.shows("text:GOT_RIGHT")).toBe(false);

  // The explicit action sends Ctrl+C to the clicked left pane, not the focused right one.
  await app.rightClick(left);
  await app.waitFor("id:pane-menu-send-ctrl-c");
  await app.press("id:pane-menu-send-ctrl-c");
  await app.waitFor("text:GOT_LEFT", { timeout: 5000 });
  await app.wait(300);
  expect(app.shows("text:READY_RIGHT")).toBe(true);
  expect(app.shows("text:GOT_RIGHT")).toBe(false);
});

test("the native pane menu keeps Copy selection-bound and adds an explicit Send Ctrl+C while the program takes the mouse", async () => {
  const app = await start("macos");

  await app.rightClick("id:pane-terminal");
  await app.waitUntil(() => app.menu() !== null, { timeout: 5000 });
  expect(menuLabels(app)).not.toContain("Send Ctrl+C");
  expect(menuEntry(app, "Copy")?.disabled).toBe(true);
  await app.closeMenu();

  await app.type(
    "id:pane-terminal",
    "printf '\\e]2;NATIVE_SELECT_MARK\\a'; printf 'NATIVE_SELECT_MARK\\n'; printf '\\e[?1000h'; sleep 60",
  );
  await app.keyboard.press("enter");
  await app.waitFor("text:NATIVE_SELECT_MARK", { timeout: 10000 });

  // The title bar keeps its menu without a Send Ctrl+C action.
  await app.rightClick("id:pane-header");
  await app.waitUntil(() => app.menu() !== null, { timeout: 5000 });
  expect(menuLabels(app)).not.toContain("Send Ctrl+C");
  await app.closeMenu();

  await app.rightClick("id:pane-terminal");
  await app.waitUntil(() => app.menu() !== null, { timeout: 5000 });
  expect(menuEntry(app, "Copy")?.disabled).toBe(true);
  expect(menuLabels(app)).toContain("Send Ctrl+C");
  expect(menuEntry(app, "Send Ctrl+C")?.disabled).toBe(false);

  // A terminal selection still enables Copy and copies normally.
  await app.chooseMenuItem("Select All");
  await app.rightClick("id:pane-terminal");
  await app.waitUntil(() => app.menu() !== null, { timeout: 5000 });
  expect(menuEntry(app, "Copy")?.disabled).toBe(false);
  await app.chooseMenuItem("Copy");
  await app.waitUntil(() => (app.clipboard() ?? "").includes("NATIVE_SELECT_MARK"), { timeout: 5000 });
});

test("the native pane menu Send Ctrl+C targets the clicked pane and never fires by itself", async () => {
  const app = await start("macos");
  await splitRight(app, "macos");
  const left = "id:pane-terminal >> nth=0";
  const right = "id:pane-terminal >> nth=1";

  await app.press("id:pane-header >> nth=1");
  await app.wait(150);
  await app.type(right, rawCommand("RIGHT"));
  await app.keyboard.press("enter");
  await app.waitFor("text:READY_RIGHT", { timeout: 10000 });

  await app.press("id:pane-header >> nth=0");
  await app.wait(150);
  await app.type(left, rawCommand("LEFT"));
  await app.keyboard.press("enter");
  await app.waitFor("text:READY_LEFT", { timeout: 10000 });

  await app.press("id:pane-header >> nth=1");
  await app.wait(150);
  await app.rightClick(left);
  await app.waitUntil(() => app.menu() !== null, { timeout: 5000 });
  expect(menuEntry(app, "Copy")?.disabled).toBe(true);
  expect(menuLabels(app)).toContain("Send Ctrl+C");
  expect(menuEntry(app, "Send Ctrl+C")?.disabled).toBe(false);

  await app.closeMenu();
  await app.wait(300);
  expect(app.shows("text:GOT_LEFT")).toBe(false);
  expect(app.shows("text:GOT_RIGHT")).toBe(false);

  await app.rightClick(left);
  await app.waitUntil(() => app.menu() !== null, { timeout: 5000 });
  await app.chooseMenuItem("Send Ctrl+C");
  await app.waitFor("text:GOT_LEFT", { timeout: 5000 });
  await app.wait(300);
  expect(app.shows("text:READY_RIGHT")).toBe(true);
  expect(app.shows("text:GOT_RIGHT")).toBe(false);
});
