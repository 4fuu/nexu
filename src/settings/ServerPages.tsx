// Settings ▸ Server (the Rex server this app is attached to) and
// Developer (versions and diagnostics to copy).

import { Clipboard, resource, Text, View } from "nsh";
import { Rex } from "rex-nsh-native";
import * as A from "../rex/actions";
import { model, status } from "../rex/client";
import { versionInfo } from "../state/commands";
import { setSetting, settings } from "../state/settings";
import { showToast } from "../state/toasts";
import { confirmClose } from "../state/ui";
import { Button, Card, Footnote, Icon, IconButton, Row, Section, Switch, Value } from "../ui";

function since(secs: number): string {
  const s = Math.max(0, Math.floor(Date.now() / 1000) - secs);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
  return `${Math.floor(s / 86400)}d`;
}

export function ServerPage() {
  const st = status;
  const info = () => st().server;
  const origin = () =>
    st().origin === "running" ? "A running rexd" : st().origin === "spawned" ? "rexd, started by this app" : st().origin === "embedded" ? "Inside this app (no rexd found)" : "—";
  const stop = () =>
    confirmClose.set({
      title: "Stop the Rex server?",
      body: `Every session ends: ${model().sessions.length} sessions and ${model().panes.length} programs.`,
      confirm: "Stop Server",
      run: () => A.stopServer(),
    });
  return (
    <View testID="page-server">
      <Section>
        <Card>
          <Row
            first
            icon={
              <View class="w-7 h-7 rounded-full bg-chart-2 items-center justify-center">
                <Icon name="server" size={14} tone="selection-row-foreground" />
              </View>
            }
            label="Rex Server"
            description={st().state === "connected" && info() ? `Running for ${since(info()!.started_at)}` : (st().message ?? "Not connected")}
            control={<Button label="Stop Server..." variant="destructive" disabled={st().state !== "connected"} onPress={stop} testID="stop-server" />}
          />
        </Card>
      </Section>
      <Section title="Connection">
        <Card>
          <Row
            first
            label="Address"
            description={info()?.address ?? "—"}
            control={<IconButton variant="capsule" icon="copy" label="Copy Address" onPress={() => info() && Clipboard.writeText(info()!.address)} />}
          />
          <Row label="Server" control={<Value text={origin()} />} />
          <Row label="Version" control={<Value text={info() ? `${info()!.version} · protocol ${info()!.protocol}` : "—"} />} />
          <Row label="Machine" control={<Value text={info() ? `${info()!.host_name} · ${info()!.os}` : "—"} />} />
          <Row label="Default shell" control={<Value text={info()?.default_shell ?? "—"} mono />} />
          <Row label="Sessions" control={<Value text={`${model().sessions.length} sessions · ${model().panes.length} terminals`} />} />
        </Card>
        <Footnote text="Closing the window detaches: programs keep running in rexd. Attaching never starts, stops or changes sessions on its own." />
      </Section>
      <Section title="Client">
        <Card>
          <Row
            first
            label="Remote control"
            description="Let other clients of this server perform actions in this app."
            control={<Switch label="Remote control" checked={settings().remoteControl} onChange={(v) => setSetting("remoteControl", v)} />}
          />
        </Card>
      </Section>
    </View>
  );
}

export function DeveloperPage() {
  const binary = resource(async () => Rex.serverBinary());
  const copy = async (text: string, what: string) => {
    await Clipboard.writeText(text);
    showToast({ kind: "success", title: `${what} copied` }, 2500);
  };
  return (
    <View testID="page-developer">
      <Section title="Rex">
        <Card>
          <Row first label="App" control={<Value text={`Rex NSH ${Rex.version()}`} />} />
          <Row label="Terminal engine" control={<Value text="libghostty-vt 1.0.1" />} />
          <Row label="rexd" description={binary() ?? "Not installed: the app runs its own server"} control={<Value text={binary() ? "Found" : "—"} />} />
        </Card>
      </Section>
      <Section title="Diagnostics">
        <Card>
          <Row first label="Version info" control={<Button label="Copy" onPress={() => copy(versionInfo(), "Version info")} />} />
          <Row label="Developer mode" control={<Switch label="Developer mode" checked={settings().developerMode} onChange={(v) => setSetting("developerMode", v)} />} />
        </Card>
      </Section>
      <Text class="text-[11px] text-fg-muted">{status().address ?? ""}</Text>
    </View>
  );
}
