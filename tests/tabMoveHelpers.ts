import { open, type App, type Platform } from "nsh/test";

export type { App };

export const BASE = { onboarded: true, revision: 8, keymap: "default", closeConfirm: "never" } as const;

export async function start(
  layout: "left" | "above",
  opts: { platform?: Platform; settings?: object; entry?: string; storage?: object } = {},
): Promise<App> {
  const app = await open(opts.entry ?? "../App.tsx", {
    platform: opts.platform ?? "windows",
    width: 1302,
    height: 760,
    storage: {
      "nexu.settings.v1": JSON.stringify({ ...BASE, toolbarLayout: layout, sidebarVisible: layout === "left", ...(opts.settings ?? {}) }),
      ...(opts.storage ?? {}),
    },
  });
  await app.waitFor(layout === "left" ? "id:sidebar-tab-0" : "id:tab-0", { timeout: 20000 });
  return app;
}

export async function command(app: App, id: string, query: string): Promise<void> {
  await app.press("id:toolbar-palette");
  await app.waitFor("id:palette-input");
  await app.type("id:palette-input", query);
  await app.waitFor(`id:palette-row-${id}`, { timeout: 5000 });
  await app.press(`id:palette-row-${id}`);
}

export async function nameTab(app: App, name: string): Promise<void> {
  await command(app, "tab.rename", "rename tab");
  await app.type("id:palette-input", name);
  await app.keyboard.press("enter");
  await app.waitFor(`role:tab[${name}]`, { timeout: 5000 });
}

export async function newSession(app: App, name: string): Promise<void> {
  const sidebar = app.shows("id:session-sidebar");
  const beforeTabs = app.count("role:tab");
  const beforeLabel = app.accessibility("id:session-pill")?.label;
  await command(app, "session.new", "new session");
  if (sidebar) await app.waitUntil(() => app.count("role:tab") === beforeTabs + 1, { timeout: 10000 });
  else await app.waitUntil(() => app.accessibility("id:session-pill")?.label !== beforeLabel, { timeout: 10000 });
  await command(app, "session.rename", "rename session");
  await app.type("id:palette-input", name);
  await app.keyboard.press("enter");
  if (sidebar) await app.waitFor(`label:Session ${name}`, { timeout: 5000 });
  else await app.waitUntil(() => app.accessibility("id:session-pill")?.label === `Sessions: ${name}`, { timeout: 5000 });
}

export async function addTab(app: App, name: string): Promise<void> {
  const before = app.count("role:tab");
  await app.press("id:toolbar-new-tab");
  await app.waitUntil(() => app.count("role:tab") === before + 1, { timeout: 10000 });
  await nameTab(app, name);
}

export const y = (app: App, name: string) => app.layout(`role:tab[${name}]`)!.y;
export const x = (app: App, name: string) => app.layout(`role:tab[${name}]`)!.x;
