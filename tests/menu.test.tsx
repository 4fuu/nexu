// The drawn menu primitive: rows show a trailing shortcut column, and a
// disabled row cannot be chosen.

import { expect, open, test } from "nsh/test";

const OPEN = { platform: "windows", width: 480, height: 360, colorScheme: "dark" } as const;

test("drawn menu rows show shortcuts, keep long Chinese titles inside the menu, and skip disabled rows", async () => {
  const app = await open("../tests/MenuHarness.tsx", OPEN);
  await app.press("id:menu-open");
  await app.waitFor("id:menu-copy");

  expect(app.texts()).toContain("Ctrl+Shift+C");
  expect(app.texts()).toContain("Ctrl+D");
  expect(app.texts()).toContain("Esc");
  const row = app.layout("id:menu-copy")!;
  expect(row.x >= 0 && row.x + row.width <= 480).toBe(true);

  expect(app.enabled("id:menu-disabled")).toBe(false);
  await expect(app.press("id:menu-disabled")).rejects.toMatchObject({ code: "ERR_NSH_TEST_DISABLED" });
  expect(app.texts()).toContain("picked: none");

  await app.press("id:menu-copy");
  await app.waitUntil(() => app.texts().includes("picked: copy"));
});
