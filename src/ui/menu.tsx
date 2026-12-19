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
import { duration, motion, shadow } from "./tokens";

const POPUP = "rounded-[10px] border border-menu-border bg-menu p-1";
const ROW =
  "group flex-row items-center gap-2 h-6 px-2 rounded-[5px] text-[13px] text-foreground hover:bg-menu-highlight focus:bg-menu-highlight hover:text-selection-row-foreground focus:text-selection-row-foreground disabled:opacity-45";

/** A menu's width for 13 pt titles, with room for a check or submenu
 * column: at least 180 pt, at most 420. */
export function menuWidth(titles: string[], extra = 0): number {
  const longest = Math.max(0, ...titles.map((t) => t.length));
  return Math.min(420, Math.max(180, Math.ceil(longest * 7.4) + 28 + extra));
}

/** A menu that opens on secondary click (or a controlled `open`), or at
 * the pointer on a right click, drawn in the app's menu look. */
export function ContextMenu(props: {
  trigger: JSX.Element;
  children?: JSX.Element;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
  width?: number;
  offset?: number;
  margin?: number;
  testID?: string;
}) {
  const ms = duration(motion.popover);
  const animated = ms > 0;
  return (
    <BaseContextMenu
      testID={props.testID}
      disabled={props.disabled}
      open={props.open}
      onOpenChange={(e) => props.onOpenChange?.(e.open)}
      offset={props.offset ?? 4}
      margin={props.margin ?? 8}
      popupClass={POPUP}
      popupStyle={{
        boxShadow: shadow.panel,
        minWidth: props.width,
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
  onSelect?: () => void;
  disabled?: boolean;
  checked?: boolean;
  role?: "menuitemradio";
  testID?: string;
}) {
  const checkable = props.checked !== undefined;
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
            class="text-foreground group-hover:text-selection-row-foreground group-focus:text-selection-row-foreground"
          />
        ) : undefined
      }
      class={ROW}
    >
      <Text class="flex-1 line-clamp-1">{props.label}</Text>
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
            class="text-panel-placeholder group-hover:text-selection-row-foreground group-focus:text-selection-row-foreground"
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
