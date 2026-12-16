// Modal surfaces: a centred dialog over a scrim (confirmations), in Rex's
// panel chrome. Escape and the scrim cancel; the default action is the
// safe one.
//
// Layout, as Rex's alerts and sheet footers: the icon in a soft round well
// beside the title and message, then a right-aligned row of 30 pt capsules.
// The safe action is the blue default (white label); the others sit
// beside it as quieter capsules (a destructive one red on dark red).

import { cleanup, keymap, Text, View, type JSX } from "nsh";
import { Button, type ButtonVariant } from "./button";
import { Icon } from "./icon";
import type { IconName } from "./icons";
import { PanelFrame } from "./panel";
import { color, type ColorToken } from "./tokens";
import { translucent } from "./glass";

export interface DialogAction {
  label: string;
  variant?: ButtonVariant;
  run: () => void;
  testID?: string;
}

export function Dialog(props: {
  title: string;
  body?: string;
  icon?: IconName;
  iconTone?: ColorToken;
  /** Escape, Enter and the scrim run it. */
  cancel: DialogAction;
  actions: DialogAction[];
  width?: number;
  testID?: string;
  children?: JSX.Element;
}) {
  // Over the focused view too: the terminal under the dialog keeps the
  // keyboard and binds Escape and Return itself.
  cleanup(keymap.bind({ escape: () => props.cancel.run(), enter: () => props.cancel.run() }, { when: "always", overFocused: true }));
  const tone = () => props.iconTone ?? "status-blocked";
  return (
    <View class="absolute inset-0 items-center justify-center bg-scrim" onPress={() => props.cancel.run()}>
      <PanelFrame width={props.width ?? 380} testID={props.testID} elevation="dialog">
        <View class="px-2.5 pt-2.5 pb-1.5 gap-4" onPress={() => {}} role="alert">
          <View class="flex-row gap-3 items-start">
            {props.icon ? (
              <View
                class="w-[34px] h-[34px] rounded-full items-center justify-center"
                style={{ backgroundColor: translucent(color(tone()), 0.16) }}
              >
                <Icon name={props.icon} size={18} tone={tone()} />
              </View>
            ) : null}
            <View class="flex-1 gap-1 pt-0.5">
              <Text role="header" class="text-[14px] font-semibold text-foreground">
                {props.title}
              </Text>
              {props.body ? <Text class="text-[12px] leading-[17px] text-fg-secondary">{props.body}</Text> : null}
              {props.children}
            </View>
          </View>
          <View class="flex-row justify-end gap-2">
            {props.actions.map((a) => (
              <Button testID={a.testID} label={a.label} variant={a.variant ?? "secondary"} size="lg" onPress={a.run} />
            ))}
            <Button testID={props.cancel.testID} label={props.cancel.label} variant={props.cancel.variant ?? "primary"} size="lg" onPress={props.cancel.run} />
          </View>
        </View>
      </PanelFrame>
    </View>
  );
}
