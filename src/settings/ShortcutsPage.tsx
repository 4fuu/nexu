// Settings ▸ Shortcuts: every command by Rex's groups, each with its
// shortcut chip. Pressing a chip records the next keystroke (Escape
// cancels, Backspace clears); a recorded shortcut takes priority over the
// defaults, and Revert returns to them. The filter finds commands by name
// or by key ("ctrl+shift+t").

import { computed, platform, signal, Text, View, type KeyEvent } from "nsh";
import { bindingsOf, commands, type Command, type CommandGroup } from "../state/commands";
import { fuzzy } from "../state/fuzzy";
import { setSetting, settings } from "../state/settings";
import { Button, Card, Footnote, IconButton, PanelSearch, Row, Section, ShortcutChip, shortcutLabel, Switch } from "../ui";

const GROUP_ORDER: CommandGroup[] = ["Window", "App", "Session", "Tab", "Pane", "Edit", "Find", "View"];

const current = bindingsOf;

const CODE_KEYS: Record<string, string> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
  Enter: "enter",
  Tab: "tab",
  Space: "space",
  Backspace: "backspace",
  Delete: "delete",
  Home: "home",
  End: "end",
  PageUp: "pageup",
  PageDown: "pagedown",
  Insert: "insert",
  Escape: "escape",
  BracketLeft: "[",
  BracketRight: "]",
  Comma: ",",
  Period: ".",
  Slash: "/",
  Backslash: "\\",
  Minus: "-",
  Equal: "=",
  Semicolon: ";",
  Quote: "'",
  Backquote: "`",
};

/** A keystroke in nsh/keymap's spelling, from a key press; `null` for a
 * modifier alone. */
export function keystrokeOf(e: KeyEvent): string | null {
  let key: string | undefined;
  if (e.code.startsWith("Key")) key = e.code.slice(3).toLowerCase();
  else if (e.code.startsWith("Digit")) key = e.code.slice(5);
  else if (/^F\d+$/.test(e.code)) key = e.code.toLowerCase();
  else key = CODE_KEYS[e.code];
  if (!key) return null;
  const m = e.modifiers as any;
  const parts: string[] = [];
  if (m.ctrl) parts.push("ctrl");
  if (m.alt) parts.push("alt");
  if (m.shift) parts.push("shift");
  if (m.cmd || m.meta) parts.push("cmd");
  parts.push(key);
  return parts.join("+");
}

function CommandRow(props: { c: Command; first: boolean; recording: boolean; onRecord: () => void; onStop: () => void }) {
  const keys = () => current(props.c);
  const overridden = () => props.c.id in settings().shortcuts;
  const set = (v: string | null | undefined) => {
    const next = { ...settings().shortcuts };
    if (v === undefined) delete next[props.c.id];
    else next[props.c.id] = v;
    setSetting("shortcuts", next);
  };
  return (
    <Row
      first={props.first}
      label={props.c.title}
      testID={`shortcut-${props.c.id}`}
      control={
        <View class="flex-row items-center gap-1.5">
          {props.recording ? (
            <View
              focusable
              captureKeys="all"
              ref={(r: any) => setTimeout(() => r?.focus?.(), 0)}
              onKeyDown={(e) => {
                if (e.code === "Escape") return props.onStop();
                if (e.code === "Backspace" && !(e.modifiers as any).ctrl) {
                  set(null);
                  return props.onStop();
                }
                const k = keystrokeOf(e);
                if (k) {
                  set(k);
                  props.onStop();
                }
              }}
            >
              <ShortcutChip label={null} recording />
            </View>
          ) : (
            <View class="gap-1">
              {(keys().length ? keys() : [null]).map((k) => (
                <ShortcutChip testID={`chip-${props.c.id}`} label={k ? shortcutLabel(k) : null} onPress={props.onRecord} />
              ))}
            </View>
          )}
          {overridden() ? <IconButton icon="resetKey" label="Revert to Default" onPress={() => set(undefined)} /> : null}
        </View>
      }
    />
  );
}

export function ShortcutsPage() {
  const filter = signal("");
  const recording = signal<string | null>(null);
  const groups = computed(() => {
    const q = filter().trim().toLowerCase();
    const match = (c: Command) => {
      if (!q) return true;
      if (fuzzy(q, c.title)) return true;
      // A key: "ctrl+t" finds what it is bound to.
      return current(c).some((k) => k.toLowerCase() === q || (shortcutLabel(k) ?? "").toLowerCase() === q);
    };
    return GROUP_ORDER.map((g) => ({ group: g, list: commands.filter((c) => c.group === g && match(c)) })).filter((g) => g.list.length);
  });
  const overrides = () => Object.keys(settings().shortcuts).length;
  return (
    <View testID="page-shortcuts">
      <View class="mb-3">
        <PanelSearch placeholder="Filter Shortcuts..." value={filter()} onChange={(v) => filter.set(v)} capsule alt />
      </View>
      {platform.os !== "macos" ? (
        <Card class="mb-4">
          <Row
            first
            label="Omarchy window keys"
            description="Super+Enter splits, Super+arrows move focus, Super+Shift+arrows move panes, Super+F zooms, Super+1–9 go to a tab."
            control={<Switch label="Omarchy window keys" checked={settings().omarchyShortcuts} onChange={(v) => setSetting("omarchyShortcuts", v)} />}
          />
        </Card>
      ) : null}
      <View class="mb-4">
        <Footnote text="A shortcut recorded here takes priority over the defaults. Search for a key, such as ctrl+shift+t, to see everything bound to it. The first result is the one the key performs." />
      </View>
      {groups().map((g) => (
        <Section title={g.group}>
          <Card>
            {g.list.map((c, i) => (
              <CommandRow c={c} first={i === 0} recording={recording() === c.id} onRecord={() => recording.set(c.id)} onStop={() => recording.set(null)} />
            ))}
          </Card>
        </Section>
      ))}
      <View class="flex-row justify-end">
        <Button label="Reset All..." variant="destructive" disabled={overrides() === 0} onPress={() => setSetting("shortcuts", {})} />
      </View>
      {groups().length === 0 ? <Text class="text-[13px] text-fg-muted">No shortcuts match.</Text> : null}
    </View>
  );
}
