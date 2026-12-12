// Diagnostics ▸ Network: this client's protocol trace. The toolbar
// records, clears, picks the time window, follows the newest message and
// filters; the metrics strip sums everything since the last clear; the
// chart is throughput per second; the tabs list messages, requests with
// their replies, per-method timings and per-kind totals. Rust records it
// (sizes, timings and names, never message bodies).

import { computed, effect, signal, Text, View } from "nsh";
import type { DataTableRef } from "nsh/base";
import {
  Button,
  CheckboxField,
  DataGrid,
  InspectorSection,
  LegendItem,
  Metric,
  Segmented,
  SeriesChart,
  TextField,
  type GridColumn,
} from "../ui";
import { clearNet, clockMs, ms, net, setRecording, shortBytes, bytes, type NetMessage } from "./state";

type Span = "5s" | "15s" | "1m" | "5m" | "all";
type Tab = "messages" | "requests" | "methods" | "kinds";

const SPAN_MS: Record<Span, number> = { "5s": 5_000, "15s": 15_000, "1m": 60_000, "5m": 300_000, all: Infinity };

const span = signal<Span>("15s");
const tab = signal<Tab>("messages");
const follow = signal(true);
const filter = signal("");
const slowestFirst = signal(false);

const now = () => net()?.now ?? Date.now();
const from = () => {
  const s = SPAN_MS[span()];
  const since = net()?.since ?? now();
  return s === Infinity ? since : Math.max(since, now() - s);
};

function matches(...texts: (string | null | undefined)[]): boolean {
  const q = filter().trim().toLowerCase();
  if (!q) return true;
  return texts.some((t) => t != null && t.toLowerCase().includes(q));
}

const messages = computed<NetMessage[]>(() => {
  const n = net();
  if (!n) return [];
  const f = from();
  return n.messages.filter((m) => m.t >= f && matches(m.kind, m.detail, m.pane != null ? `pane ${m.pane}` : null));
});

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor((s.length - 1) / 2)];
}

function Toolbar() {
  const recording = () => net()?.recording ?? true;
  const recorded = () => {
    const n = net();
    return n ? ((n.now - n.since) / 1000).toFixed(1) : "0.0";
  };
  return (
    <View class="flex-row flex-wrap items-center gap-2.5">
      <Button
        label={recording() ? "Recording" : "Record"}
        icon={recording() ? "stop" : "dot"}
        onPress={() => setRecording(!recording())}
        testID="diag-net-record"
        tooltip={recording() ? "Pause recording" : "Resume recording"}
      />
      <Button label="Clear" icon="trash" variant="tinted" onPress={clearNet} testID="diag-net-clear" />
      <Segmented
        label="Time window"
        value={span()}
        onChange={(v) => span.set(v)}
        options={[
          { value: "5s", label: "5s" },
          { value: "15s", label: "15s" },
          { value: "1m", label: "1m" },
          { value: "5m", label: "5m" },
          { value: "all", label: "All" },
        ]}
      />
      <Button
        label="Follow"
        icon="arrowDown"
        variant={follow() ? "tinted" : "secondary"}
        onPress={() => follow.set(!follow())}
        tooltip="Keep the newest message in view"
        testID="diag-net-follow"
      />
      <View class="flex-1 min-w-[140px]">
        <TextField label="Filter" placeholder="Filter messages and methods" value={filter()} onChange={(v) => filter.set(v)} testID="diag-net-filter" />
      </View>
      <Text class="text-[11px] text-fg-muted">{`${recorded()}s recorded`}</Text>
    </View>
  );
}

function Metrics() {
  const n = net;
  const kind = (dir: "in" | "out", k: string) => n()?.kinds.find((x) => x.dir === dir && x.kind === k);
  const requests = () => n()?.methods.reduce((a, m) => a + m.count, 0) ?? 0;
  const errors = () => n()?.methods.reduce((a, m) => a + m.errors, 0) ?? 0;
  const snapshotSize = () => median((n()?.messages ?? []).filter((m) => m.kind === "Snapshot").map((m) => m.bytes));
  return (
    <View class="flex-row gap-4 px-2.5">
      <Metric
        caption="Messages"
        value={`${n()?.totals.inCount ?? 0} in · ${n()?.totals.outCount ?? 0} out`}
        detail={`${n()?.kinds.length ?? 0} kinds seen`}
      />
      <Metric caption="Request RTT" value={ms(n()?.rtt.median)} detail={`p95 ${ms(n()?.rtt.p95)} · ${n()?.waiting ?? 0} waiting`} />
      <Metric caption="Requests" value={String(requests())} detail={`${errors()} ${errors() === 1 ? "error" : "errors"}`} />
      <Metric caption="Output" value={bytes(kind("in", "Output")?.bytes ?? 0)} detail={`${kind("in", "Output")?.count ?? 0} chunks · ${kind("out", "Input")?.count ?? 0} inputs`} />
      <Metric
        caption="Snapshot"
        value={String(kind("in", "Snapshot")?.count ?? 0)}
        detail={`median size ${snapshotSize() == null ? "–" : shortBytes(snapshotSize()!)}`}
      />
      <Metric caption="Traffic" value={bytes(n()?.totals.inBytes ?? 0)} detail={`in · ${bytes(n()?.totals.outBytes ?? 0)} out`} />
    </View>
  );
}

function Throughput() {
  const rows = computed(() => {
    const n = net();
    if (!n) return [];
    const start = Math.floor(from() / 1000);
    const end = Math.floor(n.now / 1000);
    const first = Math.max(start, end - 299);
    const by = new Map(n.seconds.map((s) => [s.t / 1000, s]));
    const out: { x: number; in: number; out: number }[] = [];
    for (let sec = first; sec <= end; sec++) {
      const s = by.get(sec);
      out.push({ x: sec - first, in: s?.inBytes ?? 0, out: s?.outBytes ?? 0 });
    }
    return out;
  });
  const ticks = () => {
    const last = rows().length - 1;
    if (last <= 0) return [0];
    const step = last <= 15 ? 5 : last <= 60 ? 15 : 60;
    const t: number[] = [];
    for (let v = 0; v <= last; v += step) t.push(v);
    return t;
  };
  return (
    <SeriesChart
      label="Bytes per second received and sent"
      rows={rows()}
      x="x"
      series={[
        { key: "in", label: "Received", tone: "chart-2" },
        { key: "out", label: "Sent", tone: "chart-1" },
      ]}
      unit="bytes/s"
      height={96}
      formatY={(v) => shortBytes(v)}
      formatX={(v) => `${v}s`}
      xTicks={ticks()}
    />
  );
}

const MESSAGE_COLUMNS: GridColumn[] = [
  { key: "time", title: "Time", width: 104 },
  { key: "dir", title: "Dir", width: 56 },
  { key: "kind", title: "Kind", width: 96 },
  { key: "detail", title: "Detail", width: 220, grow: 1 },
  { key: "pane", title: "Pane", width: 56, align: "end" },
  { key: "size", title: "Size", width: 80, align: "end" },
];

const REQUEST_COLUMNS: GridColumn[] = [
  { key: "sent", title: "Sent", width: 104 },
  { key: "method", title: "Method", width: 150, grow: 1 },
  { key: "rtt", title: "RTT", width: 80, align: "end" },
  { key: "status", title: "Status", width: 110 },
  { key: "size", title: "Out / In", width: 110, align: "end" },
  { key: "id", title: "Id", width: 56, align: "end" },
];

const METHOD_COLUMNS: GridColumn[] = [
  { key: "method", title: "Method", width: 150, grow: 1 },
  { key: "count", title: "Count", width: 64, align: "end" },
  { key: "median", title: "Median", width: 76, align: "end" },
  { key: "p95", title: "p95", width: 76, align: "end" },
  { key: "max", title: "Max", width: 76, align: "end" },
  { key: "errors", title: "Errors", width: 64, align: "end" },
  { key: "waiting", title: "Waiting", width: 64, align: "end" },
  { key: "bytes", title: "Bytes", width: 120, align: "end" },
];

const KIND_COLUMNS: GridColumn[] = [
  { key: "dir", title: "Direction", width: 90 },
  { key: "kind", title: "Kind", width: 140, grow: 1 },
  { key: "count", title: "Count", width: 80, align: "end" },
  { key: "bytes", title: "Bytes", width: 100, align: "end" },
  { key: "share", title: "Share", width: 80, align: "end" },
];

function Table() {
  let ref: DataTableRef | undefined;
  const messageRows = computed(() =>
    messages().map((m) => ({
      time: clockMs(m.t),
      dir: m.dir === "in" ? "↓ in" : "↑ out",
      kind: m.kind,
      detail: m.detail ?? "",
      pane: m.pane != null ? String(m.pane) : "",
      size: shortBytes(m.bytes),
    })),
  );
  const requestRows = computed(() => {
    const n = net();
    if (!n) return [];
    const f = from();
    let list = n.requests.filter((r) => r.sent >= f && matches(r.method, r.status, r.error));
    if (slowestFirst()) list = [...list].sort((a, b) => (b.rtt ?? Infinity) - (a.rtt ?? Infinity));
    return list.map((r) => ({
      sent: clockMs(r.sent),
      method: r.method,
      rtt: ms(r.rtt),
      status: r.error ? `Error: ${r.error}` : r.status,
      size: `${shortBytes(r.outBytes)} / ${r.inBytes ? shortBytes(r.inBytes) : "–"}`,
      id: String(r.id),
    }));
  });
  const methodRows = computed(() =>
    (net()?.methods ?? [])
      .filter((m) => matches(m.method))
      .map((m) => ({
        method: m.method,
        count: String(m.count),
        median: ms(m.median),
        p95: ms(m.p95),
        max: ms(m.max),
        errors: String(m.errors),
        waiting: String(m.waiting),
        bytes: `${shortBytes(m.bytesOut)} / ${shortBytes(m.bytesIn)}`,
      })),
  );
  const kindRows = computed(() => {
    const n = net();
    if (!n) return [];
    const total = n.totals.inBytes + n.totals.outBytes || 1;
    return n.kinds
      .filter((k) => matches(k.kind, k.dir))
      .map((k) => ({
        dir: k.dir === "in" ? "Received" : "Sent",
        kind: k.kind,
        count: String(k.count),
        bytes: shortBytes(k.bytes),
        share: `${((k.bytes / total) * 100).toFixed(1)}%`,
      }));
  });
  effect(() => {
    const rows = messageRows();
    if (tab() === "messages" && follow() && rows.length > 0) ref?.scrollToRow(rows.length - 1, false);
  });
  return (
    <View class="flex-1 gap-2 min-h-[160px]">
      <View class="flex-row items-center gap-3">
        <Segmented
          label="Network table"
          value={tab()}
          onChange={(v) => tab.set(v)}
          options={[
            { value: "messages", label: "Messages" },
            { value: "requests", label: "Requests" },
            { value: "methods", label: "Methods" },
            { value: "kinds", label: "Kinds" },
          ]}
          testID="diag-net-tabs"
        />
        {tab() === "requests" ? <CheckboxField label="Slowest first" checked={slowestFirst()} onChange={(v) => slowestFirst.set(v)} /> : null}
      </View>
      {tab() === "messages" ? <DataGrid label="Messages" columns={MESSAGE_COLUMNS} rows={messageRows()} ref={(r) => (ref = r)} testID="diag-net-messages" /> : null}
      {tab() === "requests" ? <DataGrid label="Requests" columns={REQUEST_COLUMNS} rows={requestRows()} testID="diag-net-requests" /> : null}
      {tab() === "methods" ? <DataGrid label="Methods" columns={METHOD_COLUMNS} rows={methodRows()} testID="diag-net-methods" /> : null}
      {tab() === "kinds" ? <DataGrid label="Kinds" columns={KIND_COLUMNS} rows={kindRows()} testID="diag-net-kinds" /> : null}
    </View>
  );
}

export function NetworkPage() {
  return (
    <View testID="diag-page-network" class="flex-1 gap-4 px-4 pb-4 pt-2">
      <Toolbar />
      <Metrics />
      <Throughput />
      <Table />
    </View>
  );
}

export function NetworkInspector() {
  return (
    <>
      <InspectorSection title="Network">
        <View class="py-2.5">
          <Text class="text-[13px] text-fg-muted">
            Recording is on from launch. Pause it with Recording; Clear starts the trace again. The last 500 messages and 200 requests are kept.
          </Text>
        </View>
        <View class="h-px bg-separator" />
        <View class="py-2.5">
          <Text class="text-[13px] text-fg-muted">The trace keeps sizes, timings, and names, never message bodies.</Text>
        </View>
      </InspectorSection>
      <InspectorSection title="Kinds">
        <View class="py-2.5 gap-1.5">
          <LegendItem label="Received: Model, Snapshot, Output, Resized, Event, Reply" tone="chart-2" />
          <LegendItem label="Sent: Request, Attach, Detach, Input, Resize" tone="chart-1" />
        </View>
      </InspectorSection>
      <InspectorSection title="Sizes">
        <View class="py-2.5">
          <Text class="text-[13px] text-fg-muted">Sizes are bytes on the wire: the 4-byte frame header and the postcard-encoded message.</Text>
        </View>
      </InspectorSection>
    </>
  );
}
