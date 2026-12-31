// A window opened for a program (`nexu -e btop`) closes when the program
// ends, not when its tab moves to another session.
//
//   NEXU_HOME=<temp dir> NEXU_NO_DAEMON=1 nsh test tests/launch-move.test.tsx

import { expect, open, test } from "nsh/test";
import { BASE, command, nameTab } from "./tabMoveHelpers";

async function start(launch: object | null) {
  const quits: number[] = [];
  const app = await open("../App.tsx", {
    platform: "macos",
    width: 1302,
    height: 760,
    storage: {
      "nexu.settings.v1": JSON.stringify({ ...BASE, toolbarLayout: "left", sidebarVisible: true }),
    },
    modules: { "nex-native": { "Nex.launch": launch, "Nex.quit": () => void quits.push(1) } },
  });
  for (let i = 0; i < 400; i++) {
    if (quits.length > 0 || app.shows("id:pane-terminal")) return { app, quits };
    await app.wait(50);
  }
  throw new Error("timed out waiting for the terminal");
}

test("the window of a program stays when its tab moves to another session", async () => {
  // The tests share a server: a session for the tab to go to.
  await start(null);
  const { app, quits } = await start({ command: ["/bin/sh", "-c", "sleep 60"], cwd: null, title: "job" });
  await app.waitFor("label:Session job", { timeout: 10000 });
  await nameTab(app, "job-tab");
  await app.wait(500);
  const tabs = app.count("role:tab");
  await command(app, "tab.toPreviousSession", "move tab to previous session");
  await app.waitUntil(() => app.accessibility("label:Session job")?.selected === false, { timeout: 5000 });
  // Closed without its tab, it takes the window along no more than the move did.
  await app.rightClick("label:Session job");
  await app.chooseMenuItem("Close Session");
  await app.waitUntil(() => app.count("label:Session job") === 0, { timeout: 5000 });
  await app.wait(500);
  expect(quits.length).toBe(0);
  expect(app.count("role:tab")).toBe(tabs);
}, 60000);

test("reusing the empty source session does not extend the launched program's lifetime", async () => {
  await start(null);
  const { app, quits } = await start({ command: ["/bin/sh", "-c", "sleep 10"], cwd: null, title: "source" });
  await app.waitFor("label:Session source", { timeout: 10000 });
  await nameTab(app, "moving-job");
  await command(app, "tab.toPreviousSession", "move tab to previous session");
  await app.press("label:Session source");
  await app.waitFor("id:empty-session-new-tab");
  await app.press("id:empty-session-new-tab");
  await app.waitFor("id:pane-terminal");
  await nameTab(app, "reused");
  expect(quits.length).toBe(0);
  await app.waitUntil(() => app.count("role:tab[moving-job]") === 0, { timeout: 15000 });
  expect(app.count("role:tab[reused]")).toBe(1);
  expect(quits.length).toBe(1);
}, 60000);

test("the window of a program closes when the program ends", async () => {
  const { app, quits } = await start({ command: ["/bin/sh", "-c", "sleep 8"], cwd: null, title: "short" });
  await app.waitFor("label:Session short", { timeout: 10000 });
  await nameTab(app, "short-tab");
  await app.waitUntil(() => app.count("label:Session short") === 0, { timeout: 15000 });
  await app.wait(500);
  expect(quits.length).toBe(1);
}, 60000);

test("a program that ends before the window sees it quits once", async () => {
  const { app, quits } = await start({ command: ["/usr/bin/true"], cwd: null, title: "instant" });
  await app.wait(500);
  expect(quits.length).toBe(1);
}, 60000);
