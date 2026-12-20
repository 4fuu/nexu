// The window's own minimize, maximize and close buttons, for a frameless
// window off macOS (Windows, Linux), drawn where the layout wants them: the
// toolbar's end, or the top-right pane's header with the sidebar open.
// Each view is marked `windowControl`: the system hit-tests it as that
// button (Windows 11's snap layouts open over maximize) and carries out its
// press, so nothing here acts itself. As Windows 11's: 46 pt wide, a quiet
// fill on hover, Close red with a white glyph.

import { signal, View } from "nsh";
import { Icon } from "./icon";
import type { IconName } from "./icons";
import { glassOn } from "./glass";
import { colorTransition } from "./tokens";

function Control(props: { control: "minimize" | "maximize" | "close"; icon: IconName; label: string }) {
  const hovered = signal(false);
  const close = props.control === "close";
  const fill = () => (close ? "hover:bg-caption-close" : glassOn() ? "hover:bg-glass-hover active:bg-glass-pressed" : "hover:bg-tab-hover active:bg-toolbar-pressed");
  return (
    <View
      role="button"
      accessibilityLabel={props.label}
      testID={`window-${props.control}`}
      desktop={{ windowControl: props.control }}
      class={`w-[46px] items-center justify-center ${fill()}`}
      style={colorTransition()}
      onMouseEnter={() => hovered.set(true)}
      onMouseLeave={() => hovered.set(false)}
    >
      <Icon name={props.icon} size={close ? 16 : 14} strokeWidth={1.5} tone={close && hovered() ? "danger-foreground" : "toolbar-icon"} />
    </View>
  );
}

/** The group fills the height of its row and stretches its buttons with it,
 * so the glyphs share the row's center and the buttons' hit areas reach its
 * top and bottom edges whatever height the host gives the row. */
export function WindowControls(props: { maximized: boolean; class?: string }) {
  return (
    <View testID="window-controls" class={`self-stretch flex-row items-stretch ${props.class ?? ""}`}>
      <Control control="minimize" icon="minus" label="Minimize" />
      <Control control="maximize" icon={props.maximized ? "restore" : "maximize"} label={props.maximized ? "Restore" : "Maximize"} />
      <Control control="close" icon="close" label="Close" />
    </View>
  );
}
