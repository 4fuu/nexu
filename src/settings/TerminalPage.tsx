// Settings ▸ Terminal: the font (family, size, line height, spacing) with
// a live preview drawn by the real terminal renderer's font, colours,
// cursor, selection, links and the startup shell.

import { Text, View } from "nsh";
import { terminalTheme } from "../state/appearance";
import { setSetting, settings, type CursorBlink, type CursorStyle, type LinkHandling } from "../state/settings";
import { Card, Footnote, PopupSelect, Row, Section, Stepper, Switch, TextField } from "../ui";

function Preview(props: { lines: { text: string; bold?: boolean; italic?: boolean; dim?: boolean }[] }) {
  const t = terminalTheme;
  const family = () => settings().fontFamily || undefined;
  return (
    <View class="rounded-[8px] border border-preview-border px-2.5 py-2 my-2 gap-0.5" style={{ backgroundColor: t().background }}>
      {props.lines.map((l) => (
        <Text
          class={`font-mono ${l.bold ? "font-bold" : ""} ${l.italic ? "italic" : ""}`}
          style={{ fontFamily: family(), fontSize: settings().fontSize, color: l.dim ? t().ansi[8] : t().foreground }}
        >
          {l.text}
        </Text>
      ))}
    </View>
  );
}

export function TerminalPage() {
  const s = settings;
  return (
    <View testID="page-terminal">
      <Section title="Typography">
        <Card>
          <Row
            first
            label="Terminal font"
            description="A family name or a list (“Cascadia Mono, Consolas”). Empty uses the platform's monospaced font."
            control={<TextField label="Terminal font" width={220} mono placeholder="Default" value={s().fontFamily} onChange={(v) => setSetting("fontFamily", v)} />}
          />
          <Row label="Font size" control={<Stepper label="Font size" unit="pt" min={6} max={48} value={s().fontSize} onChange={(v) => setSetting("fontSize", v)} />} />
          <Row label="Line height" control={<Stepper label="Line height" unit="%" min={-20} max={100} value={s().lineHeight} onChange={(v) => setSetting("lineHeight", v)} />} />
          <Row label="Character spacing" control={<Stepper label="Character spacing" unit="pt" min={-2} max={8} step={0.5} value={s().characterSpacing} onChange={(v) => setSetting("characterSpacing", v)} />} />
          <Preview
            lines={[
              { text: "~/rex  main $ cargo build && cargo test" },
              { text: "warning: unused variable `run`", dim: true },
              { text: "Finished dev profile (1.24 sec)", bold: true },
            ]}
          />
        </Card>
      </Section>
      <Section title="Colors">
        <Card>
          <Row
            first
            label="Improve text contrast"
            description="Adjust unreadable text against its background."
            control={<Switch label="Improve text contrast" checked={s().improveContrast} onChange={(v) => setSetting("improveContrast", v)} />}
          />
        </Card>
      </Section>
      <Section title="Cursor">
        <Card>
          <Row
            first
            label="Cursor style"
            control={
              <PopupSelect
                label="Cursor style"
                value={s().cursorStyle}
                options={[
                  { value: "block" as CursorStyle, label: "Block" },
                  { value: "bar" as CursorStyle, label: "Bar" },
                  { value: "underline" as CursorStyle, label: "Underline" },
                ]}
                onChange={(v) => setSetting("cursorStyle", v)}
              />
            }
          />
          <Row
            label="Blink"
            control={
              <PopupSelect
                label="Blink"
                value={s().cursorBlink === "off" ? "off" : "normal"}
                options={[
                  { value: "off" as CursorBlink, label: "Off" },
                  { value: "normal" as CursorBlink, label: "On" },
                ]}
                onChange={(v) => setSetting("cursorBlink", v)}
              />
            }
          />
        </Card>
      </Section>
      <Section title="Selection">
        <Card>
          <Row first label="Copy on selection" control={<Switch label="Copy on selection" checked={s().copyOnSelect} onChange={(v) => setSetting("copyOnSelect", v)} />} />
        </Card>
      </Section>
      <Section title="Links" footnote="Ctrl-press (⌘-press on macOS) a link to open it. Web links open directly.">
        <Card>
          <Row
            first
            label="Links that open apps"
            control={
              <PopupSelect
                label="Links that open apps"
                value={s().linkHandling}
                options={[
                  { value: "askFirst" as LinkHandling, label: "Ask First" },
                  { value: "alwaysOpen" as LinkHandling, label: "Always Open" },
                  { value: "neverOpen" as LinkHandling, label: "Never Open" },
                ]}
                onChange={(v) => setSetting("linkHandling", v)}
              />
            }
          />
        </Card>
      </Section>
      <Section title="Shell">
        <Card>
          <Row first label="Startup shell" description="The server's default (REX_SHELL, else PowerShell on Windows, $SHELL elsewhere)." control={<Text class="text-[12px] text-fg-muted font-mono">server default</Text>} />
        </Card>
        <Footnote text="New tabs and splits start in the source terminal's working directory when the shell reports it (OSC 7)." />
      </Section>
    </View>
  );
}
