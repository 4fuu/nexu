// In-app notices (Rex's in-app notifications): shown in the corner Settings
// chooses, dismissed after a while or by a press.

import { signal } from "nsh";

export type ToastKind = "info" | "error" | "working" | "blocked" | "done" | "success";

export interface Toast {
  id: number;
  kind: ToastKind;
  title: string;
  body?: string;
  /** The pane it is about: pressing the notice shows it. */
  pane?: number;
  action?: { label: string; run: () => void };
}

export const toasts = signal<Toast[]>([]);
let nextId = 1;

export function showToast(t: Omit<Toast, "id">, ms = 5000): number {
  const id = nextId++;
  toasts.update((list) => [...list.slice(-3), { ...t, id }]);
  if (ms > 0) setTimeout(() => dismissToast(id), ms);
  return id;
}

export function dismissToast(id: number) {
  toasts.update((list) => list.filter((t) => t.id !== id));
}
