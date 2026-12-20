// Toolbar layout: the tabs above or below the panes, or in the sidebar on
// the left or the right; off macOS the window controls follow their row's
// height and center on their row's controls.
//
//   NEXU_HOME=<temp dir> NEXU_NO_DAEMON=1 nsh test tests/layout.test.tsx

import { expect, open, test, type App, type LayoutFrame, type LayoutTreeNode, type Platform } from "nsh/test";

const start = (layout: string) =>
  open("../App.tsx", {
    platform: "windows",
    width: 1200,
    height: 720,
    storage: { "nexu.settings.v1": JSON.stringify({ onboarded: true, revision: 6, toolbarLayout: layout }) },
  });

test("Left and Right put the sidebar on that side, its edge toward the panes", async () => {
  const left = await start("left");
  await left.waitFor("id:sidebar-tab-0", { timeout: 20000 });
  const l = left.layout("id:session-sidebar")!;
  expect(l.x).toBe(0);
  expect(left.layout("id:pane-area")!.x > l.x).toBe(true);

  const right = await start("right");
  await right.waitFor("id:sidebar-tab-0", { timeout: 20000 });
  const r = right.layout("id:session-sidebar")!;
  expect(r.x + r.width).toBe(1200);
  expect(right.layout("id:pane-area")!.x < r.x).toBe(true);
  // Its edge resizes it from the panes' side: dragging left widens it.
  await right.drag("id:sidebar-resize", { x: -40, y: 0 }, { hold: 120 });
  await right.waitUntil(() => right.layout("id:session-sidebar")!.width === 300, { timeout: 5000 });
});

test("Above and Below put the tab bar over or under the panes", async () => {
  const above = await start("above");
  await above.waitFor("id:tab-0", { timeout: 20000 });
  expect(above.count("id:session-sidebar")).toBe(0);
  expect(above.layout("id:tab-strip")!.y < above.layout("id:pane-area")!.y).toBe(true);

  const below = await start("below");
  await below.waitFor("id:tab-0", { timeout: 20000 });
  expect(below.layout("id:tab-strip")!.y > below.layout("id:pane-area")!.y).toBe(true);
  // The sidebar button brings the sidebar in, on the left.
  await below.press("id:session-pill");
  await below.waitFor("id:sidebar-tab-0", { timeout: 5000 });
  expect(below.layout("id:session-sidebar")!.x).toBe(0);
});

test("a hidden sidebar (before layouts) opens as Above", async () => {
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1200,
    height: 720,
    storage: { "nexu.settings.v1": JSON.stringify({ onboarded: true, revision: 4, sidebarVisible: false, toolbarLayout: "leftSide" }) },
  });
  await app.waitFor("id:tab-0", { timeout: 20000 });
  expect(app.count("id:session-sidebar")).toBe(0);
  // The tabs are in the bar above the panes.
  expect(app.layout("id:tab-strip")!.y < app.layout("id:pane-area")!.y).toBe(true);
});

const rightEdge = (frame: LayoutFrame) => frame.x + frame.width;
const bottomEdge = (frame: LayoutFrame) => frame.y + frame.height;
const centerY = (frame: LayoutFrame) => frame.y + frame.height / 2;

function near(actual: number, expected: number, tolerance: number): void {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance);
}

function findNode(nodes: LayoutTreeNode[], id: string): LayoutTreeNode | null {
  for (const node of nodes) {
    if (node.testID === id) return node;
    const found = findNode(node.children, id);
    if (found) return found;
  }
  return null;
}

function findParent(nodes: LayoutTreeNode[], id: string, parent: LayoutTreeNode | null = null): LayoutTreeNode | null {
  for (const node of nodes) {
    if (node.testID === id) return parent;
    const found = findParent(node.children, id, node);
    if (found) return found;
  }
  return null;
}

function iconOf(button: LayoutTreeNode): LayoutTreeNode {
  const icon = button.children[0];
  if (!icon) throw new Error(`${button.testID ?? button.type} has no icon`);
  return icon;
}

async function openLayout(platform: Platform, settings: Record<string, unknown>, uiScale?: number): Promise<App> {
  const app = await open("../App.tsx", {
    platform,
    width: 1200,
    height: 720,
    ...(uiScale ? { uiScale } : {}),
    storage: {
      "nexu.settings.v1": JSON.stringify({ onboarded: true, revision: 8, ...settings }),
    },
  });
  await app.waitFor("id:pane-terminal", { timeout: 20000 });
  return app;
}

/** The controls' group and each 46 pt button fill their row from top to
 * bottom; every glyph centers on the row and on that row's business icon. */
function expectControlsFillRow(app: App, scopeID: string, businessID?: string, scale = 1): void {
  const tree = app.layoutTree();
  const scope = findNode(tree, scopeID);
  if (!scope) throw new Error(`missing layout scope ${scopeID}`);
  const controls = findNode([scope], "window-controls");
  const row = findParent([scope], "window-controls");
  if (!controls || !row) throw new Error(`${scopeID} lacks window-controls or its row`);
  const rowCenter = centerY(row.frame);
  near(controls.frame.y, row.frame.y, 0.01);
  near(bottomEdge(controls.frame), bottomEdge(row.frame), 0.01);
  near(rightEdge(controls.frame), rightEdge(row.frame), 0.01);
  near(controls.frame.width, 3 * 46 * scale, 0.05);

  let businessCenter: number | null = null;
  if (businessID) {
    const business = findNode([scope], businessID);
    if (!business) throw new Error(`missing business control ${businessID} in ${scopeID}`);
    businessCenter = centerY(iconOf(business).frame);
    near(businessCenter, rowCenter, 1);
  }

  for (const control of ["minimize", "maximize", "close"] as const) {
    const button = findNode([scope], `window-${control}`);
    if (!button) throw new Error(`missing window-${control} in ${scopeID}`);
    near(button.frame.width, 46 * scale, 0.05);
    near(button.frame.y, row.frame.y, 0.01);
    near(bottomEdge(button.frame), bottomEdge(row.frame), 0.01);
    near(button.frame.height, row.frame.height, 0.01);
    const icon = iconOf(button);
    // The glyph and its hit area stay inside the button, which reaches the
    // top of the row: a press on the top edge lands on the control.
    expect(icon.frame.y >= button.frame.y).toBe(true);
    expect(bottomEdge(icon.frame) <= bottomEdge(button.frame)).toBe(true);
    near(centerY(icon.frame), rowCenter, 1);
    if (businessCenter != null) near(centerY(icon.frame), businessCenter, 1);
  }
}

test("Window controls fill the main toolbar row on Windows and Linux, including 150% scaling", async () => {
  for (const platform of ["windows", "linux"] as const) {
    for (const scale of [1, 1.5]) {
      const app = await openLayout(platform, { toolbarLayout: "above", sidebarVisible: false }, scale);
      expect(app.count("id:window-controls")).toBe(1);
      expectControlsFillRow(app, "workspace", "toolbar-palette", scale);
      if (platform === "windows" && scale === 1) {
        // Hover fill and button semantics stay on the shared controls.
        const before = app.viewStyle("id:window-close")?.backgroundColor ?? null;
        await app.hover("id:window-close");
        await app.wait(200);
        const after = app.viewStyle("id:window-close")?.backgroundColor ?? null;
        expect(after).not.toBe(before);
        expect((after ?? "").toLowerCase()).toContain("c42b1c");
        const button = app.accessibility("id:window-minimize");
        expect(button?.role).toBe("button");
        expect(button?.label).toBe("Minimize");
      }
    }
  }
});

test("Window controls fill the Settings title bar on Windows and Linux, including 150% scaling", async () => {
  for (const platform of ["windows", "linux"] as const) {
    for (const scale of [1, 1.5]) {
      const app = await openLayout(platform, { toolbarLayout: "above", sidebarVisible: false }, scale);
      await app.keyboard.press("ctrl+,");
      await app.waitFor("id:settings-nav-general", { timeout: 10000 });
      await app.wait(100);
      expectControlsFillRow(app, "settings-window", "settings-back", scale);
      app.window("settings").dispose();
    }
  }
});

test("Window controls fill the right sidebar and top-right pane header on Windows and Linux", async () => {
  for (const platform of ["windows", "linux"] as const) {
    const right = await openLayout(platform, { toolbarLayout: "right", sidebarVisible: true });
    expect(right.count("id:window-controls")).toBe(1);
    expectControlsFillRow(right, "session-sidebar");

    const left = await openLayout(platform, { toolbarLayout: "left", sidebarVisible: true });
    expect(left.count("id:window-controls")).toBe(1);
    expectControlsFillRow(left, "pane-area", "pane-close");
  }
});

test("macOS keeps native traffic lights: no drawn controls, toolbar and clearance unchanged", async () => {
  const app = await openLayout("macos", { toolbarLayout: "above", sidebarVisible: false });
  expect(app.count("id:window-controls")).toBe(0);
  expect(app.count("id:window-close")).toBe(0);
  const tree = app.layoutTree();
  const workspace = findNode(tree, "workspace")!;
  const row = findParent([workspace], "session-pill")!;
  expect(row.frame.height).toBe(46);
  near(centerY(findNode([workspace], "session-pill")!.frame), centerY(row.frame), 1);
  near(centerY(iconOf(findNode([workspace], "toolbar-palette")!).frame), centerY(row.frame), 1);
  expect(findNode([workspace], "tab-0")).not.toBeNull();
  // The toolbar keeps its 8 pt right inset now that no controls sit there.
  near(rightEdge(row.frame) - rightEdge(findNode([workspace], "toolbar-new-tab")!.frame), 8, 0.5);

  await app.keyboard.press("cmd+,");
  await app.waitFor("id:settings-nav-general", { timeout: 10000 });
  await app.wait(200);
  const settingsTree = app.layoutTree();
  const settings = findNode(settingsTree, "settings-window")!;
  expect(findNode([settings], "window-controls")).toBeNull();
  expect(findNode([settings], "window-close")).toBeNull();
  // Settings clears the native traffic lights at the top left.
  expect(findNode([settings], "settings-search")!.frame.y - settings.frame.y).toBeGreaterThanOrEqual(52);
  app.window("settings").dispose();

  const right = await openLayout("macos", { toolbarLayout: "right", sidebarVisible: true });
  expect(right.count("id:window-controls")).toBe(0);
  const rightTree = right.layoutTree();
  const header = findNode(rightTree, "pane-header")!;
  const title = findNode(rightTree, "pane-title")!;
  // The top-left pane's header leaves the traffic lights' 80 pt clear.
  expect(title.frame.x - header.frame.x).toBeGreaterThanOrEqual(80);
});
