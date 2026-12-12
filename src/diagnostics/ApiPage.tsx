// Diagnostics ▸ Rex API: the connection, an Invoke card that sends any of
// the protocol's requests (a method and an optional JSON payload, the
// reply shown), the calls made from here, and the terminal events this
// client heard since launch.

import { Clipboard, signal, Text, View } from "nsh";
import { status } from "../rex/client";
import { Button, Card, CardHeader, EmptyState, IconButton, InspectorSection, JsonBlock, KeyValue, Section, StatusCard, TextArea, TextField } from "../ui";
import { apiCalls, apiEvents, clearApiCalls, clearApiEvents, clock, invoke, ms, type ApiCall } from "./state";

const method = signal("ServerInfo");
const payload = signal("");
const sending = signal(false);

async function send() {
  if (sending()) return;
  sending.set(true);
  try {
    await invoke(method(), payload());
  } finally {
    sending.set(false);
  }
}

function CallEntry(props: { call: ApiCall }) {
  const c = () => props.call;
  const outcome = () => (c().error != null ? "Error" : c().ms == null ? "Waiting…" : ms(c().ms));
  return (
    <View>
      <View class="h-px bg-separator" />
      <View class="gap-1.5 py-2.5">
      <View class="flex-row items-center gap-2">
        <Text class="text-[11px] text-fg-secondary">{clock(c().t)}</Text>
        <Text class="flex-1 font-mono text-[12px] text-foreground">{c().method}</Text>
        <Text class={`text-[11px] ${c().error != null ? "text-destructive" : "text-fg-secondary"}`}>{outcome()}</Text>
      </View>
      <JsonBlock value={c().request} class="text-fg-secondary" />
      {c().error != null ? (
        <Text class="font-mono text-[12px] text-destructive" style={{ userSelect: "text" }}>
          {c().error}
        </Text>
      ) : c().reply !== undefined ? (
        <JsonBlock value={c().reply} />
      ) : null}
      </View>
    </View>
  );
}

export function RexApiPage() {
  const st = status;
  return (
    <View testID="diag-page-api">
      <Section>
        <StatusCard
          icon="globe"
          tone={st().state === "connected" ? "chart-2" : "fg-muted"}
          title={st().state === "connected" ? "Connected to Rex" : st().state === "connecting" ? "Connecting to Rex…" : "Not connected to Rex"}
          detail={st().address ?? st().message ?? undefined}
          trailing={
            <View class="flex-row items-center gap-1.5">
              <Text class="text-[13px] text-link">{st().server?.host_name ?? "This Computer"}</Text>
            </View>
          }
        />
      </Section>
      <Section title="Invoke">
        <Card>
          <View class="flex-row items-center gap-3" style={{ minHeight: 39 }}>
            <Text class="flex-1 text-[13px] text-foreground">Method</Text>
            <TextField label="Method" value={method()} onChange={(v) => method.set(v)} onSubmit={send} mono width={264} testID="diag-api-method" />
          </View>
          <View class="h-px bg-separator" />
          <View class="gap-1.5 py-2.5">
            <Text class="text-[13px] text-foreground">JSON Payload</Text>
            <TextArea
              label="JSON Payload"
              value={payload()}
              onChange={(v) => payload.set(v)}
              placeholder="Optional; blank sends no payload"
              testID="diag-api-payload"
            />
            <View class="flex-row items-center gap-2">
              <Text class="flex-1 text-[11px] text-fg-secondary">
                Blank input is distinct from an empty JSON object. A payload is the method's fields, such as {"{ \"pane\": 3 }"}.
              </Text>
              <Button label="Send" variant="primary" disabled={sending() || st().state !== "connected"} onPress={send} testID="diag-api-send" />
            </View>
          </View>
        </Card>
      </Section>
      <Section title="Calls">
        <Card>
          <CardHeader
            detail={`${apiCalls().length} recorded`}
            trailing={<Button label="Clear" size="sm" disabled={apiCalls().length === 0} onPress={clearApiCalls} />}
          />
          {apiCalls().length === 0 ? (
            <>
              <View class="h-px bg-separator" />
              <EmptyState text="No API calls yet." />
            </>
          ) : (
            apiCalls().map((c) => <CallEntry call={c} />)
          )}
        </Card>
      </Section>
      <Section title="Events">
        <Card>
          <CardHeader
            title="All Sessions"
            detail={`${apiEvents().length} recorded`}
            trailing={<Button label="Clear" size="sm" disabled={apiEvents().length === 0} onPress={clearApiEvents} />}
          />
          {apiEvents().length === 0 ? (
            <>
              <View class="h-px bg-separator" />
              <EmptyState text="No events yet: bells, notifications, activity, clipboard requests and exits appear here." />
            </>
          ) : (
            apiEvents().map((e) => (
              <View>
                <View class="h-px bg-separator" />
                <View class="gap-1 py-2">
                  <View class="flex-row items-center">
                    <Text class="flex-1 text-[11px] text-fg-secondary">{clock(e.t)}</Text>
                    <IconButton icon="copy" label="Copy Event" onPress={() => Clipboard.writeText(JSON.stringify(e.event, null, 2))} />
                  </View>
                  <JsonBlock value={e.event} />
                </View>
              </View>
            ))
          )}
        </Card>
      </Section>
    </View>
  );
}

export function RexApiInspector() {
  const st = status;
  return (
    <>
      <InspectorSection title="Connection">
        <KeyValue first label="State" value={st().state === "connected" ? "Connected" : st().state === "connecting" ? "Connecting" : "Disconnected"} />
        <KeyValue label="Events" value={st().state === "connected" ? "Subscribed" : "—"} />
      </InspectorSection>
      <InspectorSection title="Transcript">
        <KeyValue first label="Calls" value={String(apiCalls().length)} />
        <KeyValue label="Events" value={String(apiEvents().length)} />
      </InspectorSection>
      <InspectorSection title="Requests">
        <View class="py-2.5">
          <Text class="text-[13px] text-fg-muted">
            Methods are the protocol's requests: ServerInfo, CreateSession, NewTab, Split, ClosePane, ListDir and the rest. A reply is Ok, an id, or an error.
          </Text>
        </View>
      </InspectorSection>
    </>
  );
}
