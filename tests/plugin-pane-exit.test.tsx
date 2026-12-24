// Terminal lifecycle events for Lua plugins: a foreground child does not
// inherit its parent's PID, and a program ending notifies plugins with its
// exit code and no live foreground.
//
//   XDG_CONFIG_HOME=<temp dir> NEXU_HOME=<temp dir> NEXU_NO_DAEMON=1 nsh test tests/plugin-pane-exit.test.tsx

import { expect, open, test } from "nsh/test";

type PluginEvent = { name: string; ctx: any; data: any };

test("foreground and exit events omit a stale parent PID and report the exit code", async () => {
  const events: PluginEvent[] = [];
  const app = await open("../App.tsx", {
    platform: "macos",
    width: 1200,
    height: 720,
    storage: {
      "nexu.settings.v1": JSON.stringify({ onboarded: true, revision: 8, sidebarVisible: false }),
    },
    modules: {
      "nex-native": {
        "Nex.pluginEvent": (name: string, ctx: any, data: any) => {
          events.push({ name, ctx, data });
        },
      },
    },
  });
  await app.waitFor("id:pane-terminal", { timeout: 20000 });
  await app.wait(800);

  await app.type("id:pane-terminal", "sleep 2");
  await app.keyboard.press("enter");
  const isSleep = (e: PluginEvent) => e.name === "terminal.process_changed" && e.data?.foreground?.command === "sleep";
  await app.waitUntil(() => events.some(isSleep), { timeout: 10000 });
  const sleep = events.find(isSleep)!;
  expect(sleep.data.foreground.pid).toBe(null);
  expect(sleep.ctx.block_id).toBeTruthy();

  await app.type("id:pane-terminal", "exit 5");
  await app.keyboard.press("enter");
  const isExit = (e: PluginEvent) => e.name === "terminal.child_exited" && e.data?.exit_code === 5;
  await app.waitUntil(() => events.some(isExit), { timeout: 10000 });
  const exited = events.find(isExit)!;
  expect(exited.data.error).toBeTruthy();
  expect(exited.ctx.block_id).toBe(sleep.ctx.block_id);
  expect(
    events.some((e) => e.name === "terminal.process_changed" && e.data?.foreground === null && e.ctx.block_id === sleep.ctx.block_id),
  ).toBe(true);
  app.dispose();
}, 60000);
