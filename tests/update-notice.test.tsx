// The update notice and failure paths: what it says from the check to the
// relaunch, with the updater and native executable/server detection stood in for.
//
//   NEXU_HOME=<a temp dir> NEXU_NO_DAEMON=1 nsh test tests/update-notice.test.tsx

import { expect, open, test } from "nsh/test";
import { isScoopPath } from "../src/state/updates";

const UPDATE = { version: "9.9.10", build: 2, notes: "", canInstall: true };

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
  if (opts.origin !== undefined) nexNative["Nex.status"] = () => () => ({ state: "connected", origin: opts.origin, generation: 1 });
  if (opts.serverBinary !== undefined) nexNative["Nex.serverBinary"] = opts.serverBinary;
  if (opts.executablePath !== undefined) nexNative["Nex.executablePath"] = opts.executablePath;
  if (Object.keys(nexNative).length > 0) modules["nex-native"] = nexNative;
  const app = await open("../App.tsx", {
    width: 1100,
    height: 700,
    platform: "macos",
    storage: { "nexu.settings.v1": JSON.stringify({ onboarded: true, askFullDiskAccess: false, revision: 7, ...(opts.settings ?? {}) }) },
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

test("a Scoop app executable suppresses updates even when the server path is elsewhere", async () => {
  let checks = 0;
  const { app, calls } = await startWith({
    settings: { autoDownloadUpdates: true, autoInstallUpdates: true },
    executablePath: "C:\\Users\\me\\scoop\\apps\\nexu\\current\\Nexu.exe",
    serverBinary: "/home/me/.local/share/Nexu/nexud",
    checkForUpdate: () => {
      checks++;
      return UPDATE;
    },
  });
  await app.wait(9000);
  expect(checks).toBe(0);
  await openUpdatesInPalette(app);
  await app.waitFor("text:Run scoop update nexu to update Nexu.");
  expect(app.shows("id:update-notice-action")).toBe(false);
  await app.press("id:update-notice-close");
  await app.keyboard.press("cmd+,");
  await app.waitFor("id:page-general", { timeout: 10000 });
  expect(app.shows("text:Updates are managed by Scoop")).toBe(true);
  expect(app.shows("text:Nexu is up to date")).toBe(false);
  for (const id of ["update-check", "auto-download-updates", "auto-install-updates"]) {
    expect(app.accessibility(`id:${id}`)?.disabled).toBe(true);
  }
  expect(checks).toBe(0);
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
