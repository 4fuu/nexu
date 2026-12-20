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

function locate(nodes: LayoutTreeNode[], id: string, parent: LayoutTreeNode | null = null): { node: LayoutTreeNode; parent: LayoutTreeNode | null } | null {
  for (const node of nodes) {
    if (node.testID === id) return { node, parent };
    const found = locate(node.children, id, node);
    if (found) return found;
  }
  return null;
}

function iconOf(button: LayoutTreeNode): LayoutTreeNode {
  const icon = button.children[0];
  if (!icon) throw new Error(`${button.testID ?? button.type} has no icon`);
  return icon;
}

type RowAnchor = string | { selector: string };

function anchorCenterY(app: App, scope: LayoutTreeNode, anchor: RowAnchor): number {
  if (typeof anchor === "string") {
    const business = locate([scope], anchor)?.node;
    if (!business) throw new Error(`missing business control ${anchor}`);
    return centerY(iconOf(business).frame);
  }
  const button = app.layout(anchor.selector);
  if (!button) throw new Error(`missing business control ${anchor.selector}`);
  // A pane icon button is a square that centers its glyph, so its center is the glyph's.
  return centerY(button);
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
function expectControlsFillRow(app: App, scopeID: string, anchor?: RowAnchor, scale = 1): void {
  const tree = app.layoutTree();
  const scope = locate(tree, scopeID)?.node;
  if (!scope) throw new Error(`missing layout scope ${scopeID}`);
  const found = locate([scope], "window-controls");
  if (!found?.parent) throw new Error(`${scopeID} lacks window-controls or its row`);
  const controls = found.node;
  const row = found.parent;
  const rowCenter = centerY(row.frame);
  near(controls.frame.y, row.frame.y, 0.01);
  near(bottomEdge(controls.frame), bottomEdge(row.frame), 0.01);
  near(rightEdge(controls.frame), rightEdge(row.frame), 0.01);

  const businessCenter = anchor ? anchorCenterY(app, scope, anchor) : null;
  if (businessCenter != null) near(businessCenter, rowCenter, 1);

  let width = 0;
  for (const control of ["minimize", "maximize", "close"] as const) {
    const button = locate([scope], `window-${control}`)?.node;
    if (!button) throw new Error(`missing window-${control} in ${scopeID}`);
    // Layout rounds to whole points at fractional interface scales.
    near(button.frame.width, 46 * scale, 0.5);
    width += button.frame.width;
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
  near(controls.frame.width, width, 0.01);
}

test("Window controls fill the main toolbar row on Windows and Linux, including 125% and 150% scaling", async () => {
  for (const platform of ["windows", "linux"] as const) {
    for (const scale of [1, 1.25, 1.5]) {
      const app = await openLayout(platform, { toolbarLayout: "above", sidebarVisible: false }, scale);
      expect(app.count("id:window-controls")).toBe(1);
      expectControlsFillRow(app, "workspace", "toolbar-palette", scale);
      if (platform === "windows" && scale === 1) {
        // Hover fill and button semantics stay on the shared controls.
        const before = app.viewStyle("id:window-close")?.backgroundColor ?? null;
        await app.hover("id:window-close");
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

test("Window controls fill the Settings title bar on Windows and Linux, including 125% and 150% scaling", async () => {
  for (const platform of ["windows", "linux"] as const) {
    for (const scale of [1, 1.25, 1.5]) {
      const app = await openLayout(platform, { toolbarLayout: "above", sidebarVisible: false }, scale);
      await app.keyboard.press("ctrl+,");
      await app.waitFor("id:settings-nav-general", { timeout: 10000 });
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
    // Split Right stays in a one-pane header, unlike Close.
    expectControlsFillRow(left, "pane-area", { selector: "id:pane-area >> label:/^Split Right/" });
  }
});

test("macOS keeps native traffic lights: no drawn controls, toolbar and clearance unchanged", async () => {
  const app = await openLayout("macos", { toolbarLayout: "above", sidebarVisible: false });
  expect(app.count("id:window-controls")).toBe(0);
  expect(app.count("id:window-close")).toBe(0);
  const tree = app.layoutTree();
  const workspace = locate(tree, "workspace")?.node;
  if (!workspace) throw new Error("missing workspace");
  const row = locate([workspace], "session-pill")!.parent!;
  expect(row.frame.height).toBe(46);
  near(centerY(locate([workspace], "session-pill")!.node.frame), centerY(row.frame), 1);
  near(centerY(iconOf(locate([workspace], "toolbar-palette")!.node).frame), centerY(row.frame), 1);
  expect(locate([workspace], "tab-0")).not.toBeNull();
  // The toolbar keeps its 8 pt right inset now that no controls sit there.
  near(rightEdge(row.frame) - rightEdge(locate([workspace], "toolbar-new-tab")!.node.frame), 8, 0.5);

  await app.keyboard.press("cmd+,");
  await app.waitFor("id:settings-nav-general", { timeout: 10000 });
  const settings = locate(app.layoutTree(), "settings-window")?.node;
  if (!settings) throw new Error("missing settings window");
  expect(locate([settings], "window-controls")).toBeNull();
  expect(locate([settings], "window-close")).toBeNull();
  // Settings clears the native traffic lights at the top left.
  expect(locate([settings], "settings-search")!.node.frame.y - settings.frame.y).toBeGreaterThanOrEqual(52);
  app.window("settings").dispose();

  const right = await openLayout("macos", { toolbarLayout: "right", sidebarVisible: true });
  expect(right.count("id:window-controls")).toBe(0);
  const rightTree = right.layoutTree();
  const header = locate(rightTree, "pane-header")!.node;
  const title = locate(rightTree, "pane-title")!.node;
  // The top-left pane's header leaves the traffic lights' 80 pt clear.
  expect(title.frame.x - header.frame.x).toBeGreaterThanOrEqual(80);
});
