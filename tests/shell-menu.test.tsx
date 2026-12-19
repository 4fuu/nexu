// The toolbar Shell dropdown and Default Shell submenu, drawn in the app's
// own look (src/ui/menu) instead of a native popup menu: shells with the
// default marked, right-click, edge placement, keyboard focus and the
// default shell's checked choice all stay as they were.
//
//   NEX_HOME=<temp dir> NEX_NO_DAEMON=1 nsh test tests/shell-menu.test.tsx

import { expect, open, test, type App } from "nsh/test";

const CHOICES = [
  { id: "pwsh", name: "PowerShell", command: ["/bin/sh", "-l"] },
  { id: "powershell", name: "Windows PowerShell", command: ["/bin/sh", "-l"] },
  { id: "nu", name: "Nushell", command: ["/bin/sh", "-l"] },
];

const SAVED = { onboarded: true, keymap: "default", sidebarVisible: false, revision: 8 };

async function start(settings: object = {}, choices = CHOICES, size = { width: 1000, height: 700 }): Promise<App> {
  const app = await open("../App.tsx", {
    platform: "windows",
    width: size.width,
    height: size.height,
    colorScheme: "dark",
    storage: { "nex.settings.v1": JSON.stringify({ ...SAVED, ...settings }) },
    modules: { "nex-native": { "Nex.shells": JSON.stringify(choices) } },
  });
  await app.waitFor("id:pane-terminal", { timeout: 20000 });
  return app;
}

const stored = (app: App) => JSON.parse(app.storage()["nex.settings.v1"] ?? "{}");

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

test("the menu flips above a toolbar at the bottom edge", async () => {
  const app = await start({ toolbarLayout: "below" }, CHOICES, { width: 640, height: 360 });
  const trigger = app.layout("id:toolbar-new-tab-shell")!;
  await app.press("id:toolbar-new-tab-shell");
  await app.waitFor("id:shell-menu-pwsh");
  const item = app.layout("id:shell-menu-pwsh")!;
  expect(item.y >= 0 && item.y + item.height <= 360).toBe(true);
  expect(item.x >= 0 && item.x + item.width <= 640).toBe(true);
  expect(item.y + item.height <= trigger.y).toBe(true);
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
});
