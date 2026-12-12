// A section header with an inline suffix in the secondary colour ("Dark
// Mode — Active") and a trailing control ("⊕ New"): put it first in a
// `Section` given no `title`, as `Section`'s own header is laid out.

import { Text, View, type JSX } from "nsh";

export function SectionHeader(props: { title: string; suffix?: string; trailing?: JSX.Element }) {
  return (
    <View class="flex-row items-end px-2.5 gap-2">
      <Text role="header" class="flex-1 text-[13px] font-semibold text-foreground">
        {props.title}
        {props.suffix ? <Text class="font-semibold text-fg-muted">{` ${props.suffix}`}</Text> : null}
      </Text>
      {props.trailing}
    </View>
  );
}
