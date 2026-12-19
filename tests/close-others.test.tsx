// Close Other Tabs binds the session and keep tab it started with, asks the
// batch once through closing.ts, and keeps new tabs, moved tabs and new
// sessions out of the batch.
//
//   NEXU_HOME=<temp dir> NEXU_NO_DAEMON=1 nsh test tests/close-others.test.tsx

import { expect, open, test, type App } from "nsh/test";
import type { SessionInfo, TabInfo } from "../src/nex/types";
import { otherTabsInSession, tabInSession } from "../src/state/closeTargets";

const BASE = { onboarded: true, keymap: "default", sidebarVisible: false, revision: 8 } as const;

function tabCount(app: App): number {
  let n = 0;
  while (app.shows(`id:tab-${n}`)) n++;
  return n;
}

async function start(opts: { mode: "always" | "never" | "ifRunning"; running?: boolean; platform?: "windows" | "macos" }): Promise<App> {
  const platform = opts.platform ?? "windows";
  const app = await open("../App.tsx", {
    platform,
    width: 1100,
    height: 720,
    storage: { "nexu.settings.v1": JSON.stringify({ ...BASE, closeConfirm: opts.mode }) },
    modules: opts.running === undefined ? undefined : { "nex-native": { "Nex.hasChildren": opts.running } },
  });
  await app.waitFor("id:pane-terminal", { timeout: 20000 });
  const session = app.accessibility("id:session-pill")?.label;
  await app.keyboard.press(platform === "macos" ? "cmd+shift+n" : "ctrl+shift+n");
  await app.waitUntil(() => app.accessibility("id:session-pill")?.label !== session, { timeout: 10000 });
  await app.waitUntil(() => tabCount(app) === 1, { timeout: 10000 });
  return app;
}

async function addTab(app: App): Promise<void> {
  const before = tabCount(app);
  await app.press("id:toolbar-new-tab");
  await app.waitUntil(() => tabCount(app) === before + 1, { timeout: 10000 });
}

async function chooseDrawnCloseOthers(app: App, index: number): Promise<void> {
  await app.rightClick(`id:tab-${index}`);
  await app.waitFor("id:tab-menu-close-others");
  await app.press("id:tab-menu-close-others");
}

async function chooseNativeCloseOthers(app: App, index: number): Promise<void> {
  await app.rightClick(`id:tab-${index}`);
  expect(app.menu()).not.toBe(null);
  await app.chooseMenuItem("Close Other Tabs");
}

const tab = (id: number): TabInfo => ({
  id,
  name: null,
  layout: { Pane: id },
  focused: id,
  zoomed: null,
  muted: false,
  floats: [],
});

const session = (id: number, tabs: number[]): SessionInfo => ({
  id,
  name: `s${id}`,
  tabs: tabs.map(tab),
  active_tab: tabs[0],
  created_at: 0,
  last_active_at: 0,
  hidden: [],
});

test("the Close Other Tabs scope follows the original session and skips moved or newer tabs", () => {
  const before = [session(1, [11, 12, 13]), session(2, [20])];
  const keep = 12;
  const targets = otherTabsInSession(before, 1, keep);
  expect(targets).toEqual([11, 13]);

  // While the batch waits, 13 moved to session 2, 14 appeared in session 1,
  // and a new session 3 exists. Only the original snapshot still in session 1
  // may close; 14 and the new session are outside it.
  const later = [session(1, [11, 12, 14]), session(2, [20, 13]), session(3, [30])];
  expect(targets.filter((t) => tabInSession(later, 1, t) != null)).toEqual([11]);
  expect(tabInSession(later, 1, keep)).toBeDefined();

  // If the keep tab moved to another session, the batch has nobody to keep
  // in the original session and must close nothing.
  const movedKeep = [session(1, [11, 13]), session(2, [20, 12])];
  expect(tabInSession(movedKeep, 1, keep)).toBeUndefined();
  expect(otherTabsInSession(movedKeep, 1, keep)).toEqual([]);
});

test("Always asks once in the drawn menu; Cancel closes none and confirm closes the others", async () => {
  const app = await start({ mode: "always" });
  await addTab(app);
  await addTab(app);
  expect(tabCount(app)).toBe(3);

  await chooseDrawnCloseOthers(app, 1);
  await app.waitFor("id:confirm-close");
  expect(app.texts()).toContain("Close 2 other tabs?");
  expect(app.texts()).toContain("2 programs will end.");
  await app.press("id:confirm-keep");
  await app.waitFor("id:confirm-close", { state: "gone" });
  expect(tabCount(app)).toBe(3);

  await chooseDrawnCloseOthers(app, 1);
  await app.waitFor("id:confirm-close");
  await app.press("id:confirm-close-action");
  await app.waitUntil(() => tabCount(app) === 1, { timeout: 10000 });
  expect(app.shows("id:confirm-close")).toBe(false);
});

test("Never closes the other tabs at once in the native menu", async () => {
  const app = await start({ mode: "never", platform: "macos" });
  await addTab(app);
  await addTab(app);
  expect(tabCount(app)).toBe(3);

  await chooseNativeCloseOthers(app, 1);
  await app.waitUntil(() => tabCount(app) === 1, { timeout: 10000 });
  expect(app.shows("id:confirm-close")).toBe(false);
});

test("Always asks once in the native menu too; Cancel closes none and confirm closes the others", async () => {
  const app = await start({ mode: "always", platform: "macos" });
  await addTab(app);
  await addTab(app);

  await chooseNativeCloseOthers(app, 1);
  await app.waitFor("id:confirm-close");
  expect(app.texts()).toContain("Close 2 other tabs?");
  await app.press("id:confirm-keep");
  await app.waitFor("id:confirm-close", { state: "gone" });
  expect(tabCount(app)).toBe(3);

  await chooseNativeCloseOthers(app, 1);
  await app.waitFor("id:confirm-close");
  await app.press("id:confirm-close-action");
  await app.waitUntil(() => tabCount(app) === 1, { timeout: 10000 });
  expect(app.shows("id:confirm-close")).toBe(false);
});

test("ifRunning closes idle other tabs at once and asks once for running ones", async () => {
  const idle = await start({ mode: "ifRunning", running: false });
  await addTab(idle);
  await addTab(idle);
  await chooseDrawnCloseOthers(idle, 1);
  await idle.waitUntil(() => tabCount(idle) === 1, { timeout: 10000 });
  expect(idle.shows("id:confirm-close")).toBe(false);

  const running = await start({ mode: "ifRunning", running: true });
  await addTab(running);
  await addTab(running);
  await chooseDrawnCloseOthers(running, 1);
  await running.waitFor("id:confirm-close");
  await running.press("id:confirm-keep");
  await running.waitFor("id:confirm-close", { state: "gone" });
  expect(tabCount(running)).toBe(3);

  await chooseDrawnCloseOthers(running, 1);
  await running.waitFor("id:confirm-close");
  await running.press("id:confirm-close-action");
  await running.waitUntil(() => tabCount(running) === 1, { timeout: 10000 });
  expect(running.shows("id:confirm-close")).toBe(false);
});

test("a tab added while the menu is open is not a close target", async () => {
  const app = await start({ mode: "always" });
  await addTab(app);
  await addTab(app);
  await app.rightClick("id:tab-1");
  await app.waitFor("id:tab-menu-close-others");
  await app.keyboard.press("ctrl+shift+t");
  await app.waitUntil(() => tabCount(app) === 4);
  await app.press("id:tab-menu-close-others");
  await app.waitFor("id:confirm-close");
  expect(app.texts()).toContain("Close 2 other tabs?");
  await app.press("id:confirm-close-action");
  await app.waitUntil(() => tabCount(app) === 2);
});

test("a late confirmation stays with its original session and skips newer tabs and sessions", async () => {
  const app = await start({ mode: "always" });
  await addTab(app);
  await addTab(app);
  expect(tabCount(app)).toBe(3);

  await chooseDrawnCloseOthers(app, 1);
  await app.waitFor("id:confirm-close");
  // A new tab appears in the original session while the dialog waits.
  await app.keyboard.press("ctrl+shift+t");
  await app.waitUntil(() => tabCount(app) === 4, { timeout: 10000 });
  // Then a new session is made current while the dialog still waits.
  await app.keyboard.press("ctrl+shift+n");
  await app.waitUntil(() => tabCount(app) === 1, { timeout: 10000 });

  await app.press("id:confirm-close-action");
  await app.waitFor("id:confirm-close", { state: "gone" });
  // The new session is untouched.
  expect(tabCount(app)).toBe(1);

  // Back in the original session, its keep tab and the tab added while the
  // dialog waited remain; the two tabs in the original snapshot are gone.
  await app.keyboard.press("ctrl+alt+pageup");
  await app.waitUntil(() => tabCount(app) === 2, { timeout: 10000 });
  expect(app.shows("id:tab-2")).toBe(false);
});
