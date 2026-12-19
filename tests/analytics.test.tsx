// Upstream usage reporting from Nex is disabled: an installed Nexu sends
// nothing to the former analytics endpoint, even with the old opt-in saved,
// and keeps no NsMetry id. Requests are stubbed here; none leaves the computer.
//
//   NEXU_HOME=<temp dir> NEXU_NO_DAEMON=1 nsh test tests/analytics.test.tsx

import { expect, open, test } from "nsh/test";

async function run(opts: { installed: boolean }) {
  const sent: string[] = [];
  const app = await open("../App.tsx", {
    platform: "macos",
    width: 1200,
    height: 720,
    storage: { "nexu.settings.v1": JSON.stringify({ onboarded: true, revision: 7, askFullDiskAccess: false, shareUsage: true }) },
    network: {
      "POST https://nsmetry.huacnlee-account.workers.dev/api/events/batch": (request) => {
        sent.push(request.body ?? "");
        return { status: 204 };
      },
    },
    modules: opts.installed ? { "nsh/updater": { shellInfo: { version: "9.9.9", build: 1 }, checkForUpdate: () => null } } : undefined,
  });
  await app.waitFor("id:toolbar-palette", { timeout: 20000 });
  await app.press("id:toolbar-palette");
  await app.type("id:palette-input", "settings");
  await app.press("id:palette-row-app.settings");
  await app.waitFor("id:settings-nav-general", { timeout: 10000 });
  await app.waitFor("id:page-general", { timeout: 10000 });
  expect(app.shows("id:share-usage")).toBe(false);
  await app.press("id:settings-nav-terminal");
  return { app, sent };
}

test("an installed Nexu sends no upstream usage and keeps no id", async () => {
  const { app, sent } = await run({ installed: true });
  await app.setLifecycle("background");
  await app.wait(500);
  expect(sent).toHaveLength(0);
  expect(app.storage()["nsmetry.uid"]).toBe(undefined);
  app.dispose();
});

test("a source build sends nothing and keeps no id", async () => {
  const { app, sent } = await run({ installed: false });
  await app.setLifecycle("background");
  await app.wait(500);
  expect(sent).toHaveLength(0);
  expect(app.storage()["nsmetry.uid"]).toBe(undefined);
  app.dispose();
});
