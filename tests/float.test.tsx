// Floating panes (Rex's floating layers): a pane lifted out of the split
// floats above the tab, focused; it docks back, and closes like any pane.
// Its own file: a server of its own.
//
//   NEXU_HOME=<temp dir> NEXU_NO_DAEMON=1 nsh test tests/float.test.tsx

import { expect, open, test } from "nsh/test";

async function command(app: any, id: string, query: string) {
  await app.press("id:toolbar-palette");
  await app.type("id:palette-input", query);
  await app.press(`id:palette-row-${id}`);
}

test("a pane floats above the tab with only Close, docks back, and closes", async () => {
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1302,
    height: 760,
    storage: { "nexu.settings.v1": JSON.stringify({ onboarded: true, keymap: "default", sidebarVisible: false, revision: 4 }) },
  });
  await app.waitFor("id:tab-0", { timeout: 20000 });
  await app.waitFor("id:pane-header", { timeout: 10000 });
  // One tiled pane: only the two split buttons show.
  expect(app.shows("label:Split Right (Ctrl+Shift+D)")).toBe(true);
  expect(app.shows("label:Split Down (Ctrl+Shift+E)")).toBe(true);
  expect(app.count("id:pane-zoom")).toBe(0);
  expect(app.count("id:pane-close")).toBe(0);

  await app.press("label:Split Right (Ctrl+Shift+D)");
  await app.waitUntil(() => app.count("id:pane-header") === 2, { timeout: 10000 });
  // Two tiled panes: the focused pane has all four buttons.
  expect(app.count("label:Split Right (Ctrl+Shift+D)")).toBe(1);
  expect(app.count("label:Split Down (Ctrl+Shift+E)")).toBe(1);
  expect(app.count("id:pane-zoom")).toBe(1);
  expect(app.count("id:pane-close")).toBe(1);
  const area = app.layout("id:pane-area")!;

  // Float the focused (right) pane: it lifts out over the middle of the
  // tab, and the left pane fills the split.
  await command(app, "pane.float", "float pane");
  await app.waitUntil(() => app.count("id:pane-float") === 1, { timeout: 10000 });
  // A floating pane cannot split or zoom: its header offers only Close.
  expect(app.count("id:pane-float >> id:pane-close")).toBe(1);
  expect(app.enabled("id:pane-float >> id:pane-close")).toBe(true);
  expect(app.count("id:pane-float >> id:pane-zoom")).toBe(0);
  expect(app.count("id:pane-float >> label:Split Right (Ctrl+Shift+D)")).toBe(0);
  expect(app.count("id:pane-float >> label:Split Down (Ctrl+Shift+E)")).toBe(0);
  expect(app.count("label:Split Right (Ctrl+Shift+D)")).toBe(0);
  expect(app.count("label:Split Down (Ctrl+Shift+E)")).toBe(0);
  expect(app.count("id:pane-zoom")).toBe(0);
  expect(app.count("id:pane-close")).toBe(1);
  const float = app.layout("id:pane-float")!;
  expect(float.width > area.width * 0.7).toBe(true);
  expect(float.x > area.x + 10).toBe(true);
  expect(float.y > area.y + 10).toBe(true);

  // It has the keyboard: Dock Pane is offered (only for a focused float).
  await command(app, "pane.dock", "dock pane");
  await app.waitUntil(() => app.count("id:pane-float") === 0 && app.count("id:pane-header") === 2, { timeout: 10000 });
  // Back in the split, the focused pane has all four buttons again.
  await app.waitUntil(() => app.count("id:pane-zoom") === 1 && app.count("id:pane-close") === 1, { timeout: 5000 });
  expect(app.count("label:Split Right (Ctrl+Shift+D)")).toBe(1);
  expect(app.count("label:Split Down (Ctrl+Shift+E)")).toBe(1);

  // Float it again and close it: one tiled pane remains.
  await command(app, "pane.float", "float pane");
  await app.waitUntil(() => app.count("id:pane-float") === 1, { timeout: 10000 });
  expect(app.count("id:pane-float >> id:pane-close")).toBe(1);
  expect(app.count("id:pane-float >> id:pane-zoom")).toBe(0);
  await command(app, "pane.close", "close pane");
  // A shell still starting asks first; one at its prompt closes at once.
  await app.waitUntil(() => app.count("id:confirm-close-action") === 1 || app.count("id:pane-float") === 0, { timeout: 10000 });
  if (app.count("id:confirm-close-action") === 1) await app.press("id:confirm-close-action");
  await app.waitUntil(() => app.count("id:pane-float") === 0 && app.count("id:pane-header") === 1, { timeout: 10000 });
  // The lone tiled pane has only the two split buttons again.
  await app.waitUntil(() => app.count("label:Split Right (Ctrl+Shift+D)") === 1, { timeout: 5000 });
  expect(app.shows("label:Split Right (Ctrl+Shift+D)")).toBe(true);
  expect(app.shows("label:Split Down (Ctrl+Shift+E)")).toBe(true);
  expect(app.count("id:pane-zoom")).toBe(0);
  expect(app.count("id:pane-close")).toBe(0);
});
