// Diagnostics ▸ Rex Server (the server this app is attached to: its facts,
// what it holds, and Stop Server) and Rex Binary (where `rexd` is, or that
// the server runs inside the app; versions and the terminal engine), with
// their inspector panes.

import { signal, View } from "nsh";
import { Rex } from "rex-nsh-native";
import * as A from "../rex/actions";
import { model, status } from "../rex/client";
import { layoutPanes, type ServerInfo } from "../rex/types";
import { confirmClose } from "../state/ui";
import { Button, Card, EmptyState, InspectorSection, KeyValue, Section, StatusCard } from "../ui";
import { dateTime, duration } from "./state";

let rexd: string | null | undefined;

/** Where `rexd` is (null: the app runs its own server); looked up once. */
export function rexdPath(): string | null {
  if (rexd === undefined) rexd = Rex.serverBinary();
  return rexd;
}

/** Server facts asked for now (clients change after the welcome). */
export const freshInfo = signal<ServerInfo | null>(null);

export async function refreshServerInfo() {
  freshInfo.set(await A.serverInfo());
}

export function serverInfo(): ServerInfo | null {
  return freshInfo() ?? status().server;
}

export function stopServer() {
  confirmClose.set({
    title: "Stop the Rex server?",
    body: `Every session ends: ${model().sessions.length} sessions and ${model().panes.length} programs.`,
    confirm: "Stop Server",
    run: () => A.stopServer(),
  });
}

function originWord(): string {
  const o = status().origin;
  return o === "running" ? "Already running" : o === "spawned" ? "Started by this app" : o === "embedded" ? "Inside this app" : "—";
}

function ServerStatus() {
  const st = status;
  return (
    <StatusCard
      testID="diag-server-status"
      icon={st().state === "connected" ? "doneCircle" : st().state === "connecting" ? "spinner" : "errorCircle"}
      tone={st().state === "connected" ? "success" : st().state === "connecting" ? "fg-muted" : "status-error"}
      title={
        st().state === "connected"
          ? "Rex server is running"
          : st().state === "connecting"
            ? "Connecting to the Rex server…"
            : "Not connected to the Rex server"
      }
      detail={st().state === "connected" ? undefined : (st().message ?? undefined)}
      trailing={
        <Button label="Stop Server" variant="destructive" size="sm" disabled={st().state !== "connected"} onPress={stopServer} testID="diag-stop-server" />
      }
    />
  );
}

export function RexServerPage() {
  const info = serverInfo;
  const tabs = () => model().sessions.reduce((n, s) => n + s.tabs.length, 0);
  return (
    <View testID="diag-page-server">
      <Section>
        <ServerStatus />
      </Section>
      <Section title="Server">
        <Card>
          <KeyValue first label="Version" value={info()?.version ?? "—"} copy={!!info()} />
          <KeyValue label="Protocol" value={info() ? String(info()!.protocol) : "—"} />
          <KeyValue label="PID" value={info() ? String(info()!.pid) : "—"} copy={!!info()} />
          <KeyValue label="Endpoint" value={info()?.address ?? status().address ?? "—"} mono truncate={48} copy={!!(info()?.address ?? status().address)} />
          <KeyValue label="Host" value={info()?.host_name ?? "—"} />
          <KeyValue label="OS" value={info()?.os ?? "—"} />
          <KeyValue label="Default Shell" value={info()?.default_shell ?? "—"} mono truncate={48} />
          <KeyValue label="Started" value={info() ? dateTime(info()!.started_at * 1000) : "—"} />
          <KeyValue label="Uptime" value={info() ? duration(Date.now() / 1000 - info()!.started_at) : "—"} />
          <KeyValue label="Clients" value={info() ? String(info()!.clients) : "—"} />
        </Card>
      </Section>
      <Section title="Sessions" subtitle={`${model().sessions.length} sessions · ${tabs()} tabs · ${model().panes.length} panes · model v${model().version}`}>
        <Card>
          {model().sessions.length === 0 ? (
            <EmptyState text="No sessions." mono />
          ) : (
            model().sessions.map((s, i) => (
              <KeyValue
                first={i === 0}
                label={s.name}
                value={`${s.tabs.length} ${s.tabs.length === 1 ? "tab" : "tabs"} · ${s.tabs.reduce((n, t) => n + layoutPanes(t.layout).length, 0)} panes · active ${duration(Date.now() / 1000 - s.last_active_at)} ago`}
                muted
              />
            ))
          )}
        </Card>
      </Section>
    </View>
  );
}

export function RexServerInspector() {
  const info = serverInfo;
  return (
    <>
      <InspectorSection title="Shared Server">
          <KeyValue first label="Executable" value={rexdPath() ?? "Inside Rex NSH"} mono={!!rexdPath()} truncate={22} copy={!!rexdPath()} />
          <KeyValue label="Endpoint" value={info()?.address ?? "—"} mono truncate={22} copy={!!info()} />
          <KeyValue label="PID" value={info() ? String(info()!.pid) : "—"} copy={!!info()} />
          <KeyValue label="Rex Version" value={info()?.version ?? "—"} copy={!!info()} />
          <KeyValue label="Sessions" value={String(model().sessions.length)} />
          <KeyValue label="Started" value={info() ? dateTime(info()!.started_at * 1000) : "—"} />
      </InspectorSection>
      <InspectorSection title="This Client">
          <KeyValue first label="Server" value={originWord()} />
          <KeyValue label="Client ID" value={status().clientId != null ? String(status().clientId) : "—"} copy={status().clientId != null} />
          <KeyValue label="Connections" value={String(status().generation)} />
          <KeyValue label="State" value={status().state} muted />
        </InspectorSection>
    </>
  );
}

export function RexBinaryPage() {
  const found = () => !!rexdPath();
  const info = serverInfo;
  return (
    <View testID="diag-page-binary">
      <Section>
        <StatusCard
          icon={status().state === "connected" ? "doneCircle" : "warning"}
          tone={status().state === "connected" ? "success" : "status-blocked"}
          title={found() ? "Installed rexd ready" : "Built-in server ready"}
          detail={status().state === "connected" ? undefined : "The server isn't connected."}
        />
      </Section>
      <Section title="Installation">
        <Card>
          <KeyValue first label="Kind" value={found() ? "rexd, beside Rex NSH" : "Included with Rex NSH (no rexd found)"} />
          {found() ? <KeyValue label="Path" value={rexdPath()!} mono truncate={56} copy /> : null}
          <KeyValue label="Server Version" value={info()?.version ?? "—"} copy={!!info()} />
          <KeyValue label="Protocol" value={info() ? String(info()!.protocol) : "—"} />
          <KeyValue label="App Version" value={`Rex NSH ${Rex.version()}`} copy copyText={Rex.version()} />
          <KeyValue label="Terminal Engine" value="libghostty-vt 1.0.1" />
        </Card>
      </Section>
    </View>
  );
}

export function RexBinaryInspector() {
  const command = () => (rexdPath() ? `"${rexdPath()}" --detach-child` : null);
  return (
    <InspectorSection title="Launch">
        {command() ? (
          <KeyValue first label="Command" value={command()!} mono truncate={24} copy />
        ) : (
          <EmptyState text="The server runs inside Rex NSH: it ends when the app quits." />
        )}
      </InspectorSection>
  );
}
