// Rex's menus, drawn with the app's own theme instead of the system's
// native popup menus, on nsh/base's ContextMenu, Submenu, MenuItem and
// MenuSeparator (placement, edge fit, cascading submenus, keys, focus and
// accessibility stay nsh/base's). The surface and rows match the settings
// pop-up menus: 10 pt corners, 4 pt inset, 24 pt rows, 13 pt labels, the
// menu tokens and the accent highlight with a white label.

import { Text, View, type JSX } from "nsh";
import {
  ContextMenu as BaseContextMenu,
  MenuItem as BaseMenuItem,
  MenuSeparator as BaseMenuSeparator,
  Submenu as BaseSubmenu,
} from "nsh/base";
import { Icon } from "./icon";
import { shortcutLabel } from "./panel";
import { duration, motion, shadow } from "./tokens";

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
  const ms = duration(motion.popover);
  const animated = ms > 0;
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
        ...(animated
          ? {
              transitionProperty: "opacity, transform",
              transitionDuration: ms,
              transitionTimingFunction: motion.easeOut,
            }
          : {}),
      }}
      popupStartingStyle={animated ? { opacity: 0, transform: "scale(0.97)" } : undefined}
      popupEndingStyle={animated ? { opacity: 0, transform: "scale(0.98)" } : undefined}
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
