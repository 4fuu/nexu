// Dragging tabs: within a session, into another session in the sidebar, an
// empty source session staying, and Escape cancelling a drag. The existing
// Nexu controls, layout animation and selected tab edges stay in place.
//
//   NEXU_HOME=<temp dir> NEXU_NO_DAEMON=1 nsh test tests/tab-drag.test.tsx

import { expect, test } from "nsh/test";
import { addTab, nameTab, newSession, start, x, y } from "./tabMoveHelpers";

test("tabs drag within and between sidebar sessions, and an empty source stays", async () => {
  const app = await start("left");
  await newSession(app, "drag-a");
  await nameTab(app, "drag-one");
  await addTab(app, "drag-two");
  await newSession(app, "drag-b");
  await nameTab(app, "drag-other");
  const order = () => ["drag-one", "drag-two", "drag-other"].sort((a, b) => y(app, a) - y(app, b)).join();
  expect(order()).toBe("drag-one,drag-two,drag-other");

  // Reorder inside the session.
  await app.drag("role:tab[drag-one]", { x: 0, y: 40 });
  await app.waitUntil(() => order() === "drag-two,drag-one,drag-other", { timeout: 5000 });

  // Under the other session's tab.
  const to = y(app, "drag-other") + 24 - (y(app, "drag-two") + 15);
  await app.dragAndHold("role:tab[drag-two]", { x: 0, y: to });
  await app.waitFor("id:tab-gap", { timeout: 5000 });
  await app.drop();
  await app.waitUntil(() => order() === "drag-one,drag-other,drag-two", { timeout: 5000 });

  // The last tab onto the other session's name: the source stays, empty.
  const bHeader = () => app.layout("label:Session drag-b")!;
  await app.drag("role:tab[drag-one]", "label:Session drag-b");
  await app.waitUntil(() => y(app, "drag-one") > bHeader().y, { timeout: 5000 });
  expect(app.layout("label:Session drag-a")).not.toBe(null);
  expect(y(app, "drag-one") < y(app, "drag-other")).toBe(true);

  // Shown empty, it offers a new tab and keeps its name.
  await app.press("label:Session drag-a");
  await app.waitFor("id:empty-session", { timeout: 5000 });
  const before = app.count("role:tab");
  await app.press("id:empty-session-new-tab");
  await app.waitUntil(() => app.count("role:tab") === before + 1, { timeout: 10000 });
  await app.waitUntil(() => app.count("id:empty-session") === 0 && app.shows("id:pane-terminal"), { timeout: 5000 });
  expect(app.layout("label:Session drag-a")).not.toBe(null);

  // Onto an earlier session's name, with another session after: it goes to
  // that session, not the end of the one above it.
  await newSession(app, "drag-c");
  await nameTab(app, "drag-solo");
  await app.drag("role:tab[drag-solo]", "label:Session drag-b");
  await app.waitUntil(
    () => y(app, "drag-solo") > bHeader().y && y(app, "drag-solo") < app.layout("label:Session drag-c")!.y,
    { timeout: 5000 },
  );
  expect(y(app, "drag-solo") < y(app, "drag-other")).toBe(true);
}, 90000);

test("tabs reorder in the tab bar and Escape cancels a drag", async () => {
  const app = await start("above");
  await newSession(app, "bar-drag");
  await nameTab(app, "bar-one");
  await addTab(app, "bar-two");
  await addTab(app, "bar-three");
  const order = () => ["bar-one", "bar-two", "bar-three"].sort((a, b) => x(app, a) - x(app, b)).join();
  expect(order()).toBe("bar-one,bar-two,bar-three");
  const step = x(app, "bar-two") - x(app, "bar-one");

  await app.dragAndHold("role:tab[bar-one]", { x: step * 1.1, y: 0 });
  await app.waitFor("id:tab-gap", { timeout: 5000 });
  await app.drop();
  await app.waitUntil(() => order() === "bar-two,bar-one,bar-three", { timeout: 5000 });
  expect(app.count("id:tab-gap")).toBe(0);

  // Escape cancels: the gap closes and the released tab stays where it was.
  await app.dragAndHold("role:tab[bar-three]", { x: -step * 2.2, y: 0 });
  await app.waitFor("id:tab-gap", { timeout: 5000 });
  await app.keyboard.press("escape");
  await app.waitUntil(() => app.count("id:tab-gap") === 0, { timeout: 5000 });
  await app.drop();
  await app.wait(300);
  expect(order()).toBe("bar-two,bar-one,bar-three");
}, 90000);
