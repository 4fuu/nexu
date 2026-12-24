// Moving tabs by both tab menus, the palette and the commands: within a
// session, to another session, and refusing cross-session moves when the
// running server only speaks protocol 7.
//
//   NEXU_HOME=<temp dir> NEXU_NO_DAEMON=1 nsh test tests/tab-move-actions.test.tsx

import { expect, test } from "nsh/test";
import { addTab, command, nameTab, newSession, start, x, y } from "./tabMoveHelpers";

test("the drawn sidebar menu moves tabs up, down and to another session", async () => {
  const app = await start("left");
  await newSession(app, "menu-a");
  await nameTab(app, "menu-one");
  await addTab(app, "menu-two");
  await newSession(app, "menu-b");
  await nameTab(app, "menu-other");
  const aHeader = () => app.layout("label:Session menu-a")!.y;
  expect(y(app, "menu-two") > aHeader()).toBe(true);

  await app.rightClick("role:tab[menu-two]");
  await app.waitFor("id:sidebar-tab-menu-move-up");
  expect(app.enabled("id:sidebar-tab-menu-move-down")).toBe(false);
  await app.press("id:sidebar-tab-menu-move-up");
  await app.waitUntil(() => y(app, "menu-two") < y(app, "menu-one"), { timeout: 5000 });

  await app.rightClick("role:tab[menu-two]");
  await app.waitFor("id:sidebar-tab-menu-move-down");
  await app.press("id:sidebar-tab-menu-move-down");
  await app.waitUntil(() => y(app, "menu-one") < y(app, "menu-two"), { timeout: 5000 });

  // Move to Session offers only the other session, and the window stays on
  // the tab it was showing.
  await app.rightClick("role:tab[menu-two]");
  await app.press("text:Move to Session");
  await app.waitFor("id:tab-menu-session-menu-b");
  await app.press("id:tab-menu-session-menu-b");
  await app.waitUntil(() => y(app, "menu-two") > app.layout("label:Session menu-b")!.y, { timeout: 5000 });
  expect(y(app, "menu-two") > y(app, "menu-other")).toBe(true);
  expect(app.accessibility("role:tab[menu-other]")!.selected).toBe(true);
}, 90000);

test("the native sidebar menu moves tabs within and between sessions", async () => {
  const app = await start("left", { platform: "macos" });
  await newSession(app, "native-a");
  await nameTab(app, "native-one");
  await addTab(app, "native-two");
  await newSession(app, "native-b");
  await nameTab(app, "native-other");

  await app.rightClick("role:tab[native-two]");
  expect(app.menu()).not.toBe(null);
  await app.chooseMenuItem("Move Tab Up");
  await app.waitUntil(() => y(app, "native-two") < y(app, "native-one"), { timeout: 5000 });
  await app.rightClick("role:tab[native-two]");
  await app.chooseMenuItem("Move Tab Down");
  await app.waitUntil(() => y(app, "native-one") < y(app, "native-two"), { timeout: 5000 });

  await app.rightClick("role:tab[native-two]");
  const to = app.menu()!.map((m) => m.label).find((l) => l === "Move to Session > native-b");
  expect(to).toBeDefined();
  await app.chooseMenuItem(to!);
  await app.waitUntil(() => y(app, "native-two") > app.layout("label:Session native-b")!.y, { timeout: 5000 });
  expect(app.accessibility("role:tab[native-other]")!.selected).toBe(true);
}, 90000);

test("the drawn toolbar menu moves tabs in the bar and to another session", async () => {
  const app = await start("above");
  await newSession(app, "dbar-a");
  await nameTab(app, "db-one");
  await addTab(app, "db-two");
  await newSession(app, "dbar-b");
  await nameTab(app, "db-other");
  await command(app, "session.previous", "previous session");
  await app.waitFor("role:tab[db-two]", { timeout: 5000 });

  await app.rightClick("role:tab[db-two]");
  await app.waitFor("id:tab-menu-move-left");
  await app.press("id:tab-menu-move-left");
  await app.waitUntil(() => x(app, "db-two") < x(app, "db-one"), { timeout: 5000 });

  await app.rightClick("role:tab[db-two]");
  await app.press("text:Move to Session");
  await app.waitFor("id:tab-menu-session-dbar-b");
  await app.press("id:tab-menu-session-dbar-b");
  await app.waitUntil(() => app.shows("role:tab[db-two]") && x(app, "db-two") > x(app, "db-other"), { timeout: 5000 });
  expect(app.accessibility("role:tab[db-two]")!.selected).toBe(true);
}, 90000);

test("the native toolbar menu moves tabs in the bar and to another session", async () => {
  const app = await start("above", { platform: "macos" });
  await newSession(app, "nbar-a");
  await nameTab(app, "nb-one");
  await addTab(app, "nb-two");
  await newSession(app, "nbar-b");
  await nameTab(app, "nb-other");
  await command(app, "session.previous", "previous session");
  await app.waitFor("role:tab[nb-two]", { timeout: 5000 });

  await app.rightClick("role:tab[nb-two]");
  await app.chooseMenuItem("Move Tab Left");
  await app.waitUntil(() => x(app, "nb-two") < x(app, "nb-one"), { timeout: 5000 });

  await app.rightClick("role:tab[nb-two]");
  const to = app.menu()!.map((m) => m.label).find((l) => l === "Move to Session > nbar-b");
  expect(to).toBeDefined();
  await app.chooseMenuItem(to!);
  await app.waitUntil(() => app.shows("role:tab[nb-two]") && x(app, "nb-two") > x(app, "nb-other"), { timeout: 5000 });
  expect(app.accessibility("role:tab[nb-two]")!.selected).toBe(true);
}, 90000);

test("the palette moves the current tab to another session and follows it", async () => {
  const app = await start("left");
  await newSession(app, "pal-a");
  await nameTab(app, "pal-tab");
  await newSession(app, "pal-b");
  await nameTab(app, "pal-other");
  await app.press("label:Session pal-a");

  await command(app, "tab.toSession", "move tab to session");
  await app.waitFor("id:palette-input", { timeout: 5000 });
  await app.type("id:palette-input", "pal-b");
  await app.keyboard.press("enter");
  await app.waitUntil(() => y(app, "pal-tab") > app.layout("label:Session pal-b")!.y, { timeout: 5000 });
  await app.waitUntil(() => app.accessibility("role:tab[pal-tab]")?.selected === true, { timeout: 5000 });

  await command(app, "tab.toPreviousSession", "move tab to previous session");
  await app.waitUntil(() => y(app, "pal-tab") < app.layout("label:Session pal-b")!.y, { timeout: 5000 });
  await app.waitUntil(() => app.accessibility("role:tab[pal-tab]")?.selected === true, { timeout: 5000 });
}, 90000);

test("a v7 server refuses cross-session moves and drags while same-session moves work", async () => {
  const app = await start("left", { entry: "./TabMoveV7Harness.tsx", storage: { "test.protocol": "7" } });
  await newSession(app, "v7-a");
  await nameTab(app, "v7-one");
  await addTab(app, "v7-two");
  await newSession(app, "v7-b");
  await nameTab(app, "v7-other");

  // Same-session moves still work through the menu.
  await app.rightClick("role:tab[v7-two]");
  expect(app.enabled("id:sidebar-tab-menu-move-up")).toBe(true);
  await app.press("id:sidebar-tab-menu-move-up");
  await app.waitUntil(() => y(app, "v7-two") < y(app, "v7-one"), { timeout: 5000 });

  // The menu's Move to Session submenu stays shut on v7.
  await app.rightClick("role:tab[v7-two]");
  await app.press("text:Move to Session");
  await app.wait(150);
  expect(app.count("id:tab-menu-session-v7-b")).toBe(0);
  await app.keyboard.press("escape");

  // The palette omits the cross-session commands.
  await app.press("id:toolbar-palette");
  await app.type("id:palette-input", "move tab to session");
  await app.wait(250);
  expect(app.count("id:palette-row-tab.toSession")).toBe(0);
  expect(app.count("id:palette-row-tab.toPreviousSession")).toBe(0);
  await app.keyboard.press("escape");

  // Dragging toward another session cannot drop it there.
  const headerB = app.layout("label:Session v7-b")!;
  await app.drag("role:tab[v7-two]", { x: 0, y: headerB.y - y(app, "v7-two") + 20 });
  await app.wait(300);
  expect(y(app, "v7-two") < app.layout("label:Session v7-b")!.y).toBe(true);
}, 90000);
