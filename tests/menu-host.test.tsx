// The shared window menu host: a closing menu fades in place at its last
// point and width while input is released at once, and a menu opened or
// switched during that exit shows its own rows at its own anchor.

import { expect, open, test, type App } from "nsh/test";

const VIEW = { platform: "windows", width: 800, height: 600, colorScheme: "dark" } as const;

async function start(): Promise<App> {
  // A manual clock keeps a closing menu on screen through the next steps
  // until the test advances time, independent of how slow the host is.
  const app = await open("../tests/MenuHostHarness.tsx", { ...VIEW, clock: {} });
  await app.waitFor("id:bg-press");
  return app;
}

type Rect = { x: number; y: number; width: number; height: number };

function samePlace(a: Rect, b: Rect): boolean {
  return Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5;
}

test("a closing menu fades in place and releases input immediately", async () => {
  const app = await start();
  await app.press("id:open-a-alpha");
  await app.waitFor("id:a-Alpha-one");
  const row = app.layout("id:a-Alpha-one")!;
  const menu = app.layout("role:menu")!;
  expect(row.x).toBeGreaterThan(200);
  expect(menu.width).toBe(320);
  expect(app.shows("id:a-menu-scrim")).toBe(true);

  // The scrim takes the outside press, closing the menu without pressing
  // the button under it.
  await app.press("id:bg-press");
  expect(app.texts()).toContain("pressed: 0");
  expect(app.shows("id:a-menu-scrim")).toBe(false);
  expect(app.shows("id:a-Alpha-one")).toBe(true);
  // The closing popup keeps its anchor and width while it fades.
  expect(samePlace(app.layout("id:a-Alpha-one")!, row)).toBe(true);
  expect(samePlace(app.layout("role:menu")!, menu)).toBe(true);

  // Input is free at once: a press during the fade reaches the button.
  await app.press("id:bg-press");
  expect(app.texts()).toContain("pressed: 1");

  await app.wait(300);
  expect(app.shows("id:a-Alpha-one")).toBe(false);
  expect(app.count("role:menu")).toBe(0);
});

test("a menu reopened during another's exit shows its own rows at its own anchor", async () => {
  const app = await start();
  await app.press("id:open-a-alpha");
  await app.waitFor("id:a-Alpha-one");
  await app.keyboard.press("escape");
  expect(app.shows("id:a-Alpha-one")).toBe(true);

  await app.press("id:open-a-beta");
  await app.waitFor("id:a-Beta-one");
  expect(app.shows("id:a-Alpha-one")).toBe(false);
  expect(app.shows("id:a-Alpha-two")).toBe(false);
  const row = app.layout("id:a-Beta-one")!;
  expect(app.layout("role:menu")!.width).toBe(260);
  expect(row.x).toBeGreaterThan(60);
  expect(row.x).toBeLessThan(120);
  expect(row.y).toBeGreaterThan(290);
  expect(row.y).toBeLessThan(340);

  // The cancelled exit timer must not take the reopened menu away.
  await app.wait(300);
  expect(app.shows("id:a-Beta-one")).toBe(true);
  expect(app.count("role:menu")).toBe(1);
});

test("a directly opened menu focuses its first row and Enter picks it once", async () => {
  const app = await start();
  await app.press("id:open-a-beta");
  await app.waitFor("id:a-Beta-one");
  expect(app.spanStyle("text:Beta One").color).toBe("#ffffffff");
  await app.keyboard.press("enter");
  expect(app.texts()).toContain("picked: a:Beta:one hits: 1");
  await app.wait(300);
  expect(app.texts()).toContain("picked: a:Beta:one hits: 1");
});

test("switching menus while one is open replaces its rows and anchor", async () => {
  const app = await start();
  await app.press("id:open-a-alpha");
  await app.waitFor("id:a-Alpha-one");
  expect(app.spanStyle("text:Alpha One").color).toBe("#ffffffff");

  await app.keyboard.press("f2");
  await app.waitFor("id:a-Beta-one");
  expect(app.shows("id:a-Alpha-one")).toBe(false);
  expect(app.shows("id:a-Alpha-two")).toBe(false);
  expect(app.layout("role:menu")!.width).toBe(260);
  const row = app.layout("id:a-Beta-one")!;
  expect(row.x).toBeGreaterThan(60);
  expect(row.x).toBeLessThan(120);
  expect(row.y).toBeGreaterThan(290);
  expect(row.y).toBeLessThan(340);
  // The switched menu starts focused on its first row: Enter chooses it once.
  expect(app.spanStyle("text:Beta One").color).toBe("#ffffffff");
  await app.keyboard.press("enter");
  expect(app.texts()).toContain("picked: a:Beta:one hits: 1");
  await app.wait(300);
  expect(app.texts()).toContain("picked: a:Beta:one hits: 1");
});

test("closing one window's menu keeps its anchor while another window opens its own", async () => {
  const app = await start();
  await app.press("id:open-a-alpha");
  await app.waitFor("id:a-Alpha-one");
  const aRow = app.layout("id:a-Alpha-one")!;
  await app.keyboard.press("escape");
  expect(app.shows("id:a-Alpha-one")).toBe(true);

  await app.press("id:open-b-gamma");
  await app.waitFor("id:b-Gamma-one");
  expect(app.count("role:menu")).toBe(2);
  // The fading menu in window a stays where it was; window b's menu opens at
  // its own point and width.
  expect(samePlace(app.layout("id:a-Alpha-one")!, aRow)).toBe(true);
  const bRow = app.layout("id:b-Gamma-one")!;
  expect(bRow.x).toBeGreaterThan(30);
  expect(bRow.x).toBeLessThan(70);
  expect(bRow.y).toBeGreaterThan(330);
  expect(bRow.y).toBeLessThan(370);
  expect(bRow.width).toBeLessThan(aRow.width);

  await app.wait(300);
  expect(app.shows("id:a-Alpha-one")).toBe(false);
  expect(app.shows("id:b-Gamma-one")).toBe(true);
  expect(app.count("role:menu")).toBe(1);
});

test("with animation off a closed menu leaves at once and cannot leave a ghost", async () => {
  const app = await start();
  await app.press("id:animation-off");
  await app.press("id:open-a-alpha");
  await app.waitFor("id:a-Alpha-one");
  await app.keyboard.press("escape");
  expect(app.shows("id:a-Alpha-one")).toBe(false);
  expect(app.count("role:menu")).toBe(0);

  await app.press("id:open-a-beta");
  await app.waitFor("id:a-Beta-one");
  expect(app.shows("id:a-Alpha-one")).toBe(false);
  expect(app.count("role:menu")).toBe(1);
});
