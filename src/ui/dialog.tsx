// Modal surfaces: a centred dialog over a scrim (confirmations), in Rex's
// panel chrome. Escape and the scrim cancel; the default action is the
// safe one.

import { cleanup, keymap, Text, View, type JSX } from "nsh";
import { Button, type ButtonVariant } from "./button";
import { Icon } from "./icon";
import type { IconName } from "./icons";
import { PanelFrame } from "./panel";
import { glassOn, translucent } from "./glass";
import { color } from "./tokens";
import type { ColorToken } from "./tokens";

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
  cleanup(keymap.bind({ escape: () => props.cancel.run(), enter: () => props.cancel.run() }, { when: "always" }));
  const cancelButton = () => (
    <Button
      testID={props.cancel.testID}
      label={props.cancel.label}
      variant={props.cancel.variant ?? "primary"}
      size="lg"
      grow={glassOn()}
      onPress={props.cancel.run}
    />
  );
  const actionButtons = () =>
    props.actions.map((a) => (
      <Button testID={a.testID} label={a.label} variant={a.variant ?? "secondary"} size="lg" grow={glassOn()} onPress={a.run} />
    ));
  return (
    <View
      class={`absolute inset-0 items-center justify-center ${glassOn() ? "" : "bg-scrim"}`}
      style={glassOn() ? { backgroundColor: translucent(color("scrim"), 0.35) } : undefined}
      onPress={() => props.cancel.run()}
    >
      {glassOn() ? (
        // Liquid Glass alert (macOS 26, as Rex draws it): one rounded glass
        // card, the symbol above a left-aligned title and message, and the
        // buttons sharing the full width as capsules.
        <PanelFrame width={props.width ?? 300} radius={22} testID={props.testID}>
          <View class="p-3.5 gap-3" onPress={() => {}} role="alert">
            {props.icon ? <Icon name={props.icon} size={28} tone={props.iconTone ?? "status-blocked"} /> : null}
            <View class="gap-1">
              <Text role="header" class="text-[13px] font-bold text-foreground">
                {props.title}
              </Text>
              {props.body ? <Text class="text-[12px] text-fg-secondary">{props.body}</Text> : null}
              {props.children}
            </View>
            <View class="flex-row gap-2 pt-1">
              {actionButtons()}
              {cancelButton()}
            </View>
          </View>
        </PanelFrame>
      ) : (
        <PanelFrame width={props.width ?? 340} testID={props.testID}>
          <View class="p-3 gap-3" onPress={() => {}} role="alert">
            <View class="flex-row gap-3">
              {props.icon ? <Icon name={props.icon} size={22} tone={props.iconTone ?? "status-blocked"} /> : null}
              <View class="flex-1 gap-1">
                <Text role="header" class="text-[13px] font-bold text-foreground">
                  {props.title}
                </Text>
                {props.body ? <Text class="text-[12px] text-fg-secondary">{props.body}</Text> : null}
                {props.children}
              </View>
            </View>
            <View class="flex-row justify-end gap-2">
              {actionButtons()}
              {cancelButton()}
            </View>
          </View>
        </PanelFrame>
      )}
    </View>
  );
}
