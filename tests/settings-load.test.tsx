// Saved settings that are JSON but not of the shape Nexu saves: the damaged
// parts keep their defaults and the rest is read.
//
//   NEXU_HOME=<a temp dir> NEXU_NO_DAEMON=1 nsh test tests/settings-load.test.tsx

import { expect, open, test } from "nsh/test";
import { clampFontWeight } from "../src/state/settings";

const KEY = "nexu.settings.v1";
const saved = { onboarded: true, keymap: "default", sidebarVisible: false, revision: 7 };

async function start(text: string) {
  return open("../App.tsx", { width: 1200, height: 720, platform: "macos", storage: { [KEY]: text } });
}

test("a list where the settings should be starts Nexu with its defaults", async () => {
  const app = await start("[]");
  // Never onboarded, by default.
  await app.waitFor("id:onboarding", { timeout: 20000 });
  app.dispose();
});

test("a setting of the wrong type keeps its default; the others are read", async () => {
  const app = await start(JSON.stringify({ ...saved, fadeInactive: 3, fallbackFonts: null, customShells: {}, shortcuts: null, status: { done: "x" }, showFps: "yes", fontSize: 17, fontWeight: "700" }));
  // Onboarded, with the sidebar hidden, as saved.
  await app.waitFor("id:tab-0", { timeout: 20000 });
  expect(app.shows("id:session-sidebar")).toBe(false);
  // Whether a pane fades is asked once there are two.
  await app.keyboard.press("cmd+d");
  await app.waitUntil(() => app.count("id:pane-close") === 1, { timeout: 10000 });
  // Any change saves all the settings.
  await app.keyboard.press("cmd+shift+p");
  await app.type("id:palette-input", "toggle fps");
  await app.submit("id:palette-input");
  await app.waitUntil(() => JSON.parse(app.storage()[KEY] ?? "{}").showFps === true, { timeout: 5000 });
  const now = JSON.parse(app.storage()[KEY]!);
  expect(now.fadeInactive).toBe("surfaceAndContent");
  expect(now.fallbackFonts).toEqual([]);
  expect(now.customShells).toEqual([]);
  expect(now.shortcuts).toEqual({});
  expect(now.status.done.sound).toBe("success");
  expect(now.fontSize).toBe(17);
  // Old files have no weights and take 400/600; a wrong type keeps the default.
  expect(now.fontWeight).toBe(400);
  expect(now.boldFontWeight).toBe(600);
  app.dispose();
});

test("older settings gain the default font weights; saved weights stay whole in 100–900", async () => {
  const old = await start(JSON.stringify({ ...saved, revision: 7 }));
  await old.waitFor("id:tab-0", { timeout: 20000 });
  await old.keyboard.press("cmd+shift+p");
  await old.type("id:palette-input", "toggle fps");
  await old.submit("id:palette-input");
  await old.waitUntil(() => JSON.parse(old.storage()[KEY] ?? "{}").showFps === true, { timeout: 5000 });
  const defaults = JSON.parse(old.storage()[KEY]!);
  expect(defaults.fontWeight).toBe(400);
  expect(defaults.boldFontWeight).toBe(600);
  old.dispose();

  const app = await start(JSON.stringify({ ...saved, revision: 8, fontWeight: 50, boldFontWeight: 950 }));
  await app.waitFor("id:tab-0", { timeout: 20000 });
  await app.keyboard.press("cmd+shift+p");
  await app.type("id:palette-input", "toggle fps");
  await app.submit("id:palette-input");
  await app.waitUntil(() => JSON.parse(app.storage()[KEY] ?? "{}").showFps === true, { timeout: 5000 });
  const now = JSON.parse(app.storage()[KEY]!);
  expect(now.fontWeight).toBe(100);
  expect(now.boldFontWeight).toBe(900);
  app.dispose();
}, 60000);

test("clampFontWeight keeps whole weights from 100 to 900", () => {
  expect(clampFontWeight(50)).toBe(100);
  expect(clampFontWeight(950, 600)).toBe(900);
  expect(clampFontWeight(450.6)).toBe(451);
  expect(clampFontWeight(Number.NaN, 600)).toBe(600);
});

test("settings without a default of their type are read: unbound keys, the last update check", async () => {
  const app = await start(JSON.stringify({ ...saved, shortcuts: { "tab.new": null, "pane.zoom": "cmd+9" }, lastUpdateCheck: 1234 }));
  await app.waitFor("id:tab-0", { timeout: 20000 });
  await app.keyboard.press("cmd+shift+p");
  await app.type("id:palette-input", "toggle fps");
  await app.submit("id:palette-input");
  await app.waitUntil(() => JSON.parse(app.storage()[KEY] ?? "{}").showFps === true, { timeout: 5000 });
  const now = JSON.parse(app.storage()[KEY]!);
  expect(now.shortcuts).toEqual({ "tab.new": null, "pane.zoom": "cmd+9" });
  expect(now.lastUpdateCheck).toBe(1234);
  app.dispose();
});

test("Nex's saved settings key is neither read nor changed", async () => {
  const legacy = JSON.stringify({ onboarded: true, revision: 8, showFps: true });
  const app = await open("../App.tsx", {
    width: 1200,
    height: 720,
    platform: "macos",
    storage: { "nex.settings.v1": legacy },
  });
  await app.waitFor("id:onboarding", { timeout: 20000 });
  await app.wait(300);
  expect(app.storage()["nex.settings.v1"]).toBe(legacy);
  expect(app.storage()[KEY]).toBe(undefined);
  app.dispose();
}, 40000);
