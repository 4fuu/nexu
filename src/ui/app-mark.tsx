// Nex's own mark, as Settings ▸ General shows it beside the update status:
// a squircle in the app's gradient with a prompt glyph, and a badge on its
// corner saying where the update stands (Rex's icon with a green check).

import { View } from "nsh";
import { Icon } from "./icon";
import type { IconName } from "./icons";
import { color } from "./tokens";

export type AppMarkBadge = "upToDate" | "available" | "error" | "busy" | null;

const BADGE: Record<Exclude<AppMarkBadge, null>, { fill: string; icon: IconName }> = {
  upToDate: { fill: "bg-chart-2", icon: "check" },
  available: { fill: "bg-chart-1", icon: "arrowDown" },
  error: { fill: "bg-status-error", icon: "warning" },
  busy: { fill: "bg-fg-tertiary", icon: "refresh" },
};

export function AppMark(props: { size?: number; badge?: AppMarkBadge }) {
  const s = () => props.size ?? 38;
  return (
    <View style={{ width: s(), height: s() }}>
      <View
        class="flex-1 items-center justify-center border border-glass-rim"
        style={{
          borderRadius: s() * 0.26,
          backgroundImage: `linear-gradient(145deg, ${color("chart-5")} 0%, ${color("chart-4")} 48%, ${color("chart-3")} 100%)`,
        }}
      >
        <Icon name="terminal" size={Math.round(s() * 0.5)} tone="icon-glyph" strokeWidth={2.5} />
      </View>
      {props.badge ? (
        <View
          class={`absolute -right-[3px] -bottom-[3px] w-[17px] h-[17px] rounded-full items-center justify-center border-2 border-card ${BADGE[props.badge].fill}`}
        >
          <Icon name={BADGE[props.badge].icon} size={9} tone="icon-glyph" strokeWidth={3} />
        </View>
      ) : null}
    </View>
  );
}
