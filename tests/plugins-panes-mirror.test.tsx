// Mirror Panes rotation through the plugin bridge: a grouped left split and a
// single right pane must return to the same grouping and unequal shares after
// rotating twice, both with a fresh grouping and after manual changes.
//
//   XDG_CONFIG_HOME=tests/fixtures/plugins-config NEXU_HOME=<temp dir> NEXU_NO_DAEMON=1 nsh test tests/plugins-panes-mirror.test.tsx

import { open, test } from "nsh/test";

async function command(app: any, id: string, query: string) {
  await app.press("id:toolbar-palette");
  await app.type("id:palette-input", query);
  await app.waitFor(`id:palette-row-${id}`, { timeout: 10000 });
  await app.press(`id:palette-row-${id}`);
}

const near = (a: number, b: number, tolerance = 12) => Math.abs(a - b) <= tolerance;

test("rotating a grouped left side and right pane twice restores unequal shares", async () => {
  const app = await open("../App.tsx", {
    platform: "windows",
    width: 1302,
    height: 760,
    storage: { "nexu.settings.v1": JSON.stringify({ onboarded: true, keymap: "default", sidebarVisible: false, revision: 4 }) },
  });
  await app.waitFor("id:tab-0", { timeout: 20000 });
  await app.waitFor("id:pane-terminal", { timeout: 10000 });
  await app.press("label:Split Right (Ctrl+Shift+D)");
  await app.waitUntil(() => app.count("id:pane-header") === 2, { timeout: 10000 });
  await app.press("id:pane-header >> nth=0");
  await app.wait(300);
  await app.press("label:Split Down (Ctrl+Shift+E)");
  await app.waitUntil(() => app.count("id:pane-header") === 3, { timeout: 10000 });
  await app.wait(300);

  // Make the outer split and the grouped left split unequal: left 0.4, top 0.4.
  await app.press("id:pane-header >> nth=0");
  await app.wait(300);
  for (let i = 0; i < 2; i++) {
    const before = app.layout("id:pane-terminal >> nth=0")!;
    await command(app, "pane.shrinkWidth", "shrink pane width");
    await app.waitUntil(() => app.layout("id:pane-terminal >> nth=0")!.width < before.width - 5, { timeout: 5000 });
    await command(app, "pane.shrinkHeight", "shrink pane height");
    await app.waitUntil(() => app.layout("id:pane-terminal >> nth=0")!.height < before.height - 5, { timeout: 5000 });
  }
  const panes = () => [0, 1, 2].map((i) => app.layout(`id:pane-terminal >> nth=${i}`)!);
  const before = panes();
  const right = before.reduce((i, p, j) => (p.x > before[i].x ? j : i), 0);
  if (!(before[0].height < before[1].height - 20) || !(before[right].width > before[0].width + 20)) {
    throw new Error(`left column weights not unequal ${JSON.stringify(before)}`);
  }
  await app.press(`id:pane-header >> nth=${right}`);
  await app.wait(300);

  await command(app, "plugin.rotate_mirror", "test rotate split mirror");
  await app.waitUntil(() => {
    const now = panes();
    return near(now[0].x, now[1].x, 4) && near(now[1].x, now[2].x, 4) && now[1].y > now[0].y + 20 && now[2].y > now[1].y + 20;
  }, { timeout: 10000 });

  await command(app, "plugin.rotate_mirror", "test rotate split mirror");
  await app.waitUntil(() => {
    const now = panes();
    return now.every((p, i) => near(p.width, before[i].width) && near(p.height, before[i].height) && near(p.x, before[i].x) && near(p.y, before[i].y));
  }, { timeout: 10000 });
  {
    const after = panes();
    if (!after.every((p, i) => near(p.width, before[i].width) && near(p.height, before[i].height))) {
      throw new Error(`mirror did not restore ${JSON.stringify({ before, after })}`);
    }
  }

  // A later manual resize updates the shares the plugin sees without losing
  // the grouping: rotating once more still returns to the resized split.
  await app.press("id:pane-header >> nth=0");
  await app.wait(300);
  const beforeResize = app.layout("id:pane-terminal >> nth=0")!.width;
  await command(app, "pane.shrinkWidth", "shrink pane width");
  await app.waitUntil(() => app.layout("id:pane-terminal >> nth=0")!.width < beforeResize - 5, { timeout: 5000 });
  const resized = panes();
  await app.press(`id:pane-header >> nth=${right}`);
  await app.wait(300);
  await command(app, "plugin.rotate_mirror", "test rotate split mirror");
  await app.waitUntil(() => {
    const now = panes();
    return near(now[0].x, now[1].x, 4) && near(now[1].x, now[2].x, 4) && now[1].y > now[0].y + 20 && now[2].y > now[1].y + 20;
  }, { timeout: 10000 });
  await command(app, "plugin.rotate_mirror", "test rotate split mirror");
  await app.waitUntil(() => {
    const now = panes();
    return now.every((p, i) => near(p.width, resized[i].width) && near(p.height, resized[i].height));
  }, { timeout: 10000 });
  {
    const after = panes();
    if (!after.every((p, i) => near(p.width, resized[i].width) && near(p.height, resized[i].height))) {
      throw new Error(`resized mirror did not restore ${JSON.stringify({ resized, after })}`);
    }
  }
  app.dispose();
}, 60000);
