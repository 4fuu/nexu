// The update notice and failure paths: what it says from the check to the
// relaunch, with the updater and native executable/server detection stood in for.
//
//   NEXU_HOME=<a temp dir> NEXU_NO_DAEMON=1 nsh test tests/update-notice.test.tsx

import { expect, open, test } from "nsh/test";
import { isScoopPath } from "../src/state/updates";

const UPDATE = { version: "9.9.10", build: 2, notes: "", canInstall: true };
const SCOOP_EXE = "C:\\Users\\me\\scoop\\apps\\nexu\\current\\Nexu.exe";

test("Scoop paths are recognized without confusing Nex or source installs", () => {
  expect(isScoopPath("C:\\Users\\me\\scoop\\apps\\nexu\\current\\Nexu.exe")).toBe(true);
  expect(isScoopPath("C:\\ProgramData\\scoop\\apps\\nexu\\2026.1219.1\\Nexu.exe")).toBe(true);
  expect(isScoopPath("D:\\Tools\\apps\\nexu\\current\\Nexu.exe")).toBe(true);
  expect(isScoopPath("C:\\Users\\me\\scoop\\apps\\nex\\current\\Nex.exe")).toBe(false);
  expect(isScoopPath("/home/me/.local/share/Nexu/Nexu")).toBe(false);
  expect(isScoopPath(null)).toBe(false);
});

type StartOptions = {
  settings?: object;
  update?: object | null;
  shellInfo?: object;
  serverBinary?: string | null;
  origin?: "spawned" | "running" | "embedded" | null;
  executablePath?: string | null;
  checkForUpdate?: () => unknown;
  downloadUpdate?: () => unknown;
  installOnQuit?: () => unknown;
  installAndRestart?: () => unknown;
  clock?: boolean;
};

async function startWith(opts: StartOptions = {}) {
  const calls: string[] = [];
  type ModuleMock = Record<string, {} | null | ((...args: any[]) => unknown)>;
  const modules: Record<string, ModuleMock> = {
    "nsh/updater": {
      shellInfo: opts.shellInfo ?? { version: "9.9.9", build: 1 },
      checkForUpdate: opts.checkForUpdate ?? (() => (opts.update === undefined ? UPDATE : opts.update)),
      downloadUpdate: opts.downloadUpdate ?? (() => void calls.push("download")),
      installOnQuit: opts.installOnQuit ?? (() => void calls.push("onQuit")),
      installAndRestart: opts.installAndRestart ?? (() => void calls.push("restart")),
    },
  };
  const nexNative: ModuleMock = {};
  if (opts.serverBinary !== undefined) nexNative["Nex.serverBinary"] = opts.serverBinary;
  if (opts.executablePath !== undefined) nexNative["Nex.executablePath"] = opts.executablePath;
  if (Object.keys(nexNative).length > 0) modules["nex-native"] = nexNative;
  const app = await open(opts.origin === undefined ? "../App.tsx" : "./ServerHarness.tsx", {
    width: 1100,
    height: 700,
    platform: "macos",
    ...(opts.clock ? { clock: {} } : {}),
    storage: {
      "nexu.settings.v1": JSON.stringify({ onboarded: true, askFullDiskAccess: false, revision: 7, ...(opts.settings ?? {}) }),
      ...(opts.origin ? { "test.serverOrigin": opts.origin } : {}),
    },
    modules,
  });
  await app.waitFor("id:pane-terminal", { timeout: 20000 });
  return { app, calls };
}

async function openUpdatesInPalette(app: Awaited<ReturnType<typeof open>>) {
  await app.keyboard.press("cmd+shift+p");
  await app.type("id:palette-input", "check for updates");
  await app.keyboard.press("enter");
}

async function start(settings: object = {}, update: object = UPDATE) {
  const { app, calls } = await startWith({ settings, update, origin: "running" });
  await openUpdatesInPalette(app);
  await app.waitFor("id:update-notice");
  return { app, calls };
}

test("a downloaded update stays offered until it is relaunched", async () => {
  const { app, calls } = await start({ autoDownloadUpdates: true, autoInstallUpdates: false });
  await app.waitFor("text:Relaunch Now");
  await app.wait(9000);
  expect(app.shows("id:update-notice")).toBe(true);
  await app.press("id:update-notice-action");
  expect(calls).toEqual(["download", "restart"]);
}, 60000);

test("with downloads off it offers the update, and closes", async () => {
  const { app, calls } = await start({ autoDownloadUpdates: false });
  await app.waitFor("text:Update Now");
  await app.press("id:update-notice-close");
  expect(app.shows("id:update-notice")).toBe(false);
  expect(calls).toEqual([]);
}, 60000);

test("an update this run cannot install opens Nexu's release page, not the manifest URL", async () => {
  const { app, calls } = await start({ autoDownloadUpdates: true }, { ...UPDATE, canInstall: false, url: "https://example.com/nex.tar.gz" });
  await app.waitFor("text:Download");
  await app.press("id:update-notice-action");
  await app.waitUntil(() => app.openedUrls().length > 0);
  expect(app.openedUrls()).toEqual(["https://github.com/4fuu/nexu/releases/latest"]);
  expect(calls).toEqual([]);
}, 60000);

test("a build without update configuration never checks for updates", async () => {
  let checks = 0;
  const { app, calls } = await startWith({
    settings: { autoDownloadUpdates: true },
    shellInfo: { version: null, build: null },
    checkForUpdate: () => {
      checks++;
      return UPDATE;
    },
  });
  await app.wait(9000);
  expect(checks).toBe(0);
  await openUpdatesInPalette(app);
  await app.waitFor("text:Updates are disabled in this build");
  expect(checks).toBe(0);
  expect(calls).toEqual([]);
}, 60000);

test("a Scoop install checks at startup and shows the version with the Scoop command", async () => {
  let checks = 0;
  const { app, calls } = await startWith({
    settings: { autoDownloadUpdates: true, autoInstallUpdates: true },
    executablePath: SCOOP_EXE,
    serverBinary: "/home/me/.local/share/Nexu/nexud",
    clock: true,
    checkForUpdate: () => {
      checks++;
      return UPDATE;
    },
  });
  await app.clock!.runFor(8000);
  await app.waitFor("id:update-notice");
  expect(checks).toBe(1);
  expect(app.texts().some((text) => text.includes("9.9.10 · scoop update nexu"))).toBe(true);
  expect(app.shows("id:update-notice-action")).toBe(false);
  await app.press("id:update-notice-close");
  expect(app.shows("id:update-notice")).toBe(false);
  expect(app.openedUrls()).toEqual([]);
  expect(calls).toEqual([]);
}, 60000);

test("a dismissed Scoop version stays quiet in background checks until a newer one appears", async () => {
  let checks = 0;
  let found: object = UPDATE;
  const { app, calls } = await startWith({
    settings: { autoDownloadUpdates: true, autoInstallUpdates: true },
    executablePath: SCOOP_EXE,
    clock: true,
    checkForUpdate: () => {
      checks++;
      return found;
    },
  });
  await app.clock!.runFor(8000);
  await app.waitFor("id:update-notice");
  expect(checks).toBe(1);
  await app.press("id:update-notice-close");
  expect(app.shows("id:update-notice")).toBe(false);

  await app.clock!.fastForward(4 * 60 * 60 * 1000);
  expect(checks).toBe(2);
  expect(app.shows("id:update-notice")).toBe(false);

  found = { ...UPDATE, version: "9.9.11" };
  await app.clock!.fastForward(4 * 60 * 60 * 1000);
  expect(checks).toBe(3);
  await app.waitFor("id:update-notice");
  expect(app.texts().some((text) => text.includes("9.9.11 · scoop update nexu"))).toBe(true);
  expect(app.openedUrls()).toEqual([]);
  expect(calls).toEqual([]);
}, 60000);

test("a dismissed Scoop version stays quiet after restarting while manual checks still show it", async () => {
  let checks = 0;
  const first = await startWith({
    settings: { autoDownloadUpdates: true, autoInstallUpdates: true },
    executablePath: SCOOP_EXE,
    clock: true,
    checkForUpdate: () => {
      checks++;
      return UPDATE;
    },
  });
  await first.app.clock!.runFor(8000);
  await first.app.waitFor("id:update-notice");
  await first.app.press("id:update-notice-close");
  await first.app.clock!.fastForward(200);
  await first.app.waitUntil(() => JSON.parse(first.app.storage()["nexu.settings.v1"] ?? "{}").dismissedScoopVersion === "9.9.10", { timeout: 5000 });
  const saved = JSON.parse(first.app.storage()["nexu.settings.v1"] ?? "{}");
  expect(saved.dismissedScoopVersion).toBe("9.9.10");
  first.app.dispose();

  let restartedChecks = 0;
  const second = await startWith({
    settings: saved,
    executablePath: SCOOP_EXE,
    clock: true,
    checkForUpdate: () => {
      restartedChecks++;
      return UPDATE;
    },
  });
  await second.app.clock!.runFor(8000);
  expect(restartedChecks).toBe(1);
  expect(second.app.shows("id:update-notice")).toBe(false);

  await openUpdatesInPalette(second.app);
  await second.app.waitFor("id:update-notice");
  expect(restartedChecks).toBe(2);
  expect(second.app.texts().some((text) => text.includes("9.9.10 · scoop update nexu"))).toBe(true);
  expect(second.app.openedUrls()).toEqual([]);
  expect(second.calls).toEqual([]);
}, 60000);

test("Scoop Settings checks manually and keeps automatic updates disabled without changing preferences", async () => {
  let checks = 0;
  const { app, calls } = await startWith({
    settings: { autoDownloadUpdates: true, autoInstallUpdates: true },
    executablePath: SCOOP_EXE,
    clock: true,
    checkForUpdate: () => {
      checks++;
      return UPDATE;
    },
  });
  await app.keyboard.press("cmd+,");
  await app.waitFor("id:page-general", { timeout: 10000 });
  expect(app.shows("text:Updates are managed by Scoop")).toBe(true);
  expect(app.accessibility("id:update-check")?.disabled).not.toBe(true);
  for (const id of ["auto-download-updates", "auto-install-updates"]) {
    expect(app.accessibility(`id:${id}`)?.disabled).toBe(true);
  }

  const before = checks;
  await app.press("id:update-check");
  await app.waitFor("id:update-notice", { timeout: 10000 });
  expect(checks).toBe(before + 1);
  expect(app.texts().some((text) => text.includes("9.9.10 · scoop update nexu"))).toBe(true);
  expect(app.texts().some((text) => text.includes("Nexu 9.9.10 is available. Run scoop update nexu to update Nexu."))).toBe(true);
  expect(app.shows("id:update-notice-action")).toBe(false);
  expect(app.shows("id:update-install")).toBe(false);
  expect(app.shows("id:update-download")).toBe(false);
  for (const id of ["auto-download-updates", "auto-install-updates"]) {
    expect(app.accessibility(`id:${id}`)?.disabled).toBe(true);
  }

  await app.clock!.runFor(300);
  const saved = JSON.parse(app.storage()["nexu.settings.v1"] ?? "{}");
  expect(saved.autoDownloadUpdates).toBe(true);
  expect(saved.autoInstallUpdates).toBe(true);
  expect(saved.lastUpdateCheck != null).toBe(true);
  expect(checks).toBeGreaterThanOrEqual(before + 1);
  expect(app.openedUrls()).toEqual([]);
  expect(calls).toEqual([]);
}, 60000);

test("manual Scoop checks can show a dismissed version again and report up to date", async () => {
  let checks = 0;
  let found: object | null = UPDATE;
  const { app } = await startWith({
    executablePath: SCOOP_EXE,
    clock: true,
    checkForUpdate: () => {
      checks++;
      return found;
    },
  });
  await app.clock!.runFor(8000);
  await app.waitFor("id:update-notice");
  await app.press("id:update-notice-close");
  expect(app.shows("id:update-notice")).toBe(false);

  await openUpdatesInPalette(app);
  await app.waitFor("id:update-notice");
  expect(checks).toBe(2);
  expect(app.texts().some((text) => text.includes("9.9.10 · scoop update nexu"))).toBe(true);

  found = null;
  await openUpdatesInPalette(app);
  await app.waitFor("text:Nexu is up to date");
  expect(checks).toBe(3);
  expect(app.shows("id:update-notice")).toBe(false);
}, 60000);

test("background Scoop checks stay silent when there is no update", async () => {
  let checks = 0;
  const { app } = await startWith({
    executablePath: SCOOP_EXE,
    clock: true,
    checkForUpdate: () => {
      checks++;
      return null;
    },
  });
  await app.clock!.runFor(8000);
  await app.clock!.fastForward(4 * 60 * 60 * 1000);
  expect(checks).toBe(2);
  expect(app.shows("id:update-notice")).toBe(false);
  expect(app.shows("id:toast")).toBe(false);
  expect(app.texts().some((text) => text.includes("Nexu is up to date"))).toBe(false);
}, 60000);

test("background Scoop check failures stay silent while manual checks report the error", async () => {
  let checks = 0;
  const { app, calls } = await startWith({
    executablePath: SCOOP_EXE,
    clock: true,
    checkForUpdate: () => {
      checks++;
      throw new Error("manifest unavailable");
    },
  });
  await app.clock!.runFor(8000);
  expect(checks).toBe(1);
  expect(app.shows("id:update-notice")).toBe(false);
  expect(app.shows("id:toast")).toBe(false);
  expect(app.texts().some((text) => text.includes("Couldn't check for updates"))).toBe(false);

  await openUpdatesInPalette(app);
  await app.waitFor("text:Couldn't check for updates");
  expect(checks).toBe(2);
  expect(app.texts().some((text) => text.includes("manifest unavailable"))).toBe(true);
  expect(app.openedUrls()).toEqual([]);
  expect(calls).toEqual([]);
}, 60000);

test("a Scoop server path does not make an app installed elsewhere a Scoop install", async () => {
  const { app } = await startWith({
    settings: { autoDownloadUpdates: false },
    executablePath: "/home/me/.local/share/Nexu/Nexu",
    serverBinary: "C:\\Users\\me\\scoop\\apps\\nexu\\current\\nexud.exe",
  });
  await openUpdatesInPalette(app);
  await app.waitFor("text:Update Now");
  expect(app.shows("id:update-notice-action")).toBe(true);
}, 60000);

test("a failed download reports the error and does not install", async () => {
  const { app, calls } = await startWith({
    settings: { autoDownloadUpdates: false },
    downloadUpdate: () => {
      throw new Error("download broke");
    },
  });
  await openUpdatesInPalette(app);
  await app.waitFor("text:Update Now");
  await app.press("id:update-notice-action");
  await app.waitFor("text:Couldn't download the update");
  expect(calls).toEqual([]);
}, 60000);

test("a failed install leaves Nexu as it was and asks to try later", async () => {
  const { app, calls } = await startWith({
    settings: { autoDownloadUpdates: false },
    origin: "spawned",
    installAndRestart: () => {
      throw new Error("file locked");
    },
  });
  await openUpdatesInPalette(app);
  await app.waitFor("text:Update Now");
  await app.press("id:update-notice-action");
  await app.waitFor("text:Couldn't install the update");
  expect(calls).toEqual(["download"]);
  expect(app.texts().some((text) => text.includes("Nexu was left as it was"))).toBe(true);
}, 60000);

test("an embedded server never schedules an install on quit and warns that sessions end", async () => {
  const { app, calls } = await startWith({
    settings: { autoDownloadUpdates: true, autoInstallUpdates: true },
    origin: "embedded",
    serverBinary: "C:\\Nexu\\nexud.exe",
  });
  await openUpdatesInPalette(app);
  await app.waitFor("text:Update ready. Restarting ends running sessions.");
  await app.press("id:update-notice-action");
  await app.waitFor("id:confirm-close");
  await app.press("id:confirm-keep");
  expect(calls).toEqual(["download"]);
  await app.press("id:update-notice-action");
  await app.press("id:confirm-close-action");
  await app.waitUntil(() => calls.includes("restart"));
  expect(calls).toEqual(["download", "restart"]);
}, 60000);

test("manual update with unknown session origin requires confirmation after download", async () => {
  const { app, calls } = await startWith({ settings: { autoDownloadUpdates: false }, origin: null });
  await openUpdatesInPalette(app);
  await app.waitFor("text:Update Now");
  await app.press("id:update-notice-action");
  await app.waitFor("id:confirm-close");
  expect(calls).toEqual(["download"]);
}, 60000);

test("a detached server schedules install on quit when the setting is on", async () => {
  const { app, calls } = await startWith({
    settings: { autoDownloadUpdates: true, autoInstallUpdates: true },
    origin: "spawned",
    serverBinary: null,
  });
  await openUpdatesInPalette(app);
  await app.waitFor("text:Update ready. It installs when Nexu quits.");
  expect(calls).toEqual(["download", "onQuit"]);
}, 60000);
