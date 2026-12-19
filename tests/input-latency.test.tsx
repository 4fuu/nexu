// Typing stays quick while other panes stream output and spin their titles
// (as AI agents do). Measures the time from a key to the program seeing it.
//
//   NEX_HOME=<a temp dir> NEX_NO_DAEMON=1 nsh test tests/input-latency.test.tsx

import { open, test } from "nsh/test";

const TERMINAL = "id:pane-terminal";

test("typing answers quickly beside busy panes", async () => {
  const app = await open("../App.tsx", {
    width: 1100,
    height: 700,
    platform: "macos",
    storage: { "nex.settings.v1": JSON.stringify({ onboarded: true, revision: 7 }) },
  });
  await app.waitFor(TERMINAL, { timeout: 20000 });
  for (let i = 0; i < 6; i++) {
    await app.keyboard.press("cmd+t");
    await app.wait(800);
    await app.type(
      TERMINAL,
      `i=0; while :; do i=$((i+1)); printf '\\e]2;%s busy ${i}\\a' "$(printf '\\u280b\\u2819\\u2839\\u2838' | cut -c$((i%4+1)))"; seq 1 40 | sed "s/^/$i row of streamed output ................................................ /"; sleep 0.02; done`,
    );
    await app.keyboard.press("enter");
  }
  await app.keyboard.press("cmd+t");
  await app.wait(3000);
  const times: number[] = [];
  for (let n = 0; n < 8; n++) {
    await app.type(TERMINAL, `printf '\\e]2;mark${n}\\a'; sleep 2`);
    const t0 = Date.now();
    await app.keyboard.press("enter");
    await app.waitFor(`text:mark${n}`, { timeout: 30000 });
    times.push(Date.now() - t0);
    console.log(`mark${n} ${times[n]} ms`);
    await app.wait(2500);
  }
  times.sort((a, b) => a - b);
  console.log(`LATENCY_MS ${JSON.stringify(times)} median=${times[4]} max=${times[7]}`);
}, 240000);
