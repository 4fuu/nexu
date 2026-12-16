// Buttons, on nsh/base's Button (focus, keyboard, accessibility): Rex's
// capsule buttons in their variants, icon buttons for the toolbar, pane
// headers and popovers, and link buttons.

import { Text, type JSX } from "nsh";
import { Button as BaseButton } from "nsh/base";
import { Icon, type IconTone } from "./icon";
import type { IconName } from "./icons";
import { colorTransition } from "./tokens";

export type ButtonVariant =
  /** Grey capsule: Choose…, Import, Add… */
  | "secondary"
  /** Accent capsule with a white label: Pair, Save & Apply. */
  | "primary"
  /** Red on dark red: Stop Server…, Close Tab. */
  | "destructive"
  /** Accent text on a tinted capsule: Cancel in sheets, Follow. */
  | "tinted"
  /** Accent text only: + New, Show Details. */
  | "link";

export type ButtonSize = "sm" | "md" | "lg";

const VARIANT: Record<ButtonVariant, { box: string; text: string; icon: IconTone }> = {
  secondary: { box: "bg-button hover:bg-segment-selected active:bg-segment-track", text: "text-foreground", icon: "foreground" },
  primary: { box: "bg-primary hover:opacity-90 active:opacity-80", text: "text-primary-foreground font-semibold", icon: "primary-foreground" },
  destructive: { box: "bg-destructive-bg hover:opacity-90 active:opacity-80", text: "text-destructive", icon: "destructive" },
  tinted: { box: "bg-button-tinted hover:bg-button-tinted-hover active:opacity-85", text: "text-link font-medium", icon: "link" },
  link: { box: "", text: "text-link hover:opacity-80", icon: "link" },
};

const SIZE: Record<ButtonSize, { h: string; px: string; text: string }> = {
  sm: { h: "h-[22px]", px: "px-2.5", text: "text-[12px]" },
  md: { h: "h-6", px: "px-3", text: "text-[13px]" },
  lg: { h: "h-[30px] min-w-[84px]", px: "px-4", text: "text-[13px] font-medium" },
};

export function Button(props: {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  disabled?: boolean;
  testID?: string;
  tooltip?: string;
  grow?: boolean;
}) {
  const v = () => VARIANT[props.variant ?? "secondary"];
  const s = () => SIZE[props.size ?? "md"];
  return (
    <BaseButton
      testID={props.testID}
      accessibilityLabel={props.label}
      disabled={props.disabled}
      onPress={props.onPress}
      tooltip={props.tooltip}
      class={`flex-row items-center justify-center gap-1.5 rounded-full ${s().h} ${props.variant === "link" ? "" : s().px} ${v().box} ${
        props.disabled ? "opacity-45" : ""
      } ${props.grow ? "flex-1" : ""} focus-visible:outline-2 focus-visible:outline-ring`}
      style={colorTransition()}
    >
      {props.icon ? <Icon name={props.icon} size={13} tone={v().icon} /> : null}
      <Text class={`${s().text} ${v().text}`}>{props.label}</Text>
    </BaseButton>
  );
}

export type IconButtonVariant =
  /** Toolbar glyph: 32 pt circle on hover, pressed fill while its popover is open. */
  | "toolbar"
  /** Pane header action: 24 pt, low-contrast until hovered. */
  | "pane"
  /** In popovers and fields: 24 pt circle. */
  | "plain"
  /** A filled 36 × 24 capsule (copy buttons in Settings). */
  | "capsule";

// `box` is the frame, kept when disabled so rows of buttons keep their
// pitch; `live` is the feedback a disabled button drops.
const ICON_VARIANT: Record<IconButtonVariant, { box: string; live: string; size: number; tone: IconTone; pressedTone: IconTone }> = {
  toolbar: { box: "w-8 h-8 rounded-full", live: "hover:bg-tab-hover active:bg-toolbar-pressed", size: 16, tone: "toolbar-icon", pressedTone: "foreground" },
  pane: { box: "w-6 h-6 rounded-[6px]", live: "hover:bg-tab-hover active:bg-toolbar-pressed", size: 14, tone: "pane-icon", pressedTone: "pane-icon-hover" },
  plain: { box: "w-6 h-6 rounded-full", live: "hover:bg-panel-field active:bg-panel-border", size: 14, tone: "fg-muted", pressedTone: "foreground" },
  capsule: { box: "w-9 h-6 rounded-full bg-button", live: "hover:bg-segment-selected", size: 13, tone: "foreground", pressedTone: "foreground" },
};

export function IconButton(props: {
  icon: IconName;
  label: string;
  onPress?: () => void;
  variant?: IconButtonVariant;
  pressed?: boolean;
  disabled?: boolean;
  /** A dim glyph that brightens when active (Find's arrows). */
  dim?: boolean;
  testID?: string;
}) {
  const v = () => ICON_VARIANT[props.variant ?? "plain"];
  return (
    <BaseButton
      testID={props.testID}
      accessibilityLabel={props.label}
      tooltip={props.disabled ? undefined : props.label}
      disabled={props.disabled}
      selected={props.pressed}
      onPress={props.onPress}
      class={`items-center justify-center ${v().box} ${props.disabled ? "" : v().live} ${props.pressed ? "bg-toolbar-pressed" : ""}`}
      style={colorTransition()}
    >
      <Icon
        name={props.icon}
        size={v().size}
        tone={props.disabled ? "pane-icon-disabled" : props.dim ? "fg-placeholder" : props.pressed ? v().pressedTone : v().tone}
      />
    </BaseButton>
  );
}

/** A capsule that holds other content and presses (pills, chips). */
export function Pressable(props: { children?: JSX.Element; onPress?: () => void; class?: string; label: string; testID?: string; selected?: boolean }) {
  return (
    <BaseButton
      testID={props.testID}
      accessibilityLabel={props.label}
      selected={props.selected}
      onPress={props.onPress}
      class={props.class}
      style={colorTransition()}
    >
      {props.children}
    </BaseButton>
  );
}

