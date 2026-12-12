// Rex's font chooser (Settings ▸ Terminal ▸ Choose…): a capsule button
// that opens a popover with a search field over a list of families, the
// current one checked. A typed name the list doesn't have is offered as a
// row of its own, so any installed family can be used.

import { computed, Scroll, signal, Text, View } from "nsh";
import { Button as BaseButton, Popover } from "nsh/base";
import { EmptyRow, PanelFrame, PanelRow, PanelSearch, PanelSeparator } from "./panel";
import { colorTransition } from "./tokens";

export function FontPicker(props: {
  /** The family in use; empty for the default. */
  value: string;
  onChange: (family: string) => void;
  families: string[];
  /** The name the default row shows ("Default (Cascadia Mono)"); without it there is no default row. */
  defaultLabel?: string;
  label: string;
  buttonLabel?: string;
  testID?: string;
}) {
  const open = signal(false);
  const query = signal("");
  const matches = computed(() => {
    const q = query().trim().toLowerCase();
    return q ? props.families.filter((f) => f.toLowerCase().includes(q)) : props.families;
  });
  const typed = () => {
    const q = query().trim();
    return q && !props.families.some((f) => f.toLowerCase() === q.toLowerCase()) ? q : null;
  };
  const choose = (family: string) => {
    props.onChange(family);
    open.set(false);
    query.set("");
  };
  return (
    <Popover
      open={open()}
      onOpenChange={(e) => open.set(e.open)}
      placement="bottom"
      align="end"
      offset={6}
      trigger={
        <BaseButton
          testID={props.testID}
          accessibilityLabel={props.label}
          class="h-6 px-3 rounded-full bg-button hover:bg-segment-selected active:bg-segment-track items-center justify-center focus-visible:outline-2 focus-visible:outline-ring"
          style={colorTransition()}
        >
          <Text class="text-[13px] text-foreground">{props.buttonLabel ?? "Choose…"}</Text>
        </BaseButton>
      }
    >
      <PanelFrame width={287} enter="none">
        <PanelSearch placeholder="Search fonts" value={query()} onChange={(v) => query.set(v)} onSubmit={() => typed() && choose(typed()!)} />
        <PanelSeparator />
        <Scroll style={{ maxHeight: 300 }}>
          <View>
            {props.defaultLabel && !query().trim() ? (
              <PanelRow label={props.defaultLabel} checkColumn check={!props.value} selected={!props.value} onPress={() => choose("")} />
            ) : null}
            {matches().map((f) => (
              <PanelRow label={f} checkColumn check={props.value === f} selected={props.value === f} onPress={() => choose(f)} />
            ))}
            {typed() ? <PanelRow label={`Use “${typed()}”`} checkColumn onPress={() => choose(typed()!)} /> : null}
            {matches().length === 0 && !typed() ? <EmptyRow text="No Fonts" /> : null}
          </View>
        </Scroll>
      </PanelFrame>
    </Popover>
  );
}
