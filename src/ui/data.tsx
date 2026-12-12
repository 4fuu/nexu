// Inspection views (Diagnostics): key/value rows with a copy button, a
// status card, metrics, legend swatches, pretty JSON blocks, a multiline
// mono field, a checkbox, accent sidebar items and the title bar's pill
// group. Measured from Rex's Diagnostics window: 39 pt rows with muted keys
// and right-aligned values, 10 pt card insets, 32 pt sidebar rows whose
// selection is an accent capsule with a dark label.

import { Clipboard, Text, View, type JSX } from "nsh";
import { Checkbox as BaseCheckbox, Input } from "nsh/base";
import { IconButton } from "./button";
import { Icon, type IconTone } from "./icon";
import type { IconName } from "./icons";
import { colorTransition, color, type ColorToken } from "./tokens";

/** `text` cut in the middle to at most `max` characters ("abc…xyz"), for
 * paths and hashes whose both ends matter. */
export function middleTruncate(text: string, max: number): string {
  if (text.length <= max) return text;
  const keep = max - 1;
  const head = Math.ceil(keep / 2);
  return `${text.slice(0, head)}…${text.slice(text.length - (keep - head))}`;
}

/** A key/value row: the key muted on the left, the value right-aligned
 * (mono for paths, ids and commands), and an optional copy button. */
export function KeyValue(props: {
  label: string;
  value: string;
  mono?: boolean;
  /** Copies `copyText` (default the value). */
  copy?: boolean;
  copyText?: string;
  /** Cut the value in the middle past this many characters. */
  truncate?: number;
  /** The value in the muted tone (a state word, "None"). */
  muted?: boolean;
  first?: boolean;
  trailing?: JSX.Element;
  testID?: string;
}) {
  const shown = () => (props.truncate ? middleTruncate(props.value, props.truncate) : props.value);
  return (
    <View testID={props.testID}>
      {props.first ? null : <View class="h-px bg-separator" />}
      <View class="flex-row items-center gap-3 py-2" style={{ minHeight: 39 }}>
        <Text class="text-[13px] text-fg-tertiary">{props.label}</Text>
        <Text
          class={`flex-1 text-right ${props.mono ? "font-mono text-[12px]" : "text-[13px]"} ${props.muted ? "text-fg-muted" : "text-foreground"}`}
          style={{ userSelect: "text" }}
        >
          {shown()}
        </Text>
        {props.copy ? (
          <IconButton icon="copy" label={`Copy ${props.label}`} onPress={() => Clipboard.writeText(props.copyText ?? props.value)} />
        ) : null}
        {props.trailing}
      </View>
    </View>
  );
}

/** A one-row card stating how something is: a glyph in its tone, the
 * statement (and a detail line), and a trailing control. */
export function StatusCard(props: {
  icon: IconName;
  tone: IconTone;
  title: string;
  detail?: string;
  trailing?: JSX.Element;
  testID?: string;
}) {
  return (
    <View testID={props.testID} class="flex-row items-center gap-2.5 rounded-(--radius-card) bg-card px-2.5" style={{ minHeight: props.detail ? 52 : 46 }}>
      <Icon name={props.icon} size={18} tone={props.tone} />
      <View class="flex-1 gap-0.5 py-2">
        <Text class="text-[13px] font-semibold text-foreground">{props.title}</Text>
        {props.detail ? (
          <Text class="line-clamp-1 text-[11px] text-fg-secondary" style={{ userSelect: "text" }}>
            {props.detail}
          </Text>
        ) : null}
      </View>
      {props.trailing}
    </View>
  );
}

/** A figure in a metrics strip: caption, value and a muted sub-caption. */
export function Metric(props: { caption: string; value: string; detail?: string; testID?: string }) {
  return (
    <View testID={props.testID} class="flex-1 gap-0.5 min-w-0">
      <Text class="line-clamp-1 text-[11px] text-fg-secondary">{props.caption}</Text>
      <Text class="line-clamp-1 text-[15px] font-bold text-foreground">{props.value}</Text>
      {props.detail ? <Text class="line-clamp-1 text-[11px] text-fg-placeholder">{props.detail}</Text> : null}
    </View>
  );
}

/** A legend entry: a 10 pt rounded swatch in a theme colour and its label. */
export function LegendItem(props: { label: string; tone: ColorToken }) {
  return (
    <View class="flex-row items-center gap-1.5">
      <View class="w-2.5 h-2.5 rounded-[2px]" style={{ backgroundColor: color(props.tone) }} />
      <Text class="text-[11px] text-fg-secondary">{props.label}</Text>
    </View>
  );
}

/** A value as pretty-printed JSON, in mono, selectable. */
export function JsonBlock(props: { value: unknown; class?: string }) {
  const text = () => {
    if (props.value === undefined) return "";
    try {
      return JSON.stringify(props.value, null, 2);
    } catch {
      return String(props.value);
    }
  };
  return (
    <Text class={`font-mono text-[12px] text-foreground ${props.class ?? ""}`} style={{ userSelect: "text" }}>
      {text()}
    </Text>
  );
}

/** A multiline mono field (a JSON payload): 72 pt tall by default. */
export function TextArea(props: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  label: string;
  height?: number;
  mono?: boolean;
  testID?: string;
}) {
  return (
    <Input
      testID={props.testID}
      accessibilityLabel={props.label}
      multiline
      value={props.value}
      placeholder={props.placeholder}
      autoCorrect={false}
      autoCapitalize="none"
      onChange={(e) => props.onChange(e.value)}
      class={`px-2 py-1.5 rounded-(--radius-field) border border-field-border bg-field text-[12px] text-foreground placeholder:text-fg-placeholder focus:border-ring ${
        props.mono === false ? "" : "font-mono"
      }`}
      style={{ height: props.height ?? 72, ...colorTransition() }}
    />
  );
}

/** A checkbox with its label: a 16 pt rounded square, accent when checked. */
export function CheckboxField(props: { checked: boolean; onChange: (v: boolean) => void; label: string; testID?: string }) {
  return (
    <BaseCheckbox
      testID={props.testID}
      accessibilityLabel={props.label}
      checked={props.checked}
      onChange={(e) => props.onChange(e.checked)}
      class="flex-row items-center gap-1.5"
      indicatorClass={`w-4 h-4 rounded-[4px] items-center justify-center ${props.checked ? "bg-toggle-on" : "bg-key-chip"}`}
      indicator={props.checked ? <Icon name="check" size={11} tone="selection-row-foreground" /> : undefined}
    >
      <Text class="text-[13px] text-foreground">{props.label}</Text>
    </BaseCheckbox>
  );
}

/** A sidebar item of an inspector window: 32 pt, the selection an accent
 * capsule with a dark label and glyph. */
export function NavItem(props: { icon: IconName; label: string; selected: boolean; onPress: () => void; testID?: string }) {
  return (
    <View
      testID={props.testID}
      role="tab"
      accessibilityLabel={props.label}
      accessibilityState={{ selected: props.selected }}
      onPress={props.onPress}
      class={`h-8 flex-row items-center gap-2 px-2 rounded-(--radius-row) ${props.selected ? "bg-primary" : "hover:bg-tab-hover"}`}
      style={colorTransition()}
    >
      <Icon name={props.icon} size={16} tone={props.selected ? "primary-foreground" : "foreground"} />
      <Text class={`text-[13px] ${props.selected ? "text-primary-foreground font-medium" : "text-foreground"}`}>{props.label}</Text>
    </View>
  );
}

/** The title bar's capsule of controls (34 pt, outlined), its children
 * separated by `PillDivider`. */
export function ToolbarPill(props: { children?: JSX.Element }) {
  return <View class="flex-row items-center h-[34px] rounded-full bg-nav-pill border border-panel-border-outer px-1 gap-0.5">{props.children}</View>;
}

export function PillDivider() {
  return <View class="w-px h-4 bg-nav-pill-border" />;
}

/** A section's header row inside a card: a muted count and trailing
 * actions ("0 recorded" … Clear). */
export function CardHeader(props: { title?: string; detail: string; trailing?: JSX.Element }) {
  return (
    <View class="flex-row items-center gap-2" style={{ minHeight: 39 }}>
      {props.title ? <Text class="text-[13px] text-foreground">{props.title}</Text> : null}
      <Text class="flex-1 text-[13px] text-fg-muted">{props.detail}</Text>
      {props.trailing}
    </View>
  );
}

/** An empty state inside a card. */
export function EmptyState(props: { text: string; mono?: boolean }) {
  return (
    <View class="py-3">
      <Text class={props.mono ? "font-mono text-[13px] text-fg-muted" : "text-[13px] text-fg-secondary"}>{props.text}</Text>
    </View>
  );
}

/** A card in an inspector column (a step lighter than the column). */
export function InspectorCard(props: { children?: JSX.Element }) {
  return <View class="rounded-(--radius-card) bg-muted px-2.5">{props.children}</View>;
}

/** An inspector column's section: a 12 pt heading over its card. */
export function InspectorSection(props: { title: string; children?: JSX.Element }) {
  return (
    <View class="gap-1.5 mb-5">
      <Text role="header" class="px-2.5 text-[12px] font-semibold text-foreground">
        {props.title}
      </Text>
      <InspectorCard>{props.children}</InspectorCard>
    </View>
  );
}
