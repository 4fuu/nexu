// Diagnostics: the network trace page and its inspector render, and
// recording can be paused.

import { expect, open, test } from "nsh/test";

test("network page shows the trace and its inspector", async () => {
  const app = await open("./src/diagnostics/test/preview.tsx", { width: 960, height: 640 });
  await app.waitFor("id:diag-net-messages");
  expect(app.texts()).toContain("Request RTT");
  await app.press("Requests");
  await app.waitFor("id:diag-net-requests");
  expect(app.texts()).toContain("Slowest first");
  await app.press("id:diag-inspector-toggle");
  await app.waitFor("id:diag-inspector");
  await app.press("id:diag-net-record");
  await app.waitUntil(() => app.texts().includes("Record"));
});
