// Rex's inset-grouped forms (Settings, Diagnostics): a section header, a
// card (#12161a, 10 pt corners), rows of 39 pt (46 with a description)
// separated by inset hairlines, footnotes under cards, and disclosure rows
// that open a sub-page.

import { Text, View, type JSX } from "nsh";
import { Icon } from "./icon";
import type { IconName } from "./icons";
import { colorTransition } from "./tokens";

export function Section(props: { title?: string; subtitle?: string; trailing?: JSX.Element; children?: JSX.Element; footnote?: string }) {
  return (
    <View class="gap-2 mb-6">
      {props.title ? (
        <View class="flex-row items-end px-2.5 gap-2">
          <View class="flex-1 gap-0.5">
            <Text role="header" class="text-[13px] font-semibold text-foreground">
              {props.title}
            </Text>
            {props.subtitle ? <Text class="text-[11px] text-fg-muted">{props.subtitle}</Text> : null}
          </View>
          {props.trailing}
        </View>
      ) : null}
      {props.children}
      {props.footnote ? <Footnote text={props.footnote} /> : null}
    </View>
  );
}

export function Card(props: { children?: JSX.Element; class?: string }) {
  return <View class={`rounded-(--radius-card) bg-card px-2.5 ${props.class ?? ""}`}>{props.children}</View>;
}

/** A row: label (and description) on the left, its control on the right. */
export function Row(props: {
  label: string;
  description?: string;
  control?: JSX.Element;
  icon?: JSX.Element;
  first?: boolean;
  onPress?: () => void;
  testID?: string;
  disabled?: boolean;
}) {
  return (
    <View testID={props.testID}>
      {props.first ? null : <View class="h-px bg-separator" />}
      <View
        class={`flex-row items-center gap-3 py-2 ${props.onPress ? "active:opacity-80" : ""} ${props.disabled ? "opacity-45" : ""}`}
        style={{ minHeight: props.description ? 46 : 39 }}
        onPress={props.onPress}
      >
        {props.icon}
        <View class="flex-1 gap-0.5">
          <Text class="text-[13px] text-foreground">{props.label}</Text>
          {props.description ? <Text class="text-[11px] text-fg-muted">{props.description}</Text> : null}
        </View>
        {props.control}
      </View>
    </View>
  );
}

/** A row that opens a sub-page. */
export function DisclosureRow(props: { label: string; description?: string; value?: string; first?: boolean; onPress: () => void; testID?: string }) {
  return (
    <Row
      testID={props.testID}
      first={props.first}
      label={props.label}
      description={props.description}
      onPress={props.onPress}
      control={
        <View class="flex-row items-center gap-2">
          {props.value ? <Text class="text-[13px] text-fg-muted">{props.value}</Text> : null}
          <Icon name="chevronRight" size={10} tone="fg-placeholder" />
        </View>
      }
    />
  );
}

export function Footnote(props: { text: string }) {
  return <Text class="px-2.5 text-[11px] text-fg-muted">{props.text}</Text>;
}

/** A value shown, not edited: secondary text. */
export function Value(props: { text: string; mono?: boolean; selectable?: boolean }) {
  return (
    <Text style={{ userSelect: props.selectable ? "text" : "auto" }} class={`line-clamp-1 text-[13px] text-fg-muted ${props.mono ? "font-mono text-[12px]" : ""}`}>
      {props.text}
    </Text>
  );
}

/** Settings' sidebar icon: a 20 pt rounded square with a white glyph. */
export function AppIcon(props: { icon: IconName; tone: "interface" | "themes" | "terminal" | "shortcuts" | "integrations" | "notifications" | "remote" | "developer" | "server" }) {
  const bg: Record<typeof props.tone, string> = {
    interface: "bg-segment-selected",
    themes: "bg-chart-5",
    terminal: "bg-tab-icon",
    shortcuts: "bg-fg-placeholder",
    integrations: "bg-chart-1",
    notifications: "bg-status-error",
    remote: "bg-chart-5",
    developer: "bg-fg-tertiary",
    server: "bg-chart-2",
  };
  return (
    <View class={`w-5 h-5 rounded-[5px] items-center justify-center ${bg[props.tone]}`} style={colorTransition()}>
      <Icon name={props.icon} size={12} tone={props.tone === "terminal" ? "shell-icon" : "selection-row-foreground"} />
    </View>
  );
}
