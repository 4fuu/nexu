// Panes rotation through the plugin bridge (src/state/plugins.ts): session.view
// lays out the tiled split as Rex's layout tree, and move_block applies the
// moves panes.rex derives from it, keeping each pane's share of the space.
//
//   XDG_CONFIG_HOME=tests/fixtures/plugins-config NEXU_HOME=<temp dir> NEXU_NO_DAEMON=1 nsh test tests/plugins-panes.test.tsx

import { expect, open, test } from "nsh/test";

async function command(app: any, id: string, query: string) {
  await app.press("id:toolbar-palette");
  await app.type("id:palette-input", query);
  await app.waitFor(`id:palette-row-${id}`, { timeout: 10000 });
  await app.press(`id:palette-row-${id}`);
}

const near = (a: number, b: number, tolerance = 4) => Math.abs(a - b) <= tolerance;

test("a plugin rotates an uneven split with grouped panes and keeps their shares", async () => {
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1302,
    height: 760,
    storage: { "nexu.settings.v1": JSON.stringify({ onboarded: true, keymap: "default", sidebarVisible: false, revision: 4 }) },
  });
  await app.waitFor("id:tab-0", { timeout: 20000 });
  await app.waitFor("id:pane-terminal", { timeout: 10000 });
  await app.press("label:Split Right (Ctrl+Shift+D)");
  await app.waitUntil(() => app.count("id:pane-header") === 2, { timeout: 10000 });
  await app.press("label:Split Right (Ctrl+Shift+D)");
  await app.waitUntil(() => app.count("id:pane-header") === 3, { timeout: 10000 });
  // Focus the left pane and shrink it: [0.4 | 0.35 | 0.25].
  await app.press("id:pane-header >> nth=0");
  await app.wait(300);
  for (let i = 0; i < 2; i++) {
    const before = app.layout("id:pane-terminal >> nth=0")!.width;
    await command(app, "pane.shrinkWidth", "shrink pane width");
    await app.waitUntil(() => app.layout("id:pane-terminal >> nth=0")!.width < before - 5, { timeout: 5000 });
  }
  const panes = () => [0, 1, 2].map((i) => app.layout(`id:pane-terminal >> nth=${i}`)!);
  const [p1, p2, p3] = panes();
  if (!near(p1.width / (p1.width + p2.width + p3.width), 0.4, 0.05)) {
    throw new Error(`unexpected starting weights ${JSON.stringify({ p1, p2, p3 })}`);
  }
  const splitRatio = p2.width / (p2.width + p3.width);

  await command(app, "plugin.rotate", "test rotate split");
  await app.waitUntil(() => {
    const [a, b, c] = panes();
    const full = p1.width + p2.width + p3.width + 16;
    return near(a.x, p1.x, 4) && near(a.width, full, 25) && b.y > a.y + 50 && near(b.y, c.y, 10) && c.x > b.x + 50 && near(b.height, c.height, 10);
  }, { timeout: 10000 });
  {
    const [a, b, c] = panes();
    if (!near(b.width / (b.width + c.width), splitRatio, 0.04) || !near(b.height, c.height, 10)) {
      throw new Error(`rotated weights changed ${JSON.stringify({ splitRatio, after: { a, b, c } })}`);
    }
  }

  await command(app, "plugin.rotate", "test rotate split");
  await app.waitUntil(() => {
    const [a, b, c] = panes();
    return near(a.y, b.y) && near(b.y, c.y) && b.x > a.x + 50 && c.x > b.x + 50;
  }, { timeout: 10000 });
  {
    const [a, b, c] = panes();
    if (!near(a.width, p1.width, 10) || !near(b.width, p2.width, 10) || !near(c.width, p3.width, 10)) {
      throw new Error(`rotation back changed widths ${JSON.stringify({ before: { p1, p2, p3 }, after: { a, b, c } })}`);
    }
  }
  expect(true).toBe(true);
}, 60000);
