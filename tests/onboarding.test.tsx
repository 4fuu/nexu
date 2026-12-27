// Onboarding: a first run shows it over the panes; every step is walked by
// its buttons, the Appearance step's tiles change real settings, and
// "Start Using Nexu" (or "Skip for now") records `onboarded`.

import { expect, open, test, type App } from "nsh/test";

const KEY = "nexu.settings.v1";

/** The Rex server's exports, idle: no server is started. */
const rexStub = {
  "nex-native": {
    "Nex.model": () => () => null,
    "Nex.status": () => () => null,
    "Nex.onEvent": () => () => {},
    "Nex.connect": async () => {},
    "Nex.version": "test",
  },
};

const desktop = { platform: "windows" as const, width: 1200, height: 800, modules: rexStub };

function saved(app: App): Record<string, unknown> {
  const text = app.storage()[KEY];
  return text ? JSON.parse(text) : {};
}

async function walk(app: App) {
  await app.waitFor("text:Get Started with Nexu >> nth=1");
  await app.press("role:button[Continue]");

  await app.waitFor("text:Customize the look and feel of Nexu");
  await app.press("role:radio[Light]");
  await app.press("role:radio[Compact]");
  await app.press("role:radio[Alpine Milk]");
  await app.waitUntil(() => saved(app).paneStyle === "compact" && saved(app).lightTheme === "alpine-milk");
  expect(saved(app).colorScheme).toBe("light");
  // Back returns to Welcome, and Continue comes back.
  await app.press("role:button[Back]");
  await app.waitFor("text:Skip for now");
  await app.press("role:button[Continue]");
  await app.waitFor("text:Customize the look and feel of Nexu");
  await app.press("role:button[Continue]");

  await app.waitFor("text:Drive Nexu from the keyboard");
  // Windows bindings, as Settings ▸ Shortcuts has them.
  expect(app.shows("label:Ctrl+Shift+K")).toBe(true);
  // Omarchy's keys, and a stand-in for Super, show on the keycaps at once.
  expect(app.shows("id:onboarding-super-key")).toBe(false);
  await app.press("label:Omarchy");
  await app.waitFor("id:onboarding-super-key");
  expect(app.shows("label:Super+N")).toBe(true);
  await app.press("label:Alt");
  await app.waitFor("label:Alt+N");
  await app.waitUntil(() => saved(app).keymap === "omarchy" && saved(app).superKey === "alt");
  await app.press("label:Default");
  await app.waitFor("id:onboarding-super-key", { state: "gone" });
  expect(app.shows("label:Ctrl+Shift+K")).toBe(true);
  await app.press("role:button[Continue]");

  await app.waitFor("text:You're all set");
  expect(app.shows("label:Ctrl+Shift+P")).toBe(true);
  await app.press("role:button[Return to Shortcuts]");
  await app.waitFor("text:Drive Nexu from the keyboard");
  await app.press("role:button[Continue]");
  await app.waitFor("text:You're all set");
  expect(saved(app).onboarded).not.toBe(true);
  await app.press("role:button[Start Using Nexu]");

  await app.waitUntil(() => saved(app).onboarded === true);
  await app.waitFor("id:onboarding", { state: "gone" });
}

test("the onboarding alone: every step, then Start Using Nexu", async () => {
  const app = await open("./onboarding.harness.tsx", desktop);
  await walk(app);
});

test("the onboarding alone: Skip for now ends it at once", async () => {
  const app = await open("./onboarding.harness.tsx", desktop);
  await app.waitFor("text:Skip for now");
  await app.press("role:button[Skip for now]");
  await app.waitUntil(() => saved(app).onboarded === true);
  await app.waitFor("id:onboarding", { state: "gone" });
});

test("the onboarding alone: not shown to someone already onboarded", async () => {
  const app = await open("./onboarding.harness.tsx", { ...desktop, storage: { [KEY]: JSON.stringify({ onboarded: true }) } });
  await app.wait(300);
  expect(app.shows("id:onboarding")).toBe(false);
});

test("the app: a first run walks the onboarding to onboarded", async () => {
  const app = await open("../App.tsx", desktop);
  await walk(app);
});

async function type(app: App, text: string) {
  for (const c of text) await app.keyboard.press(c);
}

/** The app with its own session server on a first run, a shell behind the
 * onboarding. */
async function firstRun(covered: string) {
  const app = await open("../App.tsx", { platform: "windows", width: 1200, height: 800 });
  await app.waitFor("text:Skip for now", { timeout: 20000 });
  await app.waitFor("id:pane-terminal", { timeout: 20000 });
  await app.wait(1500);
  // The covered terminal has no keyboard yet.
  await type(app, covered);
  return app;
}

/** Copies the terminal's text back until it has `text` (the shell echoes
 * typed keys when it gets to them). */
async function copyTerminal(app: App, text: string) {
  for (let i = 0; i < 20 && !(app.clipboard() ?? "").includes(text); i++) {
    await app.wait(300);
    await app.keyboard.press("ctrl+shift+a");
    await app.wait(100);
    await app.keyboard.press("ctrl+shift+c");
    await app.wait(100);
  }
  return app.clipboard() ?? "";
}

/** Keys pressed now, with no press on the terminal and the onboarding still
 * fading, are typed there: its text, copied, has them (whatever the shell
 * and its prompt). */
async function expectKeysInTerminal(app: App, text: string, covered: string) {
  await type(app, text);
  await app.waitFor("id:onboarding", { state: "gone" });
  const copied = await copyTerminal(app, text);
  expect(copied).toContain(text);
  expect(copied.includes(covered)).toBe(false);
}

test("the app: after Skip for now, keys go to the terminal", async () => {
  const app = await firstRun("coveredskip");
  await app.press("role:button[Skip for now]");
  await expectKeysInTerminal(app, "skipped", "coveredskip");
}, 60000);

test("the app: after Start Using Nexu, keys go to the terminal", async () => {
  const app = await firstRun("coveredstart");
  for (const next of ["Customize the look and feel of Nexu", "Drive Nexu from the keyboard", "You're all set"]) {
    await app.press("role:button[Continue]");
    await app.waitFor(`text:${next}`);
  }
  await app.press("role:button[Start Using Nexu]");
  await expectKeysInTerminal(app, "finished", "coveredstart");
}, 60000);

test("the app: closing Find during onboarding does not give the terminal the keyboard", async () => {
  const app = await firstRun("coveredfind");
  await app.keyboard.press("ctrl+shift+f");
  await app.waitFor("id:find-input", { timeout: 5000 });
  await app.keyboard.press("escape");
  await app.waitFor("id:find-bar", { state: "gone", timeout: 5000 });
  await type(app, "findleak");
  await app.press("role:button[Skip for now]");
  await app.waitFor("id:onboarding", { state: "gone" });
  await type(app, "readyfind");
  const text = await copyTerminal(app, "readyfind");
  expect(text).toContain("readyfind");
  expect(text.includes("findleak")).toBe(false);
  expect(text.includes("coveredfind")).toBe(false);
}, 60000);

test("the app: closing Find after onboarding returns the keyboard to the terminal", async () => {
  const app = await firstRun("coveredafter");
  await app.press("role:button[Skip for now]");
  await app.waitFor("id:onboarding", { state: "gone" });
  await app.wait(300);
  await app.keyboard.press("ctrl+shift+f");
  await app.waitFor("id:find-input", { timeout: 5000 });
  await app.keyboard.press("escape");
  await app.waitFor("id:find-bar", { state: "gone", timeout: 5000 });
  await type(app, "afterfind");
  const text = await copyTerminal(app, "afterfind");
  expect(text).toContain("afterfind");
  expect(text.includes("coveredafter")).toBe(false);
}, 60000);

test("the app: choosing a directory during onboarding does not give the terminal the keyboard", async () => {
  const app = await firstRun("coveredpalette");
  await app.keyboard.press("ctrl+shift+p");
  await app.type("id:palette-input", "go to directory");
  await app.press("id:palette-row-pane.goToDirectory");
  await app.waitFor("id:palette-row-here", { timeout: 5000 });
  await app.press("id:palette-row-here");
  await app.waitFor("id:command-palette", { state: "gone" });
  await type(app, "paletteleak");
  await app.press("role:button[Skip for now]");
  await app.waitFor("id:onboarding", { state: "gone" });
  await type(app, "readypalette");
  const text = await copyTerminal(app, "readypalette");
  expect(text).toContain("readypalette");
  expect(text.includes("paletteleak")).toBe(false);
  expect(text.includes("coveredpalette")).toBe(false);
}, 60000);
