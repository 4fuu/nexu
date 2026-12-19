// An icon of the app's family (Lucide, through nsh-icon), tinted with a
// theme token: the colour is the text colour, so `tone` is a `text-*`
// token.

import { View, type Tokens } from "nsh";
import { Icon as NshIcon } from "nsh-icon";
import { icons, type IconName } from "./icons";

export type IconTone = keyof Tokens;

export function Icon(props: {
  name: IconName;
  size?: number;
  tone?: IconTone;
  /** A colour that is data (a theme's own), not a token. */
  color?: string;
  opacity?: number;
  /** What screen readers say; without it the icon is decorative. */
  label?: string;
  strokeWidth?: number;
  /** State classes for a glyph inside a `group` (hover/focus colour). */
  class?: string;
}) {
  return (
    <View style={{ opacity: props.opacity ?? 1 }} accessibilityElementsHidden={!props.label}>
      <NshIcon
        icon={icons[props.name]}
        size={props.size ?? 16}
        strokeWidth={props.strokeWidth ?? strokeFor(props.size ?? 16)}
        label={props.label}
        class={`${iconClass(props.tone, props.color)} ${props.class ?? ""}`}
      />
    </View>
  );
}

const DEFAULT_TONE: IconTone = "foreground";

/** The text colour class that tints an icon. */
function iconClass(tone: IconTone | undefined, color: string | undefined): string {
  if (color) return `text-[${color}]`;
  return `text-${tone ?? DEFAULT_TONE}`;
}

/** Small glyphs need a heavier stroke to hold up next to 13 pt text, as SF
 * Symbols do at small sizes. */
function strokeFor(size: number): number {
  if (size <= 12) return 2.25;
  if (size <= 15) return 2;
  return 1.75;
}
