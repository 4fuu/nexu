// A delayed menu anchor measurement is dropped once its request is cancelled
// (the anchor unmounted) or a newer request opens in the same window.

import { expect, test } from "nsh/test";
import { closeWindowMenu, openMeasuredWindowMenu, openWindowMenu } from "../src/ui/menu";

const measurement = (x: number) => ({ pagePosition: { x, y: 1 }, bounds: { size: { width: 10, height: 10 } } });

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

async function flush() {
  await Promise.resolve();
  await Promise.resolve();
}

test("a delayed menu measurement is dropped after a newer request in that window or an unmount", async () => {
  const opened: number[] = [];

  // A newer request in the same window (a different trigger or a right click).
  const first = deferred<ReturnType<typeof measurement> | null>();
  openMeasuredWindowMenu("menu-requests-a", () => first.promise, (m) => opened.push(m.pagePosition.x));
  openWindowMenu("menu-requests-a", { x: 0, y: 0, width: 180 });
  first.resolve(measurement(1));
  await flush();
  expect(opened).toEqual([]);

  // Another window's request does not invalidate this window's measurement.
  const second = deferred<ReturnType<typeof measurement> | null>();
  openMeasuredWindowMenu("menu-requests-a", () => second.promise, (m) => opened.push(m.pagePosition.x));
  openWindowMenu("menu-requests-b", { x: 0, y: 0, width: 180 });
  second.resolve(measurement(2));
  await flush();
  expect(opened).toEqual([2]);

  // Cancelling after unmount drops the late result.
  const third = deferred<ReturnType<typeof measurement> | null>();
  const cancel = openMeasuredWindowMenu("menu-requests-c", () => third.promise, (m) => opened.push(m.pagePosition.x));
  cancel();
  third.resolve(measurement(3));
  await flush();
  expect(opened).toEqual([2]);

  // A newer measured trigger in the same window wins even before it resolves.
  const fifth = deferred<ReturnType<typeof measurement> | null>();
  const sixth = deferred<ReturnType<typeof measurement> | null>();
  openMeasuredWindowMenu("menu-requests-e", () => fifth.promise, (m) => opened.push(m.pagePosition.x));
  openMeasuredWindowMenu("menu-requests-e", () => sixth.promise, (m) => opened.push(m.pagePosition.x));
  fifth.resolve(measurement(5));
  await flush();
  expect(opened).toEqual([2]);
  sixth.resolve(measurement(6));
  await flush();
  expect(opened).toEqual([2, 6]);

  // A current request still opens normally.
  const fourth = deferred<ReturnType<typeof measurement> | null>();
  openMeasuredWindowMenu("menu-requests-d", () => fourth.promise, (m) => opened.push(m.pagePosition.x));
  fourth.resolve(measurement(4));
  await flush();
  expect(opened).toEqual([2, 6, 4]);

  closeWindowMenu("menu-requests-a", "test");
  closeWindowMenu("menu-requests-b", "test");
  closeWindowMenu("menu-requests-d", "test");
  closeWindowMenu("menu-requests-e", "test");
});
