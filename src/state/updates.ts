// Updates of Nexu itself (Settings ▸ General, "Check for Updates…"):
// checked at launch and every few hours from the GitHub releases named in
// nsh.json's "updater", downloaded in the background, and installed when
// the app quits or on "Install Update and Relaunch". A build whose nsh.json
// has no "updater" (the committed file) has updates disabled. A Scoop
// install still checks the signed manifest, but Scoop owns its upgrades: it
// only notifies `scoop update nexu` and never replaces its own files.
// Sessions live in nexud when a detached server is present; in embedded
// mode they end with the app, so updates there never schedule an automatic
// install on quit and never promise that running sessions are kept.

import { appInfo, computed, openUrl, signal } from "nsh";
import { checkForUpdate, downloadUpdate, installAndRestart, installOnQuit, shellInfo, type AppUpdate } from "nsh/updater";
import { Nex } from "nex-native";
import { status } from "../nex/client";
import { setSetting, settings } from "./settings";
import { showToast } from "./toasts";
import { confirmClose, settingsOpen } from "./ui";

export type UpdateState =
  /** A development run, or a build without an updater: nothing to check. */
  | { kind: "unavailable" }
  /** Managed by Scoop: it checks for a newer version, but only
   * `scoop update nexu` upgrades it and no download or install is offered. */
  | { kind: "scoop"; status: "idle" | "checking" | "upToDate" }
  | { kind: "scoop"; status: "available"; version: string }
  | { kind: "scoop"; status: "error"; message: string }
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "upToDate" }
  /** Found; not downloaded (automatic downloads are off, or it cannot install here). */
  | { kind: "available"; update: AppUpdate }
  | { kind: "downloading"; update: AppUpdate; progress: number | null }
  /** Downloaded and checked; installs as the app quits when `onQuit`. */
  | { kind: "ready"; update: AppUpdate; onQuit: boolean }
  | { kind: "error"; message: string };

export const updateState = signal<UpdateState>({ kind: "idle" });

/** Whether the person is to be told: they asked, or an update is ready. */
const telling = signal(false);
/** A dismissed Scoop version: later background checks stay quiet for it. */
let dismissedScoopVersion: string | null = null;

export interface UpdateNotice {
  text: string;
  /** Under way: a spinner, nothing to press. */
  busy: boolean;
  /** Downloaded: only the relaunch is left. */
  ready: boolean;
  action?: string;
}

export const SCOOP_HINT = "Run scoop update nexu to update Nexu.";
/** The notice and Settings line for a newer Scoop-managed version. */
export function scoopAvailableText(version: string): string {
  return `Nexu ${version} is available. ${SCOOP_HINT}`;
}
const RELEASES_URL = "https://github.com/4fuu/nexu/releases/latest";

/** What the update notice says now; null: none. */
export const updateNotice = computed((): UpdateNotice | null => {
  const s = updateState();
  if (!telling()) return null;
  switch (s.kind) {
    case "available":
      return { text: `Nexu ${s.update.version} is available`, busy: false, ready: false, action: s.update.canInstall ? "Update Now" : "Download" };
    case "downloading":
      return { text: s.progress ? `Downloading update… ${Math.round(s.progress * 100)}%` : "Downloading update…", busy: true, ready: false };
    case "ready":
      return {
        text: hasDetachedServer()
          ? s.onQuit ? "Update ready. It installs when Nexu quits." : "Update ready. Restart Nexu to finish."
          : "Update ready. Restarting ends running sessions.",
        busy: false,
        ready: true,
        action: "Relaunch Now",
      };
    case "scoop":
      if (s.status !== "available") return null;
      return { text: scoopAvailableText(s.version), busy: false, ready: false };
    default:
      return null;
  }
});

export const dismissUpdateNotice = () => {
  const s = updateState();
  if (s.kind === "scoop" && s.status === "available") dismissedScoopVersion = s.version;
  telling.set(false);
};

/** The installed version ("0.1.0 (1)"), or null in a development run. */
export function installedVersion(): string | null {
  try {
    const s = shellInfo();
    return s.version ? `${s.version}${s.build != null ? ` (${s.build})` : ""}` : null;
  } catch {
    return null;
  }
}

/** This build's version: the packaged app's version when installed, else
 * the version the app was built with. */
export function appVersion(): string {
  try {
    const v = shellInfo().version;
    if (v) return v;
  } catch {
    // Development run or test without nsh/updater.
  }
  try {
    const v = appInfo().version;
    if (v) return v;
  } catch {
    // Test without app info.
  }
  return Nex.version();
}

/** Whether this run can update itself at all (a packaged build with updater config). */
export function updatesAvailableHere(): boolean {
  return installedVersion() != null;
}

/** A Scoop-managed executable lives under <root>/scoop/apps/nexu/ (or any
 * custom Scoop root's apps/nexu/current or versioned directory). */
export function isScoopPath(path: string | null | undefined): boolean {
  if (!path) return false;
  const normalized = path.replace(/\\/g, "/").toLowerCase();
  return (
    normalized.includes("/scoop/apps/nexu/") ||
    normalized.startsWith("scoop/apps/nexu/") ||
    /(?:^|\/)apps\/nexu\/(?:current|\d{4}\.\d{1,4}\.\d{1,2})\//.test(normalized)
  );
}

/** Whether this app was installed by Scoop (which owns its upgrades). */
export function isScoopInstall(): boolean {
  return isScoopPath(Nex.executablePath());
}

/** Whether sessions run in a server outside this app process. */
export function hasDetachedServer(): boolean {
  const connection = status();
  return connection.state === "connected" && (connection.origin === "spawned" || connection.origin === "running");
}

const HOURS = 60 * 60 * 1000;
const INTERVAL = 4 * HOURS;
let started = false;
let busy = false;

/** Checks at launch (a few seconds in) and every 4 hours after. */
export function startUpdates() {
  if (started) return;
  started = true;
  if (!updatesAvailableHere()) {
    updateState.set({ kind: "unavailable" });
    return;
  }
  if (isScoopInstall()) updateState.set({ kind: "scoop", status: "idle" });
  setTimeout(() => void checkForUpdates({ quiet: true }), 8000);
  setInterval(() => void checkForUpdates({ quiet: true }), INTERVAL);
}

async function checkScoopForUpdates(quiet: boolean): Promise<void> {
  if (!updatesAvailableHere()) {
    updateState.set({ kind: "unavailable" });
    if (!quiet) {
      showToast({ kind: "info", title: "Updates are disabled in this build", body: "This build has no update source configured." }, 3500);
    }
    return;
  }
  busy = true;
  updateState.set({ kind: "scoop", status: "checking" });
  try {
    const found = await checkForUpdate();
    setSetting("lastUpdateCheck", Date.now());
    if (!found) {
      updateState.set({ kind: "scoop", status: "upToDate" });
      if (!quiet) showToast({ kind: "success", title: "Nexu is up to date" }, 2500);
      return;
    }
    updateState.set({ kind: "scoop", status: "available", version: found.version });
    if (!quiet || found.version !== dismissedScoopVersion) telling.set(true);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    updateState.set({ kind: "scoop", status: "error", message });
    if (!quiet) showToast({ kind: "error", title: "Couldn't check for updates", body: message }, 5000);
  } finally {
    busy = false;
  }
}

/**
 * Asks for a newer version. `quiet` (the background checks) says nothing
 * unless an update is ready; otherwise the result shows in Settings and a
 * notice.
 */
export async function checkForUpdates(opts: { quiet?: boolean } = {}): Promise<void> {
  if (busy) return;
  if (isScoopInstall()) {
    await checkScoopForUpdates(opts.quiet ?? false);
    return;
  }
  const st = updateState();
  // A downloaded update stays ready; checking again would only find it again.
  if (st.kind === "ready" || st.kind === "downloading") {
    if (!opts.quiet) telling.set(true);
    return;
  }
  if (!updatesAvailableHere()) {
    updateState.set({ kind: "unavailable" });
    if (!opts.quiet) {
      showToast({ kind: "info", title: "Updates are disabled in this build", body: "This build has no update source configured." }, 3500);
    }
    return;
  }
  busy = true;
  updateState.set({ kind: "checking" });
  try {
    const found = await checkForUpdate();
    setSetting("lastUpdateCheck", Date.now());
    if (!found) {
      updateState.set({ kind: "upToDate" });
      if (!opts.quiet) showToast({ kind: "success", title: "Nexu is up to date" }, 2500);
      return;
    }
    if (found.canInstall && settings().autoDownloadUpdates) {
      busy = false;
      await download(found, opts.quiet ? "quiet" : "notify");
      return;
    }
    updateState.set({ kind: "available", update: found });
    if (!opts.quiet) telling.set(true);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    updateState.set({ kind: "error", message });
    if (!opts.quiet) showToast({ kind: "error", title: "Couldn't check for updates", body: message }, 5000);
  } finally {
    busy = false;
  }
}

async function download(update: AppUpdate, mode: "quiet" | "notify" | "restart"): Promise<boolean> {
  const quiet = mode === "quiet";
  if (busy) return false;
  if (isScoopInstall()) return false;
  busy = true;
  if (!quiet) telling.set(true);
  updateState.set({ kind: "downloading", update, progress: 0 });
  try {
    await downloadUpdate(({ received, total }) => {
      updateState.set({ kind: "downloading", update, progress: total ? received / total : null });
    });
    let onQuit = false;
    // An embedded server ends with the app, and Scoop owns its installation:
    // never schedule either to replace the app in the background on quit.
    if (mode !== "restart" && settings().autoInstallUpdates && hasDetachedServer() && !isScoopInstall()) {
      await installOnQuit();
      onQuit = true;
    }
    updateState.set({ kind: "ready", update, onQuit });
    telling.set(true);
    return true;
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    updateState.set({ kind: "error", message });
    if (!quiet) showToast({ kind: "error", title: "Couldn't download the update", body: message }, 5000);
    return false;
  } finally {
    busy = false;
  }
}

/** Downloads the update found (when it has not been) and relaunches into it.
 * Where this run cannot replace the app (`canInstall` false: a read-only or
 * translocated location), it opens the Nexu releases page instead. */
export async function installUpdate(): Promise<void> {
  if (isScoopInstall()) return;
  const st = updateState();
  if (st.kind === "available") {
    if (!st.update.canInstall) {
      void openUrl(RELEASES_URL);
      return;
    }
    if (!(await download(st.update, "restart"))) return;
  } else if (st.kind !== "ready") {
    return;
  }
  if (!hasDetachedServer()) {
    settingsOpen.set(false);
    confirmClose.set({
      title: "Restart Nexu to update?",
      body: "Restarting may end running sessions. Save your work before continuing.",
      confirm: "Restart and Update",
      run: () => void restartForUpdate(),
    });
    return;
  }
  await restartForUpdate();
}

async function restartForUpdate() {
  if (isScoopInstall() || updateState().kind !== "ready") return;
  try {
    await installAndRestart();
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    updateState.set({ kind: "error", message });
    showToast({
      kind: "error",
      title: "Couldn't install the update",
      body: `${message} Nexu was left as it was; close programs or end sessions that may lock it, then try again later.`,
    }, 6000);
  }
}

/** Whether there is an update to install now. */
export function canInstallUpdate(): boolean {
  if (isScoopInstall()) return false;
  const st = updateState();
  return st.kind === "ready" || (st.kind === "available" && st.update.canInstall);
}

/** "Last checked 33 minutes ago", as Rex says it. */
export function lastCheckedLabel(now = Date.now()): string {
  const at = settings().lastUpdateCheck;
  if (at == null) return "Not checked yet";
  const mins = Math.max(0, Math.round((now - at) / 60000));
  if (mins < 1) return "Last checked just now";
  if (mins < 60) return `Last checked ${mins} minute${mins === 1 ? "" : "s"} ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `Last checked ${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  return `Last checked ${days} day${days === 1 ? "" : "s"} ago`;
}
