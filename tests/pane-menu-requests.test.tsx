// Pane menu queries are asynchronous: a newer request in the same window,
// a title bar request, another menu or an unmounted pane drops a late
// result so it cannot open a stale menu or replace the current one.

import { expect, test } from "nsh/test";
import { beginWindowMenuRequest, closeWindowMenu, openWindowMenu } from "../src/ui/menu";
import { openPaneMenuRequest } from "../src/workspace/paneMenu";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

function fakeTerminal() {
  const selection = deferred<boolean>();
  const tracks = deferred<boolean>();
  return {
    ref: {
      hasSelection: () => selection.promise,
      tracksMouse: () => tracks.promise,
    } as any,
    resolve(hasSelection: boolean, tracksMouse: boolean) {
      selection.resolve(hasSelection);
      tracks.resolve(tracksMouse);
    },
  };
}

async function flush() {
  for (let i = 0; i < 4; i++) await Promise.resolve();
}

test("a late pane query is dropped when a newer pane menu request already opened", async () => {
  const opened: string[] = [];
  const tracking = fakeTerminal();
  const plain = fakeTerminal();
  const first = openPaneMenuRequest("pane-request-a", tracking.ref, false, () => true, (state) =>
    opened.push(`A:${state.hasSelection}:${state.tracksMouse}`),
  );
  const second = openPaneMenuRequest("pane-request-a", plain.ref, false, () => true, (state) =>
    opened.push(`B:${state.hasSelection}:${state.tracksMouse}`),
  );

  // The ordinary pane resolves first; the tracking pane's late result must not pop up again.
  plain.resolve(false, false);
  await flush();
  expect(opened).toEqual(["B:false:false"]);
  tracking.resolve(false, true);
  await Promise.all([first, second]);
  expect(opened).toEqual(["B:false:false"]);
});

test("a menu or title bar request in the same window cancels a pending pane query", async () => {
  const opened: string[] = [];

  const toolbar = fakeTerminal();
  const pendingToolbar = openPaneMenuRequest("pane-request-b", toolbar.ref, false, () => true, () => opened.push("toolbar"));
  openWindowMenu("pane-request-b", { x: 0, y: 0, width: 180 });
  toolbar.resolve(false, true);
  await pendingToolbar;
  expect(opened).toEqual([]);
  closeWindowMenu("pane-request-b", "test");

  const titlebar = fakeTerminal();
  const pendingTitlebar = openPaneMenuRequest("pane-request-c", titlebar.ref, false, () => true, () => opened.push("titlebar"));
  beginWindowMenuRequest("pane-request-c");
  titlebar.resolve(false, true);
  await pendingTitlebar;
  expect(opened).toEqual([]);

  // Another window's menu leaves this window's request current.
  const other = fakeTerminal();
  const pendingOther = openPaneMenuRequest("pane-request-d", other.ref, false, () => true, (state) =>
    opened.push(`other:${state.tracksMouse}`),
  );
  openWindowMenu("pane-request-e", { x: 0, y: 0, width: 180 });
  other.resolve(false, true);
  await pendingOther;
  expect(opened).toEqual(["other:true"]);
  closeWindowMenu("pane-request-e", "test");
});

test("an unmounted pane drops its pending query even without another menu request", async () => {
  const opened: string[] = [];
  let mounted = true;
  const unmounting = fakeTerminal();
  const pendingUnmount = openPaneMenuRequest("pane-request-f", unmounting.ref, false, () => mounted, () => opened.push("unmount"));
  mounted = false;
  unmounting.resolve(false, true);
  await pendingUnmount;
  expect(opened).toEqual([]);

  const gone = fakeTerminal();
  const pendingGone = openPaneMenuRequest("pane-request-g", gone.ref, false, () => true, () => opened.push("gone"));
  // paneGone invalidates through the window request registry too.
  beginWindowMenuRequest("pane-request-g");
  gone.resolve(false, true);
  await pendingGone;
  expect(opened).toEqual([]);
});
