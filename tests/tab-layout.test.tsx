// The existing Nexu layout, buttons, sidebar slide and selected tab edges
// stay after tabs become draggable.
//
//   NEXU_HOME=<temp dir> NEXU_NO_DAEMON=1 nsh test tests/tab-layout.test.tsx

import { expect, test } from "nsh/test";
import { start } from "./tabMoveHelpers";

test("existing sidebar controls, layout and selected tab edges stay", async () => {
  const app = await start("left", { settings: { interfaceStyle: "glass", colorScheme: "dark" } });
  await app.waitFor("id:sidebar-tab-0", { timeout: 20000 });
  // Nexu's selected row keeps its menu button and an explicit thin edge.
  expect(app.shows("id:sidebar-tab-more-0")).toBe(true);
  const side = app.viewStyle("id:sidebar-tab-0") as any;
  expect(side?.borderColors?.[0]).toBeTruthy();
  expect(side?.borderColors?.[0]).not.toBe("#00000000");

  // Its button still hides the sidebar to the tab bar, keeping the tab menu button.
  await app.press("id:session-pill");
  await app.waitFor("id:tab-strip", { timeout: 5000 });
  await app.waitUntil(() => !app.shows("id:session-sidebar"), { timeout: 5000 });
  await app.waitFor("id:tab-0", { timeout: 5000 });
  expect(app.shows("id:tab-more-0")).toBe(true);
  const top = app.viewStyle("id:tab-0") as any;
  expect(top?.borderColors?.[0]).toBe(side?.borderColors?.[0]);
  const area = app.layout("id:pane-area")!;
  expect([area.x, area.y]).toEqual([8, 46]);

  // The toolbar's session pill brings the sidebar back with its slide.
  await app.press("id:session-pill");
  await app.waitFor("id:sidebar-tab-0", { timeout: 5000 });
  expect(app.count("id:tab-strip")).toBe(0);
}, 60000);
