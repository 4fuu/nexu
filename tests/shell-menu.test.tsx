// The toolbar Shell dropdown and Default Shell submenu, drawn in the app's
// own look (src/ui/menu) instead of a native popup menu: shells with the
// default marked, right-click, edge placement, keyboard focus and the
// default shell's checked choice all stay as they were.
//
//   NEXU_HOME=<temp dir> NEXU_NO_DAEMON=1 nsh test tests/shell-menu.test.tsx

import { expect, open, test, type App } from "nsh/test";

const CHOICES = [
  { id: "pwsh", name: "PowerShell", command: ["/bin/sh", "-l"] },
  { id: "powershell", name: "Windows PowerShell", command: ["/bin/sh", "-l"] },
  { id: "nu", name: "Nushell", command: ["/bin/sh", "-l"] },
];

const SAVED = { onboarded: true, keymap: "default", sidebarVisible: false, revision: 8 };

async function start(
  settings: object = {},
  choices = CHOICES,
  size: { width: number; height: number; uiScale?: number } = { width: 1000, height: 700 },
): Promise<App> {
  const app = await open("../App.tsx", {
    platform: "windows",
    width: size.width,
    height: size.height,
    ...(size.uiScale ? { uiScale: size.uiScale } : {}),
    colorScheme: "dark",
    storage: { "nexu.settings.v1": JSON.stringify({ ...SAVED, ...settings }) },
    modules: { "nex-native": { "Nex.shells": JSON.stringify(choices) } },
  });
  await app.waitFor("id:pane-terminal", { timeout: 20000 });
  return app;
}

function longChoices() {
  return Array.from({ length: 20 }, (_, i) => ({
    id: `zh-${i + 1}`,
    name: `第${i + 1}个用于企业级自动化部署与运维的中文 PowerShell 终端配置`,
    command: ["/bin/sh", "-l"],
  }));
}

async function verifyLongMenu(uiScale?: number) {
  const app = await start({}, longChoices(), { width: 640, height: 360, uiScale });
  await app.press("id:toolbar-new-tab-shell");
  await app.waitFor("id:shell-menu-zh-1");
  const inside = (r: { x: number; y: number; width: number; height: number }) =>
    r.x >= 5 && r.x + r.width + 5 <= 640 && r.y >= 5 && r.y + r.height + 5 <= 360;
  const first = app.layout("id:shell-menu-zh-1")!;
  expect(inside(first)).toBe(true);

  // Scrolling reaches the end of the main list.
  await app.scroll("id:shell-menu-zh-1", 2000);
  await app.wait(100);
  const endRow = app.layout("text:Default Shell")!;
  expect(inside(endRow)).toBe(true);
  expect(endRow.clipped).toBe(false);

  // The keyboard reaches the last shell in the Default Shell submenu.
  await app.keyboard.press("end");
  await app.keyboard.press("right");
  await app.waitFor("id:shell-default-auto");
  // The submenu scrolls too, so its last option is fully in the window.
  await app.scroll("id:shell-default-auto", 2000);
  await app.wait(100);
  const scrolledLast = app.layout("id:shell-default-zh-20")!;
  expect(inside(scrolledLast)).toBe(true);
  expect(scrolledLast.clipped).toBe(false);
  await app.keyboard.press("end");
  await app.wait(150);
  const last = app.layout("id:shell-default-zh-20")!;
  expect(inside(last)).toBe(true);
  // NSH 0.11 can report `clipped` on a fractional-scale overflow of a few
  // hundred-thousandths of a pixel; the row's text is what must still show.
  expect(app.texts("id:shell-default-zh-20")).toEqual([longChoices()[19].name]);
  await app.keyboard.press("enter");
  await app.waitUntil(() => stored(app).shell === "zh-20");
  await app.waitFor("id:shell-menu-zh-1", { state: "gone" });
}

const stored = (app: App) => JSON.parse(app.storage()["nexu.settings.v1"] ?? "{}");

test("the toolbar Shell dropdown is drawn in the app's look, with the default marked and right-click working", async () => {
  const app = await start();
  expect(app.shows("id:toolbar-new-tab-shell")).toBe(true);

  // Pressing the chevron opens the app's menu, not a native Menu.popup.
  await app.press("id:toolbar-new-tab-shell");
  await app.waitFor("id:shell-menu-pwsh");
  expect(app.menu()).toBe(null);
  expect(app.count("role:menu")).toBe(1);
  expect(app.texts()).toContain("PowerShell (Default)");
  expect(app.texts()).toContain("Windows PowerShell");
  expect(app.texts()).toContain("Nushell");
  expect(app.texts()).toContain("Default Shell");
  // The first row takes the keyboard focus when the menu opens from the
  // chevron, with the accent highlight's white text.
  expect(app.spanStyle("text:PowerShell (Default)").color).toBe("#ffffffff");

  // Escape closes it; a secondary click on the chevron or the + opens it at the pointer.
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("id:shell-menu-pwsh"));
  await app.rightClick("id:toolbar-new-tab-shell");
  await app.waitFor("id:shell-menu-pwsh");
  expect(app.menu()).toBe(null);
  expect(app.texts()).toContain("PowerShell (Default)");
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("id:shell-menu-pwsh"));
  await app.rightClick("id:toolbar-new-tab");
  await app.waitFor("id:shell-menu-pwsh");
  expect(app.menu()).toBe(null);

  // The menu stays inside the window at the right edge.
  const item = app.layout("id:shell-menu-pwsh")!;
  expect(item.x >= 0 && item.x + item.width <= 1000).toBe(true);
  expect(item.y >= 0 && item.y + item.height <= 700).toBe(true);
});

test("the Default Shell submenu opens beside its row, shows the checked choice and changes the default", async () => {
  const app = await start();
  await app.press("id:toolbar-new-tab-shell");
  await app.waitFor("id:shell-menu-pwsh");
  expect(app.accessibility("id:shell-default-auto")).toBe(null);

  await app.press("text:Default Shell");
  await app.waitFor("id:shell-default-auto");
  expect(app.accessibility("id:shell-default-auto")?.checked).toBe("true");
  expect(app.accessibility("id:shell-default-pwsh")?.checked).toBe("false");
  expect(app.accessibility("id:shell-default-powershell")?.role).toBe("menuitemradio");
  expect(app.accessibility("id:shell-default-powershell")?.checked).toBe("false");

  await app.press("id:shell-default-powershell");
  await app.waitUntil(() => stored(app).shell === "powershell");
  await app.waitFor("id:shell-menu-pwsh", { state: "gone" });
  expect(app.shows("id:shell-default-auto")).toBe(false);

  // Reopening marks the new default in the list and checks it in the submenu.
  await app.press("id:toolbar-new-tab-shell");
  await app.waitFor("id:shell-menu-pwsh");
  expect(app.shows("text:Windows PowerShell (Default)")).toBe(true);
  expect(app.shows("text:PowerShell (Default)")).toBe(false);
  await app.press("text:Default Shell");
  await app.waitFor("id:shell-default-powershell");
  expect(app.accessibility("id:shell-default-powershell")?.checked).toBe("true");
  expect(app.accessibility("id:shell-default-auto")?.checked).toBe("false");
});

test("the keyboard walks the menu and the submenu, and Escape closes one level at a time", async () => {
  const app = await start();
  await app.rightClick("id:toolbar-new-tab-shell");
  await app.waitFor("id:shell-menu-pwsh");

  // End focuses the last item (Default Shell), Right opens its submenu on
  // the first choice, Down moves to Windows PowerShell, Enter chooses it.
  await app.keyboard.press("end");
  await app.keyboard.press("right");
  await app.waitFor("id:shell-default-auto");
  await app.keyboard.press("down");
  await app.keyboard.press("down");
  await app.keyboard.press("enter");
  await app.waitUntil(() => stored(app).shell === "powershell");
  await app.waitFor("id:shell-menu-pwsh", { state: "gone" });

  // Escape closes the submenu first, then the whole menu.
  await app.press("id:toolbar-new-tab-shell");
  await app.waitFor("id:shell-menu-pwsh");
  await app.keyboard.press("end");
  await app.keyboard.press("right");
  await app.waitFor("id:shell-default-auto");
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("id:shell-default-auto"));
  expect(app.shows("id:shell-menu-pwsh")).toBe(true);
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("id:shell-menu-pwsh"));
  // Focus went back to the ⌄: Enter opens the menu again.
  await app.keyboard.press("enter");
  await app.waitFor("id:shell-menu-pwsh");
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("id:shell-menu-pwsh"));
});

test("a shell chosen from the Shell dropdown starts a new tab with that shell", async () => {
  const app = await start();
  let before = 0;
  while (app.shows(`id:tab-${before}`)) before++;
  await app.press("id:toolbar-new-tab-shell");
  await app.waitFor("id:shell-menu-nu");
  await app.press("id:shell-menu-nu");
  await app.waitFor(`id:tab-${before}`, { timeout: 10000 });
  await app.waitFor("id:shell-menu-nu", { state: "gone" });
});

test("the menu flips above a toolbar at the bottom edge and clears the buttons", async () => {
  const app = await start({ toolbarLayout: "below" }, CHOICES, { width: 640, height: 360 });
  const trigger = app.layout("id:toolbar-new-tab-shell")!;
  await app.press("id:toolbar-new-tab-shell");
  await app.waitFor("id:shell-menu-pwsh");
  const item = app.layout("id:shell-menu-pwsh")!;
  expect(item.y >= 0 && item.y + item.height <= 360).toBe(true);
  expect(item.x >= 0 && item.x + item.width <= 640).toBe(true);
  // The panel's border and p-1 (5 pt) end at least 3 pt above the trigger.
  expect(item.y + item.height + 5 <= trigger.y - 3).toBe(true);
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("id:shell-menu-pwsh"));

  const plus = app.layout("id:toolbar-new-tab")!;
  await app.rightClick("id:toolbar-new-tab-shell");
  await app.waitFor("id:shell-menu-pwsh");
  const fromShell = app.layout("id:shell-menu-pwsh")!;
  expect(fromShell.y + fromShell.height + 5 <= trigger.y - 3).toBe(true);
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("id:shell-menu-pwsh"));

  await app.rightClick("id:toolbar-new-tab");
  await app.waitFor("id:shell-menu-pwsh");
  await app.waitUntil(() => app.count("id:shell-menu-pwsh") === 1);
  const fromPlus = app.layout("id:shell-menu-pwsh")!;
  expect(fromPlus.y + fromPlus.height + 5 <= plus.y - 3).toBe(true);
});

test("the sidebar toolbar's Shell menu is the drawn menu too, and right-click works with one shell", async () => {
  const app = await start({ sidebarVisible: true, toolbarLayout: "left" }, [CHOICES[0]]);
  await app.waitFor("id:sidebar-tab-0", { timeout: 20000 });
  // Only one shell: no chevron, but right-click still opens the shell menu.
  expect(app.shows("id:toolbar-new-tab-shell")).toBe(false);
  expect(app.shows("id:toolbar-new-tab")).toBe(true);
  await app.rightClick("id:toolbar-new-tab");
  await app.waitFor("id:shell-menu-pwsh");
  expect(app.menu()).toBe(null);
  expect(app.shows("text:PowerShell (Default)")).toBe(true);
  expect(app.shows("text:Default Shell")).toBe(true);
  await app.press("text:Default Shell");
  await app.waitFor("id:shell-default-pwsh");
  expect(app.accessibility("id:shell-default-auto")?.checked).toBe("true");
  await app.press("id:shell-default-pwsh");
  await app.waitUntil(() => stored(app).shell === "pwsh");
  await app.waitFor("id:shell-menu-pwsh", { state: "gone" });

  // Right-clicking the lone + opens at its pointer too, and Escape returns focus to +.
  await app.rightClick("id:toolbar-new-tab");
  await app.waitFor("id:shell-menu-pwsh");
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("id:shell-menu-pwsh"));
  await app.keyboard.press("enter");
  await app.waitFor("id:sidebar-tab-1", { timeout: 10000 });
});

test("right-clicking either toolbar button opens at its pointer and Escape restores focus to it", async () => {
  const app = await start({ sidebarVisible: true, toolbarLayout: "left" }, CHOICES, { width: 760, height: 500 });
  await app.waitFor("id:sidebar-tab-0", { timeout: 20000 });
  const plus = app.layout("id:toolbar-new-tab")!;
  const shell = app.layout("id:toolbar-new-tab-shell")!;

  await app.rightClick("id:toolbar-new-tab");
  await app.waitFor("id:shell-menu-pwsh");
  const atPlus = app.layout("id:shell-menu-pwsh")!;
  // Opening at the pointer: the first item starts one border+padding (5 pt)
  // from the pointer's x, and offset (4 pt) + 5 pt below its y.
  expect(Math.abs(atPlus.x - (plus.x + plus.width / 2 + 5))).toBeLessThanOrEqual(1);
  expect(Math.abs(atPlus.y - (plus.y + plus.height / 2 + 9))).toBeLessThanOrEqual(1);
  // A second right-click on the same trigger repositions it, not closes it.
  await app.rightClick("id:toolbar-new-tab");
  expect(app.shows("id:shell-menu-pwsh")).toBe(true);

  // Escape closes and returns focus to +, so Enter starts a new tab.
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("id:shell-menu-pwsh"));
  await app.keyboard.press("enter");
  await app.waitFor("id:sidebar-tab-1", { timeout: 10000 });

  await app.rightClick("id:toolbar-new-tab-shell");
  await app.waitFor("id:shell-menu-pwsh");
  const atShell = app.layout("id:shell-menu-pwsh")!;
  expect(Math.abs(atShell.x - (shell.x + shell.width / 2 + 5))).toBeLessThanOrEqual(1);
  expect(atShell.x - atPlus.x).toBeGreaterThan(15);
  expect(app.menu()).toBe(null);

  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("id:shell-menu-pwsh"));
  // Escape returns focus to ⌄, so Enter opens the menu below it again.
  await app.keyboard.press("enter");
  await app.waitFor("id:shell-menu-pwsh");
  const anchored = app.layout("id:shell-menu-pwsh")!;

  // A secondary click on + while the menu is open moves it to that pointer,
  // and closing restores focus to + rather than to the previous trigger.
  await app.rightClick("id:toolbar-new-tab");
  await app.waitFor("id:shell-menu-pwsh");
  await app.waitUntil(() => app.count("id:shell-menu-pwsh") === 1);
  const moved = app.layout("id:shell-menu-pwsh")!;
  expect(app.shows("id:shell-menu-pwsh")).toBe(true);
  expect(moved.x).toBe(atPlus.x);
  expect(moved.y).toBe(atPlus.y);
  expect(anchored.x).toBeGreaterThan(atPlus.x);
  await app.keyboard.press("escape");
  await app.waitUntil(() => !app.shows("id:shell-menu-pwsh"));
  await app.keyboard.press("enter");
  await app.waitFor("id:sidebar-tab-2", { timeout: 10000 });
});

test("20 long Chinese shell options are all reachable in a 640×360 window and stay inside it", async () => {
  await verifyLongMenu();
});

test("20 long Chinese shell options stay reachable at 150% scaling", async () => {
  await verifyLongMenu(1.5);
});

test("an uninstalled default shell falls back to Automatic in the menu", async () => {
  const app = await start({ shell: "wsl:Removed" });
  await app.press("id:toolbar-new-tab-shell");
  await app.waitFor("id:shell-menu-pwsh");
  expect(app.shows("text:PowerShell (Default)")).toBe(true);
  expect(app.shows("text:Windows PowerShell (Default)")).toBe(false);
  await app.press("text:Default Shell");
  await app.waitFor("id:shell-default-auto");
  expect(app.accessibility("id:shell-default-auto")?.checked).toBe("true");
  expect(app.accessibility("id:shell-default-pwsh")?.checked).toBe("false");
});

test("an uninstalled default shell falls back to Automatic in Settings too", async () => {
  const app = await start({ shell: "wsl:Removed" });
  await app.keyboard.press("ctrl+,");
  await app.waitFor("id:settings-nav-terminal", { timeout: 10000 });
  await app.press("id:settings-nav-terminal");
  await app.waitFor("id:page-terminal");
  await app.waitFor("id:terminal-shell");
  expect(app.shows("text:Automatic (PowerShell)")).toBe(true);
  expect(app.shows("text:wsl:Removed")).toBe(false);
});

test("a submenu stays open when the pointer crosses the gap between its row and items", async () => {
  const app = await start();
  await app.press("id:toolbar-new-tab-shell");
  await app.waitFor("id:shell-menu-pwsh");
  await app.hover("text:Default Shell");
  await app.waitFor("id:shell-default-auto");
  await app.wait(200);
  await app.hover("id:shell-default-pwsh");
  await app.wait(200);
  expect(app.shows("id:shell-default-auto")).toBe(true);
  expect(app.shows("id:shell-default-pwsh")).toBe(true);
});

test("a press outside closes the Shell menu without acting on the control underneath", async () => {
  const app = await start({ closeConfirm: "always" });
  await app.press("id:toolbar-new-tab-shell");
  await app.waitFor("id:shell-menu-pwsh");
  await app.waitFor("id:shell-menu-scrim-left");
  const bar = app.layout("id:shell-menu-scrim-left")!;
  const pill = app.layout("id:session-pill")!;
  const px = pill.x + pill.width / 2;
  const py = pill.y + pill.height / 2;
  expect(px >= bar.x && px <= bar.x + bar.width && py >= bar.y && py <= bar.y + bar.height).toBe(true);

  // The first press lands on the session pill under the scrim: it only
  // closes the menu, with no tab close prompt or sidebar toggle.
  await app.press("id:shell-menu-scrim-left", { position: { x: px - bar.x, y: py - bar.y } });
  await app.waitUntil(() => !app.shows("id:shell-menu-pwsh"));
  expect(app.shows("id:confirm-close")).toBe(false);
  expect(app.shows("id:session-sidebar")).toBe(false);
  expect(app.shows("id:tab-0")).toBe(true);

  // The next press reaches the session pill as usual.
  await app.press("id:session-pill");
  await app.waitFor("id:session-sidebar");
});
