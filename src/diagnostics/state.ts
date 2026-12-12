// The Diagnostics window's state: the inspector and the network trace
// (Rust records it; the window polls `Diagnostics.snapshot()` while open).

import { signal } from "nsh";
import { Diagnostics } from "nex-native";

export const inspectorOpen = signal(false);

// --- Network ---------------------------------------------------------------

export interface NetMessage {
  seq: number;
  t: number;
  dir: "in" | "out";
  kind: string;
  detail: string | null;
  pane: number | null;
  bytes: number;
}

export interface NetRequest {
  id: number;
  sent: number;
  method: string;
  rtt: number | null;
  status: string;
  error: string | null;
  outBytes: number;
  inBytes: number;
}

export interface NetMethod {
  method: string;
  count: number;
  errors: number;
  waiting: number;
  median: number | null;
  p95: number | null;
  max: number | null;
  bytesOut: number;
  bytesIn: number;
}

export interface NetKind {
  dir: "in" | "out";
  kind: string;
  count: number;
  bytes: number;
}

export interface NetSecond {
  t: number;
  inBytes: number;
  outBytes: number;
  inCount: number;
  outCount: number;
}

export interface NetSnapshot {
  recording: boolean;
  since: number;
  now: number;
  totals: { inCount: number; inBytes: number; outCount: number; outBytes: number };
  waiting: number;
  rtt: { median: number | null; p95: number | null };
  kinds: NetKind[];
  methods: NetMethod[];
  requests: NetRequest[];
  messages: NetMessage[];
  seconds: NetSecond[];
}

/** The last snapshot of the trace (null until the window first reads it). */
export const net = signal<NetSnapshot | null>(null);

export function refreshNet() {
  try {
    net.set(Diagnostics.snapshot() as NetSnapshot);
  } catch {
    // The native side is missing (a test stand-in): nothing to show.
  }
}

export function setRecording(on: boolean) {
  Diagnostics.setRecording(on);
  refreshNet();
}

export function clearNet() {
  Diagnostics.clear();
  refreshNet();
}

// --- Rex API ---------------------------------------------------------------

export function clock(t: number): string {
  const d = new Date(t);
  const h = d.getHours();
  return `${h % 12 === 0 ? 12 : h % 12}:${pad(d.getMinutes())}:${pad(d.getSeconds())} ${h < 12 ? "AM" : "PM"}`;
}

/** "12:04:52.123", for traces. */
export function clockMs(t: number): string {
  const d = new Date(t);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Nov 10, 2026 at 11:43:04 PM". */
export function dateTime(t: number): string {
  const d = new Date(t);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()} at ${clock(t)}`;
}

/** "Zero KB", "512 bytes", "1.2 KB", "3.4 MB". */
export function bytes(n: number): string {
  if (n === 0) return "Zero KB";
  if (n < 1000) return `${n} bytes`;
  if (n < 1_000_000) return `${(n / 1000).toFixed(1)} KB`;
  if (n < 1_000_000_000) return `${(n / 1_000_000).toFixed(1)} MB`;
  return `${(n / 1_000_000_000).toFixed(2)} GB`;
}

/** "12 B", "1.2 KB": compact, for tables and axes. */
export function shortBytes(n: number): string {
  if (n < 1000) return `${Math.round(n)} B`;
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)} KB`;
  return `${(n / 1_000_000).toFixed(1)} MB`;
}

/** "0.8 ms", "12 ms", "1.20 s", or "–". */
export function ms(v: number | null | undefined): string {
  if (v == null) return "–";
  if (v < 10) return `${v.toFixed(1)} ms`;
  if (v < 1000) return `${Math.round(v)} ms`;
  return `${(v / 1000).toFixed(2)} s`;
}

/** "3s", "4m", "2h 5m", "3d". */
export function duration(secs: number): string {
  const s = Math.max(0, Math.floor(secs));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
  return `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h`;
}

function pad(n: number, width = 2): string {
  return String(n).padStart(width, "0");
}
