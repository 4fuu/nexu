// Rex plugins (rexpluginmarketplace.com): Lua code in ~/.config/nex that
// adds actions and keys, as in Rex. Settings ▸ Plugins installs them and
// sets their options. nex-native downloads and runs the Lua; this side
// answers what only the app can do: a picker or a text field in the
// Command Palette, a new window (a tab here) or split, the panes' list.
// Plugin actions show in the Command Palette and their keys are bound
// app-wide.

import { computed, effect, signal } from "nsh";
import { Nex } from "nex-native";
import * as A from "../nex/actions";
import { currentSession, currentTab, focusedPaneId, model, modelReceived, paneInfo, tabOfPane } from "../nex/client";
import { layoutPanes, type SplitDirection } from "../nex/types";
import { catalogPlugin, type CatalogPlugin } from "./plugin-catalog";
import { closeOverlay, openPalette, overlay } from "./ui";
import { showToast } from "./toasts";


export interface PluginAction {
  name: string;
  title: string;
  description?: string;
  category?: string;
  keywords?: string;
  plugin: string;
  hidden: boolean;
}

/** A folder in plugins/. */
export interface InstalledPlugin {
  id: string;
  enabled: boolean;
  /** init.lua loads it, with options of its own. */
  byInit: boolean;
  options: Record<string, unknown>;
  /** `owner/repo` and the commit, for one Nex downloaded. */
  repository: string | null;
  commit: string | null;
  error: string | null;
}

export interface PluginState {
  configDir: string;
  init: boolean;
  plugins: InstalledPlugin[];
  actions: PluginAction[];
  binds: { key: string; action: string }[];
  errors: string[];
}

export const pluginState = signal<PluginState | null>(null);

/** The actions the palette lists. */
export const pluginActions = computed(() => (pluginState()?.actions ?? []).filter((a) => !a.hidden));

export interface PickItem {
  id: string;
  /** The plugin's own id, given back as it was (a number stays one). */
  value: unknown;
  title: string;
  subtitle?: string;
}

/** The host call the palette is answering, if any. */
export const pluginPrompt = signal<
  | { id: number; kind: "pick"; title: string; placeholder?: string; items: PickItem[]; multiple: boolean }
  | { id: number; kind: "input"; title: string; placeholder?: string; value?: string }
  | null
>(null);

let started = false;

export async function startPlugins() {
  if (started) return;
  started = true;
  watchEvents();
  await Nex.startPlugins((e: any) => {
    switch (e?.type) {
      case "state":
        // A reload answered any open picker "cancelled": close it.
        if (pluginPrompt()) {
          pluginPrompt.set(null);
          const o = overlay();
          if (o?.kind === "palette" && o.page?.kind === "plugin") closeOverlay();
        }
        pluginState.set(e as PluginState);
        for (const err of (e as PluginState).errors) showToast({ kind: "error", title: "A plugin didn't load", body: err });
        for (const p of (e as PluginState).plugins) if (p.error) showToast({ kind: "error", title: `${pluginName(p.id)} didn't load`, body: p.error });
        break;
      case "host":
        void answer(e.id, e.kind, e.params ?? {});
        break;
      case "error":
        showToast({ kind: "error", title: `${titleOf(e.action)} failed`, body: String(e.message) });
        break;
      case "log":
        if (e.level === "error" || e.level === "warn") console.warn(`plugin: ${e.message}`);
        break;
    }
  });
}

/** Sends Rex's events for what changed in the panes and sessions to the
 * plugins' `rex.on` handlers. */
function watchEvents() {
  let panes = new Map<number, { title: string; cwd: string; program: string; pid: number | null }>();
  let sessions: Set<number> | null = null;
  let view = "";
  effect(() => {
    // Not the empty model before the server's first one: that would make
    // every session look new.
    if (!modelReceived()) return;
    const m = model();
    const next = new Map<number, { title: string; cwd: string; program: string; pid: number | null }>();
    for (const p of m.panes) {
      const now = { title: p.title, cwd: p.cwd, program: p.program, pid: p.pid };
      next.set(p.id, now);
      const was = panes.get(p.id);
      if (!was) continue;
      if (was.title === now.title && was.cwd === now.cwd && was.program === now.program && was.pid === now.pid) continue;
      const where = tabOfPane(p.id);
      const ctx = { session_id: where?.session.id ?? null, window_id: where?.tab.id ?? null, block_id: p.id };
      if (was.program !== now.program || was.pid !== now.pid) Nex.pluginEvent("terminal.process_changed", ctx, { foreground: foreground(p.id) });
      if (was.title !== now.title) Nex.pluginEvent("terminal.title_changed", ctx, { title: now.title, owner: { pid: now.pid } });
      if (was.cwd !== now.cwd) Nex.pluginEvent("terminal.pwd_changed", ctx, { pwd: now.cwd, owner: { pid: now.pid } });
    }
    panes = next;
    const ids = new Set(m.sessions.map((s) => s.id));
    if (sessions) for (const s of ids) if (!sessions.has(s)) Nex.pluginEvent("session_created", { session_id: s }, { session_id: s });
    sessions = ids;
    const s = currentSession();
    const tab = currentTab();
    const v = `${s?.id}:${tab?.id}`;
    if (view && v !== view) Nex.pluginEvent("client_changed", { session_id: s?.id ?? null }, { client_id: "nex", session_id: s?.id ?? null, window_id: tab?.id ?? null });
    view = v;
  });
}

export function reloadPlugins() {
  Nex.reloadPlugins();
}

// Installing and setting up.

export const pluginName = (id: string) => catalogPlugin(id)?.name ?? id;

export const installedPlugin = (id: string) => pluginState()?.plugins.find((p) => p.id === id);

/** What is being done to a plugin, by id: its buttons wait. */
export const pluginBusy = signal<Record<string, "installing" | "updating" | "removing">>({});

/** Plugins whose repository has moved past the commit installed. */
export const pluginUpdates = signal<Record<string, boolean>>({});

/** Whether the Keychain has each service's key; absent until looked up. */
export const pluginSecrets = signal<Record<string, boolean>>({});

const reason = (e: unknown) => String((e as Error)?.message ?? e);

/** Runs `work` with the plugin marked busy; says whether it went well. */
async function change(id: string, doing: "installing" | "updating" | "removing", failed: string, work: () => Promise<unknown>) {
  if (pluginBusy()[id]) return false;
  pluginBusy.update((b) => ({ ...b, [id]: doing }));
  try {
    await work();
    return true;
  } catch (e) {
    showToast({ kind: "error", title: failed, body: reason(e) });
    return false;
  } finally {
    pluginBusy.update(({ [id]: _, ...rest }) => rest);
  }
}

export function installPlugin(p: CatalogPlugin) {
  return change(p.id, "installing", `Could not install ${p.name}`, () => Nex.installPlugin(p.id, p.repository, p.entry));
}

export async function updatePlugin(p: InstalledPlugin) {
  const done = await change(p.id, "updating", `Could not update ${pluginName(p.id)}`, () => Nex.installPlugin(p.id, p.repository!, catalogPlugin(p.id)?.entry));
  if (done) pluginUpdates.update((u) => ({ ...u, [p.id]: false }));
}

export function removePlugin(id: string) {
  return change(id, "removing", `Could not uninstall ${pluginName(id)}`, () => Nex.removePlugin(id));
}

export async function setPluginEnabled(id: string, enabled: boolean) {
  try {
    await Nex.setPluginEnabled(id, enabled);
  } catch (e) {
    showToast({ kind: "error", title: `Could not change ${pluginName(id)}`, body: reason(e) });
  }
}

/** Saves a plugin's options and the keys typed (by Keychain service). */
export async function savePluginSetup(id: string, options: Record<string, unknown>, secrets: Record<string, string>) {
  try {
    for (const [service, secret] of Object.entries(secrets)) {
      await Nex.setPluginSecret(service, secret);
      pluginSecrets.update((s) => ({ ...s, [service]: true }));
    }
    await Nex.setPluginOptions(id, options);
    return true;
  } catch (e) {
    showToast({ kind: "error", title: `Could not save ${pluginName(id)}'s settings`, body: reason(e) });
    return false;
  }
}

/** Whether a plugin still lacks something it can't work without. */
export function needsSetup(p: InstalledPlugin) {
  if (p.byInit) return false;
  return (catalogPlugin(p.id)?.fields ?? []).some((f) => (f.kind === "secret" ? pluginSecrets()[f.key] === false : f.required && !p.options[f.key]));
}

/** Looks up which keys are saved and which plugins have an update. Quiet
 * when offline: nothing the person asked for failed. */
export async function checkPlugins() {
  await Promise.all(
    (pluginState()?.plugins ?? []).flatMap((p) => [
      ...(catalogPlugin(p.id)?.fields ?? [])
        .filter((f) => f.kind === "secret")
        .map(async (f) => {
          const saved = await Nex.hasPluginSecret(f.key);
          pluginSecrets.update((s) => ({ ...s, [f.key]: saved }));
        }),
      (async () => {
        if (!p.repository || !p.commit) return;
        const latest = await Nex.latestPluginCommit(p.repository).catch(() => null);
        if (latest) pluginUpdates.update((u) => ({ ...u, [p.id]: latest !== p.commit }));
      })(),
    ]),
  );
}

function titleOf(name: string) {
  return pluginState()?.actions.find((a) => a.name === name)?.title ?? name;
}

/** The context a Rex action runs with: the focused pane. */
function context() {
  const pane = focusedPaneId();
  return {
    session_id: currentSession()?.id ?? null,
    window_id: currentTab()?.id ?? null,
    block_id: pane,
    client_id: null,
    cwd: paneInfo(pane)?.cwd ?? null,
  };
}

export function runPluginAction(name: string) {
  Nex.runPluginAction(name, context());
}

// Answers from the palette.

export function answerPrompt(value: unknown) {
  const p = pluginPrompt();
  if (!p) return;
  pluginPrompt.set(null);
  Nex.pluginReply(p.id, value == null ? { error: "cancelled" } : { value });
  closeOverlay();
}

/** The palette closed or moved on without an answer: the plugin hears
 * "cancelled". */
export function cancelPromptIfLeft() {
  const p = pluginPrompt();
  if (!p) return;
  const o = overlay();
  const page = o?.kind === "palette" ? o.page : undefined;
  if (page?.kind === "plugin" && page.id === p.id) return;
  pluginPrompt.set(null);
  Nex.pluginReply(p.id, { error: "cancelled" });
}

// What Rex's calls become in Nex: a Rex window is a tab, a block a pane.

const reply = (id: number, value: unknown) => Nex.pluginReply(id, { value });
const fail = (id: number, error: string) => Nex.pluginReply(id, { error });

function quote(arg: string) {
  return /^[\w@%+=:,./-]+$/.test(arg) ? arg : `'${arg.replace(/'/g, `'\\''`)}'`;
}

/** A layout's program, typed into the new pane's shell (so it runs with
 * the person's PATH, and the shell remains when it ends). */
function typedInput(layout: any): string | null {
  const o = layout?.options ?? {};
  if (Array.isArray(o.command) && o.command.length) return `${o.command.map((a: unknown) => quote(String(a))).join(" ")}\n`;
  if (typeof o.command === "string" && o.command) return `${o.command}\n`;
  if (typeof o.initial_input === "string" && o.initial_input) return o.initial_input;
  return null;
}

/** An id from a plugin: a number, or a Rex program's text ("7"). */
function num(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

const baseName = (path: string) => path.split(/[\\/]/).pop() ?? path;

function blocks(sessionId: number | null) {
  const out: Record<string, unknown>[] = [];
  for (const s of model().sessions) {
    if (sessionId != null && s.id !== sessionId) continue;
    for (const t of s.tabs) {
      for (const p of layoutPanes(t.layout)) {
        const info = paneInfo(p);
        out.push({
          block_id: p,
          window_id: t.id,
          session_id: s.id,
          label: info?.name ?? null,
          title: info?.title ?? "",
          focused: t.focused === p,
          // Rex's terminal; every Nex pane is one, in its tab.
          creator_name: "com.superlogical.terminal",
          placement: "placed",
          owner: null,
        });
      }
    }
  }
  return out;
}

/** Rex's program status records for a pane, from its OSC 7501 activity. */
function programStatus(id: number) {
  const info = paneInfo(id);
  if (!info) return { records: [] };
  const name = baseName(info.program ?? "");
  const app = /claude/i.test(name) ? "claude-code" : /codex/i.test(name) ? "codex" : null;
  if (!app && info.activity === "Idle") return { records: [] };
  return { records: [{ app, effective_app: app, state: info.activity.toLowerCase(), msg: info.activity_message }] };
}

function foreground(id: number) {
  const info = paneInfo(id);
  return info && { cwd: info.cwd, command: info.program, name: baseName(info.program ?? ""), pid: info.pid };
}

async function answer(id: number, kind: string, params: any) {
  try {
    switch (kind) {
      case "pick": {
        const items: PickItem[] = (params.items ?? []).map((it: any) =>
          typeof it === "string" ? { id: it, value: it, title: it } : { id: String(it.id ?? it.title), value: it.id ?? it.title, title: String(it.title ?? it.id), subtitle: it.subtitle ?? it.description },
        );
        pluginPrompt.set({ id, kind: "pick", title: params.title ?? "Choose", placeholder: params.placeholder, items, multiple: !!params.multiple });
        openPalette({ kind: "plugin", id });
        return;
      }
      case "input":
        pluginPrompt.set({ id, kind: "input", title: params.title ?? params.prompt ?? "Enter a value", placeholder: params.placeholder, value: params.default ?? params.value });
        openPalette({ kind: "plugin", id });
        return;
      case "new_window": {
        const session = num(params.session_id) ?? currentSession()?.id;
        if (session == null) return fail(id, "there is no session");
        const layout = params.layout ?? {};
        const reply_ = (await Nex.request({ NewTab: { session, cwd: layout.options?.cwd ?? null, after: null, command: null } })) as { Tab?: [number, number] };
        if (!reply_?.Tab) return fail(id, "could not open a tab");
        const [tab, pane] = reply_.Tab;
        const label = params.window_label ?? layout.label;
        if (label) await A.renameTab(tab, String(label));
        if (layout.label) await A.renamePane(pane, String(layout.label));
        const input = typedInput(layout);
        if (input) Nex.sendText(pane, input);
        return reply(id, { window_id: tab, block_ids: [pane] });
      }
      case "new_split": {
        const anchor = num(params.anchor_id) ?? focusedPaneId();
        if (anchor == null || !tabOfPane(anchor)) return fail(id, "there is no pane to split");
        const vertical = params.direction === "vertical";
        const before = params.side === "before";
        const direction: SplitDirection = vertical ? (before ? "Up" : "Down") : before ? "Left" : "Right";
        // Rex's ratio is what the anchor keeps; Nex's share is the new pane's.
        const share = typeof params.ratio === "number" ? Math.min(0.9, Math.max(0.1, 1 - params.ratio)) : null;
        const layout = params.layout ?? {};
        const r = (await Nex.request({ Split: { pane: anchor, direction, share, cwd: layout.options?.cwd ?? null } })) as { Pane?: number };
        if (r?.Pane == null) return fail(id, "could not split the pane");
        if (layout.label) await A.renamePane(r.Pane, String(layout.label));
        const input = typedInput(layout);
        if (input) Nex.sendText(r.Pane, input);
        if (params.focus === false) await Nex.request({ FocusPane: { pane: anchor } });
        return reply(id, { block_ids: [r.Pane] });
      }
      case "list_blocks":
        return reply(id, { blocks: blocks(num(params.session_id)) });
      case "list_sessions":
        return reply(id, {
          sessions: model().sessions.map((s) => ({ session_id: s.id, label: s.name, window_ids: s.tabs.map((t) => t.id), active_window_id: s.active_tab })),
        });
      case "describe_block": {
        const block = num(params.block_id ?? params.scope);
        const b = blocks(null).find((x) => x.block_id === block);
        return b ? reply(id, { block: b }) : fail(id, `there is no block ${params.block_id ?? params.scope}`);
      }
      case "session_view": {
        // The session of the block named (`rex api call -s B`), else this one.
        const block = num(params.block_id ?? params.scope);
        const where = block != null ? tabOfPane(block) : undefined;
        const session = num(params.session_id) ?? where?.session.id ?? currentSession()?.id;
        const s = model().sessions.find((x) => x.id === session);
        if (!s) return fail(id, "there is no session");
        return reply(id, { session_id: s.id, label: s.name, window_id: where?.tab.id ?? s.active_tab });
      }
      case "client_list":
        return reply(id, { clients: [{ client_id: "nex", info: { kind: "app", name: "Nex" } }] });
      case "select":
      case "client_perform": {
        // `session.select`, directly or as a client's action: shows a tab.
        const p = kind === "select" ? params : params.args ?? {};
        if (kind === "client_perform" && params.action !== "session.select") return fail(id, `Nex does not support ${params.action} yet`);
        const tab = num(p.window_id) ?? model().sessions.find((s) => s.id === num(p.session_id))?.active_tab;
        if (tab == null) return fail(id, "which window?");
        await A.selectTab(tab);
        return reply(id, {});
      }
      case "block_close":
        await Nex.request({ ClosePane: { pane: num(params.block_id) } });
        return reply(id, {});
      case "focus_block": {
        const pane = num(params.block_id);
        const where = pane != null ? tabOfPane(pane) : undefined;
        if (!where) return fail(id, `there is no block ${params.block_id}`);
        await A.selectTab(where.tab.id);
        await Nex.request({ FocusPane: { pane } });
        return reply(id, {});
      }
      case "send_text": {
        const pane = num(params.block_id);
        if (pane == null || !paneInfo(pane)) return fail(id, `there is no block ${params.block_id}`);
        Nex.sendText(pane, String(params.text ?? ""));
        return reply(id, {});
      }
      case "block_text": {
        const pane = num(params.block_id);
        if (pane == null || !paneInfo(pane)) return fail(id, `there is no block ${params.block_id}`);
        let text: string = Nex.paneText(pane) ?? "";
        if (params.trim) text = text.replace(/\s+$/, "") + "\n";
        return reply(id, text);
      }
      case "block_method": {
        const pane = num(params.block_id);
        const info = paneInfo(pane);
        if (!info || pane == null) return fail(id, "there is no such pane");
        if (params.method === "process") return reply(id, { foreground: foreground(pane) });
        if (params.method === "pwd") return reply(id, { pwd: info.cwd });
        if (params.method === "title") return reply(id, { title: info.title });
        if (params.method === "program_status") return reply(id, programStatus(pane));
        return fail(id, `Nex does not support block.${params.method} yet`);
      }
      default:
        return fail(id, `Nex does not support ${kind} yet`);
    }
  } catch (e) {
    fail(id, String((e as Error)?.message ?? e));
  }
}
