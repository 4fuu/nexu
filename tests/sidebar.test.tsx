// The sidebar's edge drags it wider or narrower, and the width is kept.
//
//   NEXU_HOME=<temp dir> NEXU_NO_DAEMON=1 nsh test tests/sidebar.test.tsx

import { expect, open, test, type App, type LayoutTreeNode } from "nsh/test";

test("dragging the sidebar's edge resizes it, within its bounds", async () => {
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1200,
    height: 720,
    storage: { "nexu.settings.v1": JSON.stringify({ onboarded: true, revision: 4 }) },
  });
  await app.waitFor("id:sidebar-tab-0", { timeout: 20000 });
  expect(app.layout("id:session-sidebar")!.width).toBe(260);
  await app.drag("id:sidebar-resize", { x: 60, y: 0 }, { hold: 120 });
  await app.waitUntil(() => app.layout("id:session-sidebar")!.width === 320, { timeout: 5000 });
  // The width follows the pointer while dragging; it is kept once the button is let go.
  await app.waitUntil(() => JSON.parse(app.storage()["nexu.settings.v1"]).sidebarWidth === 320, { timeout: 5000 });
  // Never narrower than its minimum.
  await app.drag("id:sidebar-resize", { x: -400, y: 0 }, { hold: 120 });
  await app.waitUntil(() => app.layout("id:session-sidebar")!.width === 180, { timeout: 5000 });
});

test("narrowing the macOS sidebar hides secondary titlebar buttons instead of clipping +", async () => {
  const app = await open("../App.tsx", {
    platform: "macos",
    width: 1200,
    height: 720,
    storage: { "nexu.settings.v1": JSON.stringify({ onboarded: true, sidebarWidth: 180, revision: 7 }) },
  });
  await app.waitFor("id:sidebar-tab-0", { timeout: 20000 });
  expect(app.shows("id:session-pill")).toBe(true);
  expect(app.shows("id:toolbar-new-tab")).toBe(true);
  expect(app.shows("id:toolbar-activity")).toBe(false);
  expect(app.shows("id:toolbar-palette")).toBe(false);
});

type StartOptions = { clock?: { time?: Date | number }; reducedMotion?: boolean };

const start = (settings: Record<string, unknown>, extra: StartOptions = {}) =>
  open("../App.tsx", {
    platform: "windows",
    width: 1200,
    height: 720,
    ...extra,
    storage: {
      "nexu.settings.v1": JSON.stringify({ onboarded: true, revision: 8, ...settings }),
    },
  });

function treeCount(app: App, testID: string): number {
  const walk = (nodes: LayoutTreeNode[]): number =>
    nodes.reduce((n, node) => n + (node.testID === testID ? 1 : 0) + walk(node.children), 0);
  return walk(app.layoutTree());
}

test("comfortable hides and restores the sidebar under the tab bar on both sides", async () => {
  for (const side of ["left", "right"] as const) {
    const app = await start({ toolbarLayout: side, sidebarVisible: true, paneStyle: "comfortable" });
    await app.waitFor("id:sidebar-tab-0", { timeout: 20000 });
    const sidebar = app.layout("id:session-sidebar")!;
    expect(sidebar.width).toBe(260);
    expect(sidebar.x).toBe(side === "left" ? 0 : 940);
    const initialPane = app.layout("id:pane-area")!;
    expect(initialPane.x).toBe(side === "left" ? 260 : 8);
    expect(initialPane.y).toBe(8);

    await app.press("id:session-pill");
    await app.waitFor("id:tab-strip");
    expect(app.shows("id:session-sidebar")).toBe(false);
    // The toolbar takes the top row and the pane area starts below it.
    const hiddenPane = app.layout("id:pane-area")!;
    expect(hiddenPane.x).toBe(8);
    expect(hiddenPane.y).toBe(46);
    expect(hiddenPane.width).toBe(1184);
    expect(hiddenPane.height).toBe(666);
    await app.waitUntil(() => JSON.parse(app.storage()["nexu.settings.v1"]).sidebarVisible === false, { timeout: 5000 });

    await app.press("id:session-pill");
    await app.waitFor("id:sidebar-tab-0");
    expect(app.count("id:tab-strip")).toBe(0);
    expect(app.layout("id:session-sidebar")!.x).toBe(side === "left" ? 0 : 940);
    expect(app.layout("id:session-sidebar")!.width).toBe(260);
    const restoredPane = app.layout("id:pane-area")!;
    expect(restoredPane.x).toBe(side === "left" ? 260 : 8);
    expect(restoredPane.y).toBe(8);
    expect(restoredPane.width).toBe(932);
    expect(restoredPane.height).toBe(704);
    await app.waitUntil(() => JSON.parse(app.storage()["nexu.settings.v1"]).sidebarVisible === true, { timeout: 5000 });
  }
});

test("compact slides the sidebar to no width and restores it from the shortcut on both sides", async () => {
  for (const side of ["left", "right"] as const) {
    const app = await start({ toolbarLayout: side, sidebarVisible: true, paneStyle: "compact" });
    await app.waitFor("id:sidebar-tab-0", { timeout: 20000 });
    expect(app.layout("id:session-sidebar")!.width).toBe(260);

    await app.press("id:session-pill");
    await app.waitUntil(() => (app.layout("id:session-sidebar")?.width ?? 0) === 0, { timeout: 5000 });
    expect(app.count("id:tab-strip")).toBe(0);
    expect(treeCount(app, "window-controls")).toBe(1);
    expect(treeCount(app, "sidebar-tab-0")).toBe(0);
    const hiddenPane = app.layout("id:pane-area")!;
    expect(hiddenPane.x).toBe(0);
    expect(hiddenPane.y).toBe(0);
    expect(hiddenPane.width).toBe(1200);
    expect(hiddenPane.height).toBe(720);

    // With no toolbar in Compact, the keyboard toggles it back.
    await app.keyboard.press("ctrl+shift+/");
    await app.waitFor("id:sidebar-tab-0");
    const sidebar = app.layout("id:session-sidebar")!;
    expect(sidebar.width).toBe(260);
    expect(sidebar.x).toBe(side === "left" ? 0 : 940);
    expect(treeCount(app, "window-controls")).toBe(1);
    const restoredPane = app.layout("id:pane-area")!;
    expect(restoredPane.x).toBe(side === "left" ? 260 : 0);
    expect(restoredPane.width).toBe(940);
    expect(restoredPane.y).toBe(0);
  }
});

test("hiding keeps one set of window controls and session button while the sidebar content is retained", async () => {
  for (const side of ["left", "right"] as const) {
    const app = await start({ toolbarLayout: side, sidebarVisible: true, paneStyle: "comfortable" }, { clock: {} });
    await app.waitFor("id:sidebar-tab-0", { timeout: 20000 });
    app.clock!.pause();

    await app.press("id:session-pill");
    await app.clock!.runFor(32);
    expect(treeCount(app, "window-controls")).toBe(1);
    expect(treeCount(app, "session-pill")).toBe(1);
    expect(treeCount(app, "sidebar-tab-0")).toBe(0);
    expect(app.shows("id:sidebar-settings")).toBe(false);

    // The retained sidebar does not intercept the toolbar's session button.
    await app.press("id:session-pill");
    await app.clock!.runFor(32);
    expect(app.shows("id:sidebar-tab-0")).toBe(true);
    expect(treeCount(app, "window-controls")).toBe(1);
    expect(treeCount(app, "session-pill")).toBe(1);
    app.clock!.resume();
    await app.waitUntil(() => JSON.parse(app.storage()["nexu.settings.v1"]).sidebarVisible === true, { timeout: 5000 });
  }
});

test("rapidly reversing the sidebar toggle is not overwritten by old timers", async () => {
  const app = await start({ toolbarLayout: "left", sidebarVisible: true, paneStyle: "comfortable" }, { clock: {} });
  await app.waitFor("id:sidebar-tab-0", { timeout: 20000 });
  app.clock!.pause();

  // Hide, then show while the 220 ms slide is still running.
  await app.keyboard.press("ctrl+shift+/");
  await app.clock!.runFor(32);
  expect(app.shows("id:session-sidebar")).toBe(false);
  expect(app.layout("id:pane-area")!.y).toBe(46);
  await app.keyboard.press("ctrl+shift+/");
  await app.clock!.runFor(32);
  expect(app.shows("id:session-sidebar")).toBe(true);
  expect(app.layout("id:session-sidebar")!.width).toBe(260);
  expect(app.layout("id:pane-area")!.x).toBe(260);
  expect(app.layout("id:pane-area")!.y).toBe(8);
  await app.clock!.runFor(1000);
  expect(app.shows("id:session-sidebar")).toBe(true);
  expect(app.shows("id:sidebar-tab-0")).toBe(true);
  expect(app.layout("id:session-sidebar")!.width).toBe(260);
  app.clock!.resume();
  await app.waitUntil(() => JSON.parse(app.storage()["nexu.settings.v1"]).sidebarVisible === true, { timeout: 5000 });

  // Show, then hide before the first frame from a hidden comfortable sidebar:
  // it stays hidden under the tab bar, with no stale open timer bringing it
  // back partway through the slide.
  const hidden = await start({ toolbarLayout: "left", sidebarVisible: false, paneStyle: "comfortable" }, { clock: {} });
  await hidden.waitFor("id:tab-strip", { timeout: 20000 });
  hidden.clock!.pause();
  await hidden.keyboard.press("ctrl+shift+/");
  await hidden.keyboard.press("ctrl+shift+/");
  await hidden.clock!.runFor(32);
  expect(hidden.shows("id:session-sidebar")).toBe(false);
  expect(hidden.shows("id:tab-strip")).toBe(true);
  expect(hidden.layout("id:pane-area")!.x).toBe(8);
  expect(hidden.layout("id:pane-area")!.y).toBe(46);
  await hidden.clock!.runFor(1000);
  expect(hidden.shows("id:session-sidebar")).toBe(false);
  expect(hidden.shows("id:tab-strip")).toBe(true);
  expect(hidden.layout("id:pane-area")!.x).toBe(8);
  expect(hidden.layout("id:pane-area")!.y).toBe(46);
  hidden.clock!.resume();
  await hidden.waitUntil(() => JSON.parse(hidden.storage()["nexu.settings.v1"]).sidebarVisible === false, { timeout: 5000 });
});

test("Animation Off and reduced motion toggle the sidebar to its final layout immediately", async () => {
  const cases: { settings: Record<string, unknown>; extra: StartOptions }[] = [
    { settings: { animationStyle: "off" }, extra: {} },
    { settings: {}, extra: { reducedMotion: true } },
  ];
  for (const { settings, extra } of cases) {
    const app = await start({ toolbarLayout: "left", sidebarVisible: true, paneStyle: "comfortable", ...settings }, extra);
    await app.waitFor("id:sidebar-tab-0", { timeout: 20000 });
    await app.press("id:session-pill");
    await app.waitFor("id:tab-strip");
    expect(app.layout("id:pane-area")!.y).toBe(46);
    expect(app.shows("id:session-sidebar")).toBe(false);
    await app.keyboard.press("ctrl+shift+/");
    await app.waitFor("id:sidebar-tab-0");
    expect(app.layout("id:pane-area")!.x).toBe(260);
    expect(app.layout("id:pane-area")!.y).toBe(8);
  }
});
