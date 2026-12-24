// A click in a program that has the mouse (Claude Code) goes to it, and
// ends Nexu's own selection: after Select All, nothing else would. Shift
// clicks still extend Nexu's selection and never reach the program.
//
//   NEXU_HOME=<temp dir> NEXU_NO_DAEMON=1 nsh test tests/selection-tracking.test.tsx

import { expect, open, test, type App } from "nsh/test";

const BASE = { onboarded: true, keymap: "default", revision: 8, sidebarVisible: false } as const;

async function start(): Promise<App> {
  const app = await open("../App.tsx", {
    platform: "macos",
    width: 1302,
    height: 760,
    storage: { "nexu.settings.v1": JSON.stringify(BASE) },
  });
  await app.waitFor("id:pane-terminal", { timeout: 20000 });
  // A fresh session isolates this test from panes earlier tests left behind.
  const session = app.accessibility("id:session-pill")?.label;
  await app.keyboard.press("cmd+shift+n");
  await app.waitUntil(
    () => app.accessibility("id:session-pill")?.label !== session && app.count("id:pane-terminal") === 1,
    { timeout: 15000 },
  );
  await app.wait(300);
  return app;
}

/** The header's native menu offers Copy only with a terminal selection. */
async function copyEnabled(app: App): Promise<boolean> {
  await app.rightClick("id:pane-header");
  await app.waitUntil(() => app.menu() !== null, { timeout: 5000 });
  const copy = (app.menu() ?? []).find((entry: any) => entry.label === "Copy");
  await app.closeMenu();
  return !!copy && !copy.disabled;
}

/** Takes the mouse, then announces `CLICK` once it receives the first byte
 * (ESC) of the program's mouse report. */
function clickCommand(tag: string): string {
  return `stty raw -echo; printf '\\e[?1000h\\e[?1006h'; printf '\\e]2;READY_${tag}\\a'; b=$(dd bs=1 count=1 2>/dev/null | od -An -tx1 | tr -d ' \\n'); if [ "$b" = "1b" ]; then printf '\\e]2;CLICK_${tag}\\a'; else printf '\\e]2;BAD_%s\\a' "$b"; fi; sleep 60`;
}

test("a click a program takes clears the selection and still reaches the program", async () => {
  const app = await start();
  await app.type("id:pane-terminal", clickCommand("TRACK"));
  await app.keyboard.press("enter");
  await app.waitFor("text:READY_TRACK", { timeout: 8000 });
  await app.keyboard.press("cmd+a");
  if (!(await copyEnabled(app))) throw new Error("Select All selected nothing");
  // (Headless, only a drag presses a terminal.)
  await app.drag("id:pane-terminal", { x: 20, y: 0 }, { hold: 50 });
  if (await copyEnabled(app)) throw new Error("the click left the selection");
  await app.waitFor("text:CLICK_TRACK", { timeout: 5000 });
  // Nexu's explicit Send Ctrl+C stays offered while the program takes the mouse.
  await app.rightClick("id:pane-terminal");
  await app.waitUntil(() => app.menu() !== null, { timeout: 5000 });
  const labels = (app.menu() ?? []).map((entry: any) => entry.label);
  expect(labels).toContain("Send Ctrl+C");
  await app.closeMenu();
}, 60000);

test("a Shift-click on a mouse-tracking program keeps the selection and reaches no program", async () => {
  const app = await start();
  await app.type("id:pane-terminal", clickCommand("SHIFT"));
  await app.keyboard.press("enter");
  await app.waitFor("text:READY_SHIFT", { timeout: 8000 });
  await app.keyboard.press("cmd+a");
  if (!(await copyEnabled(app))) throw new Error("Select All selected nothing");
  await app.keyboard.down("shift");
  await app.drag("id:pane-terminal", { x: 20, y: 0 }, { hold: 50 });
  await app.keyboard.up("shift");
  if (!(await copyEnabled(app))) throw new Error("Shift-click cleared the selection");
  await app.wait(300);
  expect(app.shows("text:CLICK_SHIFT")).toBe(false);
}, 60000);
