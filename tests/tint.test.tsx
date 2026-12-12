// A tinted theme keeps every other token (popovers, selection):
//   NEX_HOME=<temp> NEX_NO_DAEMON=1 nsh test tests/tint.test.tsx --target windows

import { open, test } from "nsh/test";

const OUT = "C:/Users/jason/AppData/Local/Temp/claude/3c916c082e1098b8/8ab65080-0b6a-4239-9cf6-b4bf95fafd28/scratchpad/shots";

test("tinted theme", async () => {
  const app = await open("../App.tsx", {
    width: 1302,
    height: 760,
    storage: { "nex.settings.v1": JSON.stringify({ onboarded: true, darkTheme: "abyssal-trench", colorScheme: "dark" }) },
  });
  await app.waitFor("id:tab-0", { timeout: 30000 });
  await app.wait(2000);
  await app.press("id:session-pill");
  await app.wait(600);
  await app.screenshot(`${OUT}/12-tinted-switcher.png`);
  await app.press("id:session-pill");
  await app.press("id:toolbar-palette");
  await app.wait(600);
  await app.screenshot(`${OUT}/13-tinted-palette.png`);
});
