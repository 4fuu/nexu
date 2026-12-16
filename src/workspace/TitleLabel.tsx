// A title as Rex sets it: the name, then where it is in a muted tone
// ("zsh ~/work/nex"), on one line that clips the path first.

import { Text, View } from "nsh";
import type { TitleParts } from "./titles";

export function TitleLabel(props: { parts: TitleParts; size?: number; strong?: boolean; class?: string; mainClass?: string }) {
  const size = () => props.size ?? 13;
  return (
    <View class={`flex-row items-baseline gap-1.5 overflow-hidden ${props.class ?? ""}`}>
      <Text class={`line-clamp-1 ${props.mainClass ?? "text-foreground"} ${props.strong ? "font-medium" : ""}`} style={{ fontSize: size(), flexShrink: 0, maxWidth: "70%" }}>
        {props.parts.main}
      </Text>
      {props.parts.detail ? (
        <Text class="line-clamp-1 flex-1 text-fg-muted" style={{ fontSize: size() }}>
          {props.parts.detail}
        </Text>
      ) : null}
    </View>
  );
}
