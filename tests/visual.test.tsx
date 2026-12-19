// Screenshots of the real app for design review against Rex's screens:
//   NEXU_HOME=<temp> NEXU_NO_DAEMON=1 nsh test tests/visual.test.tsx --target windows
// (a headless run draws nothing; screenshots need a real window).

import { open, test } from "nsh/test";

const OUT = "C:/Users/jason/AppData/Local/Temp/claude/3c916c082e1098b8/8ab65080-0b6a-4239-9cf6-b4bf95fafd28/scratchpad/shots";

const desktop = {
  width: 1302,
  height: 760,
  storage: { "nexu.settings.v1": JSON.stringify({ onboarded: true, sidebarVisible: false, revision: 4 }) },
};

test("surfaces", async () => {
  const app = await open("../App.tsx", desktop);
  await app.waitFor("id:tab-0", { timeout: 30000 });
  await app.wait(2500);
  await app.screenshot(`${OUT}/01-main.png`);

  await app.press("id:toolbar-new-tab");
  await app.wait(1500);
  await app.press("id:tab-0");
  await app.press("label:Split Right (Ctrl+Shift+D)");
  await app.wait(2000);
  await app.screenshot(`${OUT}/02-split.png`);

  await app.press("id:toolbar-palette");
  await app.wait(600);
  await app.screenshot(`${OUT}/03-palette.png`);
  await app.type("id:palette-input", "splr");
  await app.wait(400);
  await app.screenshot(`${OUT}/04-palette-filter.png`);
  await app.press("id:palette-backdrop", { position: { x: 10, y: 700 } });

  await app.keyboard.press("ctrl+shift+k");
  await app.wait(600);
  await app.screenshot(`${OUT}/05-switcher.png`);
  await app.keyboard.press("escape");

  await app.press("id:toolbar-activity");
  await app.wait(600);
  await app.screenshot(`${OUT}/06-activity.png`);
  await app.press("id:toolbar-activity");

  await app.press("id:toolbar-palette");
  await app.type("id:palette-input", "find");
  await app.press("id:palette-row-find.find");
  await app.type("id:find-input", "Power");
  await app.wait(800);
  await app.screenshot(`${OUT}/07-find.png`);
  await app.press("id:find-close");

  await app.press("id:toolbar-palette");
  await app.type("id:palette-input", "settings");
  await app.press("id:palette-row-app.settings");
  await app.wait(1500);
  const settings = app.window("settings");
  await settings.screenshot(`${OUT}/08-settings-interface.png`);
  await app.press("id:settings-nav-terminal");
  await app.wait(800);
  await settings.screenshot(`${OUT}/09-settings-terminal.png`);
  await app.press("id:settings-nav-themes");
  await app.wait(800);
  await settings.screenshot(`${OUT}/10-settings-themes.png`);
  await app.press("id:settings-nav-shortcuts");
  await app.wait(800);
  await settings.screenshot(`${OUT}/11-settings-shortcuts.png`);
});

// Settings only (`--filter settings`), into shots-settings.
test("settings pages", async () => {
  const S = `${OUT}-settings`;
  const app = await open("../App.tsx", desktop);
  await app.waitFor("id:tab-0", { timeout: 30000 });
  await app.wait(1500);
  await app.press("id:toolbar-palette");
  await app.type("id:palette-input", "settings");
  await app.press("id:palette-row-app.settings");
  await app.wait(1500);
  const w = app.window("settings");
  const shot = async (name: string) => {
    await app.wait(700);
    await w.screenshot(`${S}/${name}.png`);
  };
  await shot("01-interface");
  await app.scroll("id:settings-scroll", 400);
  await shot("02-interface-lower");
  await app.press("id:settings-nav-terminal");
  await shot("03-terminal");
  await app.press("id:terminal-font-choose");
  await shot("04-font-picker");
  await app.press("id:terminal-font-choose");
  await app.scroll("id:settings-scroll", 450);
  await shot("05-terminal-lower");
  await app.scroll("id:settings-scroll", -450);
  await app.press("text:Advanced font settings");
  await shot("06-advanced-font");
  await app.press("id:settings-back");
  await shot("07-terminal-back");
  await app.press("id:settings-nav-themes");
  await shot("08-themes");
  await app.press("id:settings-nav-shortcuts");
  await shot("09-shortcuts");
  await app.scroll("id:settings-scroll", 20000);
  await shot("10-shortcuts-end");
  await app.press("id:settings-nav-interface");
  await app.press("text:Customize tabs");
  await shot("11-tabs");
  await app.press("id:settings-nav-interface");
  await app.press("text:Customize panes");
  await shot("12-panes");
  await app.press("id:settings-nav-notifications");
  await shot("13-notifications");
});
