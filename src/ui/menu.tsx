// Rex's menus, drawn with the app's own theme instead of the system's
// native popup menus, on nsh/base's ContextMenu, Submenu, MenuItem and
// MenuSeparator (placement, edge fit, cascading submenus, keys, focus and
// accessibility stay nsh/base's). The surface and rows match the settings
// pop-up menus: 10 pt corners, 4 pt inset, 24 pt rows, 13 pt labels, the
// menu tokens and the accent highlight with a white label.

import { batch, computed, platform, signal, Text, View, windowSize, type JSX } from "nsh";
import {
  ContextMenu as BaseContextMenu,
  MenuItem as BaseMenuItem,
  MenuSeparator as BaseMenuSeparator,
  Submenu as BaseSubmenu,
} from "nsh/base";
import { Icon } from "./icon";
import { shortcutLabel } from "./panel";
import { duration, motion, shadow } from "./tokens";

/** The app's drawn menus replace the system's native popup menus on Windows. */
export function drawnMenus(): boolean {
  return platform.os === "windows";
}

const POPUP = "rounded-[10px] border border-menu-border bg-menu p-1";
const ROW =
  "group flex-row items-center gap-2 h-6 px-2 rounded-[5px] text-[13px] text-foreground hover:bg-menu-highlight focus:bg-menu-highlight hover:text-selection-row-foreground focus:text-selection-row-foreground disabled:opacity-45";

function isWide(code: number): boolean {
  return (
    (code >= 0x1100 && code <= 0x115f) ||
    (code >= 0x2e80 && code <= 0xa4cf) ||
    (code >= 0xac00 && code <= 0xd7a3) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe10 && code <= 0xfe6f) ||
    (code >= 0xff00 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6) ||
    (code >= 0x1f300 && code <= 0x1faff) ||
    (code >= 0x20000 && code <= 0x3fffd)
  );
}

/** A title's width at 13 pt: narrow glyphs take about 7.4 pt, while CJK
 * and other full-width glyphs take 13 pt. */
function textWidth(text: string): number {
  let width = 0;
  for (const ch of text) width += isWide(ch.codePointAt(0)!) ? 13 : 7.4;
  return width;
}

/** A menu's width for 13 pt titles, with room for a check or submenu
 * column and any trailing shortcut column: at least 180 pt, at most 420. */
export function menuWidth(titles: string[], extra = 0, shortcuts: (string | null | undefined)[] = []): number {
  const title = Math.max(0, ...titles.map(textWidth));
  const shortcut = Math.max(0, ...shortcuts.map((s) => (s ? textWidth(shortcutLabel(s) ?? s) + 16 : 0)));
  return Math.min(420, Math.max(180, Math.ceil(title + shortcut) + 28 + extra));
}

/** A menu's width for these rows, kept inside the current window with an
 * 8 pt margin on either side. */
export function popupMenuWidth(titles: string[], extra = 0, shortcuts: (string | null | undefined)[] = []): number {
  return Math.min(menuWidth(titles, extra, shortcuts), Math.max(140, windowSize().width - 16));
}

/** An open menu hosted by one window: positioned by its anchor point in
 * window coordinates, with its own content and close callback. */
export interface WindowMenuRequest {
  x: number;
  y: number;
  width: number;
  maxWidth?: number;
  content?: JSX.Element;
  onClose?: (reason?: string) => void;
}

interface OpenWindowMenu extends WindowMenuRequest {
  id: number;
}

const windowMenus = signal<Record<string, OpenWindowMenu | null>>({});
// The last menu each window opened, kept for the exit animation: NSH keeps
// the closing popup mounted and anchored to its trigger until it is gone.
const lastWindowMenus = signal<Record<string, OpenWindowMenu | null>>({});
let nextWindowMenu = 0;
let nextMenuRequest = 0;
const windowMenuRequests = new Map<string, number>();

/** Starts a window menu open request. A delayed measurement from an older
 * request is dropped once another request opens in the same window. */
export function beginWindowMenuRequest(windowId: string): number {
  const request = ++nextMenuRequest;
  windowMenuRequests.set(windowId, request);
  return request;
}

export function windowMenuRequestCurrent(windowId: string, request: number): boolean {
  return windowMenuRequests.get(windowId) === request;
}

export interface MenuMeasurement {
  pagePosition: { x: number; y: number };
  bounds: { size: { width: number; height: number } };
}

/** Measures an anchor for a menu open request, dropping the result if the
 * caller is cancelled or a newer request opens in that window first. */
export function openMeasuredWindowMenu(
  windowId: string,
  measure: () => Promise<MenuMeasurement | null | undefined> | undefined,
  open: (m: MenuMeasurement) => void,
): () => void {
  const request = beginWindowMenuRequest(windowId);
  let live = true;
  void Promise.resolve(measure()).then(
    (m) => {
      if (!live || !m || !windowMenuRequestCurrent(windowId, request)) return;
      open(m);
    },
    () => {},
  );
  return () => {
    live = false;
  };
}

/** Opens (or replaces) the drawn menu in `windowId`. Returns its id. */
export function openWindowMenu(windowId: string, request: WindowMenuRequest): number {
  beginWindowMenuRequest(windowId);
  const previous = windowMenus()[windowId];
  const id = ++nextWindowMenu;
  const menu = { ...request, id };
  batch(() => {
    if (previous) {
      windowMenus.update((m) => ({ ...m, [windowId]: null }));
      previous.onClose?.("replace");
    }
    windowMenus.update((m) => ({ ...m, [windowId]: menu }));
    lastWindowMenus.update((m) => ({ ...m, [windowId]: menu }));
  });
  return id;
}

export function closeWindowMenu(windowId: string, reason?: string) {
  const menu = windowMenus()[windowId];
  if (!menu) return;
  windowMenus.update((m) => ({ ...m, [windowId]: null }));
  menu.onClose?.(reason);
}

/** Closes the window's menu only if `id` is the menu still open. */
export function closeWindowMenuFor(windowId: string, id: number, reason?: string) {
  if (windowMenus()[windowId]?.id !== id) return;
  closeWindowMenu(windowId, reason);
}

/** Whether this window has a drawn menu open (its content is locked to
 * pointer input while true). */
export function menuLocked(windowId: string): boolean {
  return !!windowMenus()[windowId];
}

/** The menu layer a window renders once at its root, outside its locked
 * content: its invisible anchor sits at the menu point in window points. */
export function MenuHost(props: { window: string }) {
  const current = () => windowMenus()[props.window] ?? null;
  // The closing popup stays anchored to this trigger: keep the last menu's
  // point, width and content until another opens in this window. Each menu
  // gets its own ContextMenu so NSH focuses the new first row on opening.
  const shown = computed(() => current() ?? lastWindowMenus()[props.window] ?? null);
  return (
    <Each of={shown() ? [shown()!] : []} key={(menu) => menu.id}>
      {(menu) => (
        <ContextMenu
          open={!!current()}
          onOpenChange={(next, reason) => {
            if (!next) closeWindowMenu(props.window, reason);
          }}
          width={menu().width}
          maxWidth={menu().maxWidth}
          trigger={
            <View
              class="absolute"
              style={{
                left: menu().x,
                top: Math.max(0, menu().y - 1),
                width: 1,
                height: 1,
                opacity: 0,
                pointerEvents: "none",
              }}
            />
          }
        >
          <>{menu().content ?? null}</>
        </ContextMenu>
      )}
    </Each>
  );
}

/** The full-window press catcher under an open menu: a press outside the
 * menu reaches this instead of the app content, closing the menu first. */
export function MenuScrim(props: { window: string }) {
  return (
    <>
      {menuLocked(props.window) ? (
        <View
          testID={`${props.window}-menu-scrim`}
          class="absolute inset-0"
          onPress={() => closeWindowMenu(props.window, "pressOutside")}
        />
      ) : null}
    </>
  );
}

/** A press catcher for a menu outside the window menu host (the Shell menu
 * keeps its per-trigger ContextMenus); the area hole leaves that control
 * pointer-active so a secondary click on + or ⌄ still repositions it. */
export interface WindowShield {
  area: { x: number; y: number; width: number; height: number } | null;
  onPress: () => void;
  testID?: string;
}

interface OpenWindowShield extends WindowShield {
  id: number;
}

const windowShields = signal<Record<string, OpenWindowShield | null>>({});
let nextWindowShield = 0;

export function openWindowShield(windowId: string, shield: WindowShield): number {
  const id = ++nextWindowShield;
  windowShields.update((m) => ({ ...m, [windowId]: { ...shield, id } }));
  return id;
}

export function closeWindowShieldFor(windowId: string, id: number) {
  if (windowShields()[windowId]?.id !== id) return;
  windowShields.update((m) => ({ ...m, [windowId]: null }));
}

function WindowShieldView(props: { shield: OpenWindowShield }) {
  const w = windowSize().width;
  const h = windowSize().height;
  const b = props.shield.area;
  const testID = props.shield.testID;
  const press = () => props.shield.onPress();
  if (!b) {
    return (
      <View class="absolute inset-0" style={{ pointerEvents: "box-none" }}>
        <View
          testID={testID}
          class="absolute"
          style={{ left: 0, top: 0, width: w, height: h }}
          onPress={press}
          onContextMenu={press}
        />
      </View>
    );
  }
  const x = Math.max(0, Math.min(w, b.x));
  const y = Math.max(0, Math.min(h, b.y));
  const right = Math.max(x, Math.min(w, b.x + b.width));
  const bottom = Math.max(y, Math.min(h, b.y + b.height));
  return (
    <View class="absolute inset-0" style={{ pointerEvents: "box-none" }}>
      {y > 0 ? (
        <View
          testID={testID ? `${testID}-top` : undefined}
          class="absolute"
          style={{ left: 0, top: 0, width: w, height: y }}
          onPress={press}
          onContextMenu={press}
        />
      ) : null}
      {bottom < h ? (
        <View
          testID={testID ? `${testID}-bottom` : undefined}
          class="absolute"
          style={{ left: 0, top: bottom, width: w, height: h - bottom }}
          onPress={press}
          onContextMenu={press}
        />
      ) : null}
      {x > 0 ? (
        <View
          testID={testID ? `${testID}-left` : undefined}
          class="absolute"
          style={{ left: 0, top: y, width: x, height: bottom - y }}
          onPress={press}
          onContextMenu={press}
        />
      ) : null}
      {right < w ? (
        <View
          testID={testID ? `${testID}-right` : undefined}
          class="absolute"
          style={{ left: right, top: y, width: w - right, height: bottom - y }}
          onPress={press}
          onContextMenu={press}
        />
      ) : null}
    </View>
  );
}

export function WindowPressShield(props: { window: string }) {
  const shield = () => windowShields()[props.window] ?? null;
  return <>{shield() ? <WindowShieldView shield={shield()!} /> : null}</>;
}

/** A menu that opens on secondary click (or a controlled `open`), or at
 * the pointer on a right click, drawn in the app's menu look. */
export function ContextMenu(props: {
  trigger: JSX.Element;
  children?: JSX.Element;
  open?: boolean;
  onOpenChange?: (open: boolean, reason?: string) => void;
  disabled?: boolean;
  width?: number;
  maxWidth?: number;
  offset?: number;
  margin?: number;
  closeOnPressOutside?: boolean;
  testID?: string;
  onCancel?: () => void;
}) {
  const ms = () => duration(motion.popover);
  const animated = () => ms() > 0;
  return (
    <BaseContextMenu
      testID={props.testID}
      disabled={props.disabled}
      open={props.open}
      onOpenChange={(e) => props.onOpenChange?.(e.open, e.reason)}
      onCancel={() => props.onCancel?.()}
      closeOnPressOutside={props.closeOnPressOutside}
      offset={props.offset ?? 4}
      margin={props.margin ?? 8}
      popupClass={POPUP}
      popupStyle={{
        boxShadow: shadow.panel,
        minWidth: props.width,
        ...(props.maxWidth ? { maxWidth: props.maxWidth } : {}),
        ...(animated()
          ? {
              transitionProperty: "opacity, transform",
              transitionDuration: ms(),
              transitionTimingFunction: motion.easeOut,
            }
          : {}),
      }}
      popupStartingStyle={animated() ? { opacity: 0, transform: "scale(0.97)" } : undefined}
      popupEndingStyle={animated() ? { opacity: 0, transform: "scale(0.98)" } : undefined}
      trigger={props.trigger}
    >
      {props.children}
    </BaseContextMenu>
  );
}

/** A row of a menu: a 24 pt label with the accent highlight under the
 * pointer and the keyboard focus. Checkable rows keep a 16 pt leading
 * column so labels line up whether checked or not. */
export function MenuItem(props: {
  label: string;
  shortcut?: string | null;
  onSelect?: () => void;
  disabled?: boolean;
  checked?: boolean;
  role?: "menuitemradio";
  testID?: string;
}) {
  const checkable = props.checked !== undefined;
  const shortcut = shortcutLabel(props.shortcut);
  return (
    <BaseMenuItem
      testID={props.testID}
      onSelect={props.onSelect}
      disabled={props.disabled}
      checked={props.checked}
      role={props.role}
      indicatorClass={checkable ? "w-4 items-center justify-center opacity-0 checked:opacity-100" : undefined}
      indicator={
        checkable ? (
          <Icon
            name="check"
            size={14}
            strokeWidth={2.25}
            tone="foreground"
            class="group-hover:text-selection-row-foreground group-focus:text-selection-row-foreground"
          />
        ) : undefined
      }
      class={ROW}
    >
      <Text class="flex-1 line-clamp-1">{props.label}</Text>
      {shortcut ? (
        <Text class="shrink-0 text-[12px] text-shortcut group-hover:text-selection-row-foreground group-focus:text-selection-row-foreground">
          {shortcut}
        </Text>
      ) : null}
    </BaseMenuItem>
  );
}

/** A separator between groups of menu items. */
export function MenuSeparator() {
  return <BaseMenuSeparator class="h-px my-1 mx-1.5 bg-separator" />;
}

/** A row that opens a cascading submenu. */
export function Submenu(props: { label: string; children?: JSX.Element; disabled?: boolean }) {
  return (
    <BaseSubmenu
      offset={4}
      disabled={props.disabled}
      trigger={
        <View
          class="group flex-row items-center gap-2 h-6 px-2 rounded-[5px] text-[13px] text-foreground hover:bg-menu-highlight focus:bg-menu-highlight hover:text-selection-row-foreground focus:text-selection-row-foreground aria-expanded:bg-menu-highlight aria-expanded:text-selection-row-foreground disabled:opacity-45"
        >
          <Text class="flex-1 line-clamp-1">{props.label}</Text>
          <Icon
            name="chevronRight"
            size={12}
            tone="panel-placeholder"
            class="group-hover:text-selection-row-foreground group-focus:text-selection-row-foreground group-aria-expanded:text-selection-row-foreground"
          />
        </View>
      }
      back={
        <View class="flex-row items-center gap-2 h-6 px-2 rounded-[5px]">
          <Icon name="chevronLeft" size={12} tone="fg-secondary" />
          <Text class="text-[13px] text-foreground">{props.label}</Text>
        </View>
      }
    >
      {props.children}
    </BaseSubmenu>
  );
}
