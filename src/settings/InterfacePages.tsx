// Settings ▸ Interface, and its Tabs and Panes pages.

import { View } from "nsh";
import { setSetting, settings, type CloseConfirm, type ColorScheme, type FadeInactive, type PaneStyle, type ToastPosition, type Visibility } from "../state/settings";
import { Card, DisclosureRow, PopupSelect, Row, Section, Segmented, ShellTile, Stepper, Switch, Tile, Value } from "../ui";
import { goTo } from "./SettingsWindow";

const VISIBILITY = [
  { value: "alwaysShow" as Visibility, label: "Always show" },
  { value: "showOnHover" as Visibility, label: "Show on hover" },
  { value: "hidden" as Visibility, label: "Hidden" },
];

/** A mini window in a colour scheme, for the appearance tiles. */
function SchemeArt(props: { scheme: ColorScheme }) {
  const half = (dark: boolean) => (
    <View class={`flex-1 p-1.5 gap-1 ${dark ? "bg-chrome" : "bg-card"}`}>
      <View class="flex-row gap-0.5">
        <View class="w-1 h-1 rounded-full bg-status-error" />
        <View class="w-1 h-1 rounded-full bg-status-blocked" />
        <View class="w-1 h-1 rounded-full bg-chart-2" />
      </View>
      <View class={`flex-1 rounded-[3px] border ${dark ? "border-pane-border bg-pane" : "border-preview-border"}`} />
    </View>
  );
  return (
    <View class="flex-1 flex-row bg-toolbar-pressed p-2">
      {props.scheme === "auto" ? (
        <>
          {half(false)}
          {half(true)}
        </>
      ) : (
        half(props.scheme === "dark")
      )}
    </View>
  );
}

export function InterfacePage() {
  const s = settings;
  return (
    <View testID="page-interface">
      <Section title="Appearance">
        <Card class="py-3 gap-3">
          <View class="flex-row gap-3 justify-center">
            {(["auto", "light", "dark"] as ColorScheme[]).map((c) => (
              <Tile selected={s().colorScheme === c} label={c === "auto" ? "Auto" : c === "light" ? "Light" : "Dark"} onPress={() => setSetting("colorScheme", c)}>
                <SchemeArt scheme={c} />
              </Tile>
            ))}
          </View>
          <Row label="Tint with theme" description="Colors the window around panes with the terminal theme." control={<Switch label="Tint with theme" checked={s().tintWithTheme} onChange={(v) => setSetting("tintWithTheme", v)} />} />
        </Card>
      </Section>
      <Section title="Toolbar">
        <Card>
          <Row first label="Toolbar behavior" control={<PopupSelect label="Toolbar behavior" value={s().toolbarBehavior} options={VISIBILITY.filter((v) => v.value !== "showOnHover")} onChange={(v) => setSetting("toolbarBehavior", v)} />} />
          <DisclosureRow label="Customize tabs" onPress={() => goTo("tabs")} testID="customize-tabs" />
        </Card>
      </Section>
      <Section title="Panes">
        <Card>
          <Row
            first
            label="Pane style"
            control={
              <Segmented
                label="Pane style"
                value={s().paneStyle}
                options={[
                  { value: "comfortable" as PaneStyle, label: "Comfortable", icon: "layers" },
                  { value: "compact" as PaneStyle, label: "Compact", icon: "splitRight" },
                ]}
                onChange={(v) => setSetting("paneStyle", v)}
              />
            }
          />
          <Row label="Pane header behavior" control={<PopupSelect label="Pane header behavior" value={s().paneHeaderBehavior} options={VISIBILITY} onChange={(v) => setSetting("paneHeaderBehavior", v)} />} />
          <DisclosureRow label="Customize panes" onPress={() => goTo("panes")} testID="customize-panes" />
        </Card>
      </Section>
      <Section title="Animation">
        <Card>
          <Row
            first
            label="Animation style"
            control={
              <Segmented
                label="Animation style"
                value={s().animationStyle}
                options={[
                  { value: "snappy" as const, label: "Snappy" },
                  { value: "natural" as const, label: "Natural" },
                  { value: "off" as const, label: "Off" },
                ]}
                onChange={(v) => setSetting("animationStyle", v)}
              />
            }
          />
        </Card>
      </Section>
      <Section title="Closing" footnote="Programs keep running on the server when a window closes; closing a pane, tab or session ends its programs.">
        <Card>
          <Row
            first
            label="Ask before closing"
            control={
              <PopupSelect
                label="Ask before closing"
                value={s().closeConfirm}
                options={[
                  { value: "always" as CloseConfirm, label: "Always" },
                  { value: "ifRunning" as CloseConfirm, label: "If a program is running" },
                  { value: "never" as CloseConfirm, label: "Never" },
                ]}
                onChange={(v) => setSetting("closeConfirm", v)}
              />
            }
          />
        </Card>
      </Section>
    </View>
  );
}

export function TabsPage() {
  const s = settings;
  return (
    <View testID="page-tabs">
      <Section title="Tab behavior">
        <Card>
          <Row first label="Tabs fill available space" control={<Switch label="Tabs fill available space" checked={s().tabsFill} onChange={(v) => setSetting("tabsFill", v)} />} />
          <Row label="Show tab numbers" description="The number Go to Tab takes." control={<Switch label="Show tab numbers" checked={s().showTabNumbers} onChange={(v) => setSetting("showTabNumbers", v)} />} />
        </Card>
      </Section>
      <Section title="Tab icons">
        <Card class="py-2">
          <View class="h-[52px] rounded-[8px] border border-preview-border bg-preview-well flex-row items-center gap-2 px-2 my-1">
            <View class="h-[30px] w-[200px] rounded-full bg-tab border border-tab-border flex-row items-center gap-2 pl-1.5">
              <ShellTile />
              <Value text="Feature work" />
            </View>
            <View class="h-[30px] w-[200px] rounded-full flex-row items-center gap-2 pl-1.5">
              <ShellTile />
              <Value text="Code review" />
            </View>
          </View>
          <Row label="Show activity in tabs" control={<Switch label="Show activity in tabs" checked={s().activityInTabs} onChange={(v) => setSetting("activityInTabs", v)} />} />
        </Card>
      </Section>
    </View>
  );
}

export function PanesPage() {
  const s = settings;
  return (
    <View testID="page-panes">
      <Section title="Padding">
        <Card>
          <Row
            first
            label="Minimum size"
            control={
              <View class="flex-row gap-1.5">
                <Stepper label="Horizontal padding" value={s().paddingX} min={0} max={32} onChange={(v) => setSetting("paddingX", v)} />
                <Stepper label="Vertical padding" value={s().paddingY} min={0} max={32} onChange={(v) => setSetting("paddingY", v)} />
              </View>
            }
          />
        </Card>
      </Section>
      <Section title="Active Pane">
        <Card class="mb-2.5">
          <Row first label="Highlight active pane edges" control={<Switch label="Highlight active pane edges" checked={s().highlightActiveEdges} onChange={(v) => setSetting("highlightActiveEdges", v)} />} />
        </Card>
        <Card>
          <Row
            first
            label="Fade inactive panes"
            control={
              <PopupSelect
                label="Fade inactive panes"
                value={s().fadeInactive}
                options={[
                  { value: "off" as FadeInactive, label: "Off" },
                  { value: "surface" as FadeInactive, label: "Surface" },
                  { value: "content" as FadeInactive, label: "Content" },
                  { value: "surfaceAndContent" as FadeInactive, label: "Surface & Content" },
                ]}
                onChange={(v) => setSetting("fadeInactive", v)}
              />
            }
          />
          <Row label="Fade panes for inactive windows" control={<Switch label="Fade panes for inactive windows" checked={s().fadeForInactiveWindows} onChange={(v) => setSetting("fadeForInactiveWindows", v)} />} />
        </Card>
      </Section>
      <Section title="Splits & Focus">
        <Card>
          <Row first label="Focus follows mouse" control={<Switch label="Focus follows mouse" checked={s().focusFollowsMouse} onChange={(v) => setSetting("focusFollowsMouse", v)} />} />
        </Card>
      </Section>
    </View>
  );
}

export type { ToastPosition };
