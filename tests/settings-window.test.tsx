// Settings window focus on repeated Cmd+, / button presses, packaged version
// display, and the Terminal font picker's Monospaced / All Fonts filter.
//
//   NEXU_HOME=<a temp dir> NEXU_NO_DAEMON=1 nsh test tests/settings-window.test.tsx

import { expect, open, test } from "nsh/test";

test("re-opening Settings while already open brings it to the front and keeps its page", async () => {
  const app = await open("../App.tsx", {
    width: 1100,
    height: 700,
    platform: "macos",
    storage: { "nexu.settings.v1": JSON.stringify({ onboarded: true, revision: 7 }) },
  });
  await app.waitFor("id:pane-terminal", { timeout: 20000 });
  const main = app.window("main");
  const settings = app.window("settings");

  // Open Settings with Cmd+, and switch to Developer.
  await app.keyboard.press("cmd+,");
  await app.waitFor("id:settings-nav-developer", { timeout: 10000 });
  expect(settings.state()?.focused).toBe(true);
  await app.press("id:settings-nav-developer");
  await app.waitFor("id:page-developer");

  // Bring main window to the front, putting Settings in the background.
  await app.reopen();
  expect(main.state()?.focused).toBe(true);
  expect(settings.state()?.focused).toBe(false);

  // Pressing Cmd+, again focuses Settings and keeps the current page.
  await app.keyboard.press("cmd+,");
  await app.waitUntil(() => settings.state()?.focused === true, { timeout: 5000 });
  expect(main.state()?.focused).toBe(false);
  expect(app.shows("id:page-developer")).toBe(true);

  // Bringing Settings forward from the sidebar button works the same way.
  await app.reopen();
  expect(main.state()?.focused).toBe(true);
  expect(settings.state()?.focused).toBe(false);
  await app.press("id:sidebar-settings");
  await app.waitUntil(() => settings.state()?.focused === true, { timeout: 5000 });
  expect(main.state()?.focused).toBe(false);

  settings.dispose();
  main.dispose();
}, 40000);

test("Cmd+W with Settings in front closes Settings, not the pane behind it", async () => {
  const app = await open("../App.tsx", {
    width: 1100,
    height: 700,
    platform: "macos",
    storage: { "nexu.settings.v1": JSON.stringify({ onboarded: true, revision: 7 }) },
  });
  await app.waitFor("id:pane-terminal", { timeout: 20000 });
  const main = app.window("main");
  const settings = app.window("settings");

  await app.keyboard.press("cmd+,");
  await app.waitFor("id:settings-nav-developer", { timeout: 10000 });
  expect(settings.state()?.focused).toBe(true);

  await app.keyboard.press("cmd+w");
  await app.waitUntil(() => settings.state() === null, { timeout: 5000 });
  // The pane behind it is still there.
  expect(app.shows("id:pane-terminal")).toBe(true);

  main.dispose();
}, 40000);

test("Developer page shows and copies the installed app version from shellInfo", async () => {
  const app = await open("../App.tsx", {
    width: 1100,
    height: 700,
    platform: "macos",
    storage: { "nexu.settings.v1": JSON.stringify({ onboarded: true, shareUsage: false, revision: 7 }) },
    modules: {
      "nsh/updater": {
        shellInfo: { version: "0.2.0", build: 200 },
        checkForUpdate: () => null,
      },
    },
  });
  await app.waitFor("id:pane-terminal", { timeout: 20000 });
  await app.keyboard.press("cmd+,");
  const settings = app.window("settings");
  await app.waitFor("id:settings-nav-developer", { timeout: 10000 });
  await app.press("id:settings-nav-developer");
  await app.waitFor("id:page-developer");

  expect(app.shows("text:0.2.0")).toBe(true);
  await app.press("Copy");
  await app.waitUntil(() => (app.clipboard() ?? "").startsWith("Nexu 0.2.0\n"), { timeout: 5000 });

  await app.press("id:show-fps");
  await app.waitUntil(() => JSON.parse(app.storage()["nexu.settings.v1"] ?? "{}").showFps === true, { timeout: 5000 });

  settings.dispose();
}, 40000);

test("Terminal font picker lists system monospaced fonts and toggles to All Fonts", async () => {
  const app = await open("../App.tsx", {
    width: 1100,
    height: 700,
    platform: "macos",
    storage: { "nexu.settings.v1": JSON.stringify({ onboarded: true, shareUsage: false, revision: 7 }) },
    // The installed families are the host's (a Linux runner has no Menlo): fix them.
    modules: {
      "nex-native": {
        "Nex.monospacedFontFamilies": ["Menlo", "Monaco", "SF Mono"],
        "Nex.fontFamilies": ["Helvetica", "Menlo", "Monaco", "SF Mono", "Times New Roman"],
      },
    },
  });
  await app.waitFor("id:pane-terminal", { timeout: 20000 });
  await app.keyboard.press("cmd+,");
  const settings = app.window("settings");
  await app.waitFor("id:settings-nav-terminal", { timeout: 10000 });
  await app.press("id:settings-nav-terminal");
  await app.waitFor("id:page-terminal");

  await app.press("id:terminal-font-choose");
  await app.waitFor("id:font-picker-filter");
  // Monospaced is active by default: Menlo is present, Helvetica is not.
  expect(app.shows("text:Menlo")).toBe(true);
  expect(app.shows("text:Helvetica")).toBe(false);

  // Switching to All Fonts shows proportional system fonts too.
  await app.press("All Fonts");
  await app.waitFor("text:Helvetica");

  // Back to Monospaced and pick Menlo.
  await app.press("Monospaced");
  await app.waitUntil(() => !app.shows("text:Helvetica"));
  await app.press("text:Menlo");
  await app.waitUntil(() => JSON.parse(app.storage()["nexu.settings.v1"] ?? "{}").fontFamily === "Menlo", { timeout: 5000 });

  settings.dispose();
}, 40000);

test("Advanced font settings gather every font control and update preview and panes live", async () => {
  const app = await open("../App.tsx", {
    width: 1100,
    height: 700,
    platform: "macos",
    storage: { "nexu.settings.v1": JSON.stringify({ onboarded: true, revision: 8 }) },
    modules: {
      "nex-native": {
        "Nex.monospacedFontFamilies": ["Menlo", "Monaco", "SF Mono"],
        "Nex.fontFamilies": ["Helvetica", "Menlo", "Monaco", "SF Mono", "Times New Roman"],
      },
    },
  });
  await app.waitFor("id:pane-terminal", { timeout: 20000 });
  const stored = () => JSON.parse(app.storage()["nexu.settings.v1"] ?? "{}");
  const pane = (n = 0) => app.nativeProps(`id:pane-terminal >> nth=${n}`)!.props as Record<string, any>;
  const span = (id: string) => app.spanStyle(`id:${id}`);
  const setNumber = async (id: string, value: string) => {
    await app.clear(`id:${id}`);
    await app.type(`id:${id}`, value);
    await app.submit(`id:${id}`);
  };

  // An old save starts every pane at the independent 400/600 defaults.
  expect(pane().fontWeight).toBe(400);
  expect(pane().boldFontWeight).toBe(600);

  await app.keyboard.press("cmd+,");
  await app.waitFor("id:settings-nav-terminal", { timeout: 10000 });
  await app.press("id:settings-nav-terminal");
  await app.waitFor("id:page-terminal");

  // The main page keeps the font picker and the common quick adjustments.
  expect(app.shows("id:terminal-font-choose")).toBe(true);
  expect(app.shows("id:font-size")).toBe(true);
  expect(app.shows("id:line-height")).toBe(true);
  expect(app.shows("id:font-weight")).toBe(false);
  expect(app.shows("id:advanced-font")).toBe(true);

  // Preview: regular, bold, italic and bold italic each use their own weight.
  expect(span("font-preview-regular").fontWeight).toBe(400);
  expect(span("font-preview-regular").italic).toBe(false);
  expect(span("font-preview-bold").fontWeight).toBe(600);
  expect(span("font-preview-italic").fontWeight).toBe(400);
  expect(span("font-preview-italic").italic).toBe(true);
  expect(span("font-preview-bold-italic").fontWeight).toBe(600);
  expect(span("font-preview-bold-italic").italic).toBe(true);

  // The main page's quick adjustment shares the same control and preview.
  await setNumber("font-size", "16");
  await app.waitUntil(() => stored().fontSize === 16, { timeout: 5000 });
  expect(span("font-preview-regular").fontSize).toBe(16);

  await app.press("id:advanced-font");
  await app.waitFor("id:page-terminal-font");

  // Every font control is on the detail page.
  for (const id of ["terminal-font-choose", "font-size", "font-weight", "bold-font-weight", "line-height", "character-spacing", "fallback-font-add", "font-preview"]) {
    expect(app.shows(`id:${id}`)).toBe(true);
  }
  expect(app.shows("text:Regular weight")).toBe(true);
  expect(app.shows("text:Bold weight")).toBe(true);

  // Font selection is shared with the main page and updates the preview.
  await app.press("id:terminal-font-choose");
  await app.waitFor("id:font-picker-filter");
  await app.press("text:Menlo");
  await app.waitUntil(() => stored().fontFamily === "Menlo", { timeout: 5000 });
  expect(span("font-preview-regular").fontFamily).toContain("Menlo");

  await setNumber("font-size", "18");
  await setNumber("line-height", "120");
  await setNumber("character-spacing", "1.5");
  await setNumber("font-weight", "500");
  await setNumber("bold-font-weight", "800");

  await app.waitUntil(() => {
    const s = stored();
    return s.fontSize === 18 && s.lineHeight === 20 && s.characterSpacing === 1.5 && s.fontWeight === 500 && s.boldFontWeight === 800;
  }, { timeout: 5000 });

  // The preview follows every font setting, including italic and bold italic.
  const regular = span("font-preview-regular");
  const italic = span("font-preview-italic");
  const bold = span("font-preview-bold");
  const boldItalic = span("font-preview-bold-italic");
  expect(regular.fontSize).toBe(18);
  expect(regular.lineHeight).toBe(27);
  expect(regular.letterSpacing).toBe(1.5);
  expect(regular.fontFamily).toContain("Menlo");
  expect(regular.fontWeight).toBe(500);
  expect(italic.fontWeight).toBe(500);
  expect(italic.italic).toBe(true);
  expect(bold.fontWeight).toBe(800);
  expect(bold.italic).toBe(false);
  expect(boldItalic.fontWeight).toBe(800);
  expect(boldItalic.italic).toBe(true);
  expect(pane().fontWeight).toBe(500);
  expect(pane().boldFontWeight).toBe(800);

  // A second pane gets the same settings, and the values survive closing Settings.
  await app.keyboard.press("cmd+w");
  await app.waitUntil(() => app.window("settings").state() === null, { timeout: 5000 });
  await app.keyboard.press("cmd+d");
  await app.waitUntil(() => app.count("id:pane-terminal") === 2, { timeout: 10000 });
  expect(pane(0).fontWeight).toBe(500);
  expect(pane(0).boldFontWeight).toBe(800);
  expect(pane(1).fontWeight).toBe(500);
  expect(pane(1).boldFontWeight).toBe(800);
  expect(pane(1).fontFamily).toContain("Menlo");
  app.dispose();
}, 60000);

test("Font weight fields hold values to whole steps from 100 to 900", async () => {
  const app = await open("../App.tsx", {
    width: 1100,
    height: 700,
    platform: "macos",
    storage: { "nexu.settings.v1": JSON.stringify({ onboarded: true, revision: 8 }) },
  });
  await app.waitFor("id:pane-terminal", { timeout: 20000 });
  await app.keyboard.press("cmd+,");
  await app.waitFor("id:settings-nav-terminal", { timeout: 10000 });
  await app.press("id:settings-nav-terminal");
  await app.waitFor("id:page-terminal");
  await app.press("id:advanced-font");
  await app.waitFor("id:page-terminal-font");

  const stored = () => JSON.parse(app.storage()["nexu.settings.v1"] ?? "{}");
  const setNumber = async (id: string, value: string) => {
    await app.clear(`id:${id}`);
    await app.type(`id:${id}`, value);
    await app.submit(`id:${id}`);
  };

  await setNumber("font-weight", "950");
  await app.waitUntil(() => stored().fontWeight === 900, { timeout: 5000 });
  await setNumber("bold-font-weight", "50");
  await app.waitUntil(() => stored().boldFontWeight === 100, { timeout: 5000 });

  expect(app.spanStyle("id:font-preview-regular").fontWeight).toBe(900);
  expect(app.spanStyle("id:font-preview-bold").fontWeight).toBe(100);
  expect(app.spanStyle("id:font-preview-bold-italic").fontWeight).toBe(100);
  app.dispose();
}, 60000);

test("Terminal Colors, Cursor, Keyboard and Scrolling settings persist", async () => {
  const app = await open("../App.tsx", {
    width: 1100,
    height: 700,
    platform: "macos",
    storage: { "nexu.settings.v1": JSON.stringify({ onboarded: true, shareUsage: false, revision: 7 }) },
  });
  await app.waitFor("id:pane-terminal", { timeout: 20000 });
  await app.keyboard.press("cmd+,");
  const settings = app.window("settings");
  await app.waitFor("id:settings-nav-terminal", { timeout: 10000 });
  await app.press("id:settings-nav-terminal");
  await app.waitFor("id:page-terminal");

  const stored = () => JSON.parse(app.storage()["nexu.settings.v1"] ?? "{}");

  // Colors: Force theme palette + Bold text uses bright colors.
  await app.press("id:force-theme-palette");
  await app.press("id:bold-bright-colors");
  await app.press("Standard ANSI");

  // Cursor: style segmented, blink speed, rounded corners, smooth movement, force style.
  await app.press("Bar");
  await app.press("id:cursor-blink");
  await app.press("Fast");
  await app.press("id:cursor-rounded");
  await app.press("id:cursor-smooth-movement");
  await app.press("id:cursor-force-style");

  // Keyboard (macOS): Option key.
  await app.press("id:option-as-alt");
  await app.press("Alt (Meta)");

  // Scrolling: Smooth scrolling.
  await app.press("id:smooth-scrolling");

  await app.waitUntil(
    () => {
      const s = stored();
      return (
        s.forceThemePalette === true &&
        s.boldBrightColors === "ansi" &&
        s.cursorStyle === "bar" &&
        s.cursorBlink === "fast" &&
        s.cursorRounded === true &&
        s.cursorSmoothMovement === false &&
        s.forceCursorStyle === true &&
        s.optionAsAlt === "alt" &&
        s.smoothScrolling === false
      );
    },
    { timeout: 5000 },
  );

  settings.dispose();
}, 40000);
