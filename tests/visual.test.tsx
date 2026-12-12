// Screenshots of the real app on this machine's platform, for design review:
// nsh test tests/visual.test.tsx --target windows
import { open, test } from "nsh/test";

const OUT = "C:/Users/jason/AppData/Local/Temp/claude/3c916c082e1098b8/8ab65080-0b6a-4239-9cf6-b4bf95fafd28/scratchpad/shots";

test("main window", async () => {
  // Screenshots need a real window: nsh test --target <platform>.
  const app = await open("../App.tsx", { width: 1302, height: 760, storage: { "rex.settings.v1": JSON.stringify({ onboarded: true }) } });
  await app.wait(4000);
  await app.screenshot(`${OUT}/01-main.png`);
});
