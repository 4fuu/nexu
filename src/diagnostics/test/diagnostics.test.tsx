// Diagnostics: every page and its inspector render, and the Rex API page
// records a call (refused: the headless runner has no server).

import { expect, open, test } from "nsh/test";

test("pages and inspectors render", async () => {
  const app = await open("./src/diagnostics/test/preview.tsx", { width: 960, height: 640 });
  await app.waitFor("id:diag-page-server");
  expect(app.texts()).toContain("Rex Server");
  await app.press("id:diag-inspector-toggle");
  await app.waitFor("id:diag-inspector");
  for (const page of ["binary", "api", "network", "server"]) {
    await app.press(`id:diag-nav-${page}`);
    await app.waitFor(`id:diag-page-${page}`);
  }
  expect(app.texts()).toContain("Shared Server");
  await app.press("id:diag-nav-binary");
  expect(app.texts()).toContain("libghostty-vt 1.0.1");
});

test("network page shows the trace", async () => {
  const app = await open("./src/diagnostics/test/preview.tsx", { width: 960, height: 640 });
  await app.press("id:diag-nav-network");
  await app.waitFor("id:diag-net-messages");
  expect(app.texts()).toContain("Request RTT");
  await app.press("Requests");
  await app.waitFor("id:diag-net-requests");
  expect(app.texts()).toContain("Slowest first");
  await app.press("id:diag-net-record");
  await app.waitUntil(() => app.texts().includes("Record"));
});

test("Rex API records a refused call", async () => {
  const app = await open("./src/diagnostics/test/preview.tsx", { width: 960, height: 640 });
  await app.press("id:diag-nav-api");
  await app.waitFor("id:diag-page-api");
  expect(app.texts()).toContain("No API calls yet.");
  await app.submit("id:diag-api-method");
  await app.waitUntil(() => app.texts().includes("1 recorded"));
});
