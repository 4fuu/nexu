// Hints for the `tooltip` prop. NSH 0.11 takes an element for `tooltip`, with
// `Tooltip` of `nsh/base` as the bubble, so this wraps text in the app's
// menu look.

import { Text, type JSX } from "nsh";
import { Tooltip } from "nsh/base";
import { shadow } from "./tokens";

export function Tip(props: { text: string }): JSX.Element {
  return (
    <Tooltip class="rounded-[7px] border border-menu-border bg-menu px-2 py-1" style={{ boxShadow: shadow.panel }}>
      <Text class="text-[12px] text-foreground">{props.text}</Text>
    </Tooltip>
  );
}
