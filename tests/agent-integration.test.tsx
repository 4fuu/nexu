// The coding agents integration writes to agents' settings only once
// someone turned it on in Nexu: not for a value saved before anything used it.
//
//   NEXU_HOME=<a temp dir> NEXU_AGENT_HOME=<a temp dir> NEXU_NO_DAEMON=1 nsh test tests/agent-integration.test.tsx

import { expect, open, test } from "nsh/test";

const KEY = "nexu.settings.v1";

// What is on disk: Rex installed the skill for one agent, so the install is
// partial.
async function start(saved: Record<string, unknown>) {
  const asked: string[] = [];
  const app = await open("../App.tsx", {
    width: 1200,
    height: 720,
    platform: "macos",
    storage: { [KEY]: JSON.stringify({ onboarded: true, ...saved }) },
    modules: {
      "nex-native": {
        "Nex.agentIntegration": (action: string) => {
          asked.push(action);
          return { installed: false, partly: true, changed: [], error: null, incompatible: [] };
        },
      },
    },
  });
  await app.waitFor("id:toolbar-palette", { timeout: 20000 });
  await app.wait(800);
  return { app, asked };
}

test("a value saved before revision 9 is no one's choice: nothing is set up", async () => {
  const { app, asked } = await start({ revision: 8, agentIntegration: true });
  expect(asked).not.toContain("setup");
  expect(asked).not.toContain("status");
  app.dispose();
});

test("turned on in Nexu, a partial install is completed at launch after one status", async () => {
  const { app, asked } = await start({ revision: 9, agentIntegration: true });
  await app.waitUntil(() => asked.includes("setup"), { timeout: 5000 });
  expect(asked.filter((a) => a === "status").length).toBe(1);
  app.dispose();
});

test("never turned on, nothing is set up or read", async () => {
  const { app, asked } = await start({ revision: 9 });
  expect(asked).not.toContain("setup");
  expect(asked).not.toContain("status");
  app.dispose();
});

test("Settings ▸ Plugins shows Coding Agents and turns installation on and off", async () => {
  let installed = false;
  const asked: string[] = [];
  const app = await open("../App.tsx", {
    width: 1200,
    height: 720,
    platform: "macos",
    storage: { [KEY]: JSON.stringify({ onboarded: true, revision: 9 }) },
    modules: {
      "nex-native": {
        "Nex.agentIntegration": (action: string) => {
          asked.push(action);
          if (action === "setup") installed = true;
          if (action === "remove") installed = false;
          return { installed, partly: installed, changed: [], error: null };
        },
      },
    },
  });
  await app.waitFor("id:toolbar-palette", { timeout: 20000 });
  await app.keyboard.press("cmd+,");
  await app.waitFor("id:settings-nav-plugins");
  await app.press("id:settings-nav-plugins");
  await app.waitFor("id:page-plugins");
  await app.waitFor("text:Coding Agents");
  expect(app.shows("id:agent-integration")).toBe(true);
  await app.press("role:switch[Integrate with available agents]");
  await app.waitUntil(() => JSON.parse(app.storage()[KEY] ?? "{}").agentIntegration === true, { timeout: 5000 });
  expect(asked).toContain("setup");
  await app.press("role:switch[Integrate with available agents]");
  await app.waitUntil(() => JSON.parse(app.storage()[KEY] ?? "{}").agentIntegration === false, { timeout: 5000 });
  expect(asked).toContain("remove");
  app.dispose();
}, 40000);

test("a Rex install on disk does not force the switch on", async () => {
  const asked: string[] = [];
  const app = await open("../App.tsx", {
    width: 1200,
    height: 720,
    platform: "macos",
    storage: { [KEY]: JSON.stringify({ onboarded: true, revision: 9 }) },
    modules: {
      "nex-native": {
        "Nex.agentIntegration": (action: string) => {
          asked.push(action);
          return { installed: true, partly: true, changed: [], error: null, incompatible: [] };
        },
      },
    },
  });
  await app.waitFor("id:toolbar-palette", { timeout: 20000 });
  await app.keyboard.press("cmd+,");
  await app.waitFor("id:settings-nav-plugins");
  await app.press("id:settings-nav-plugins");
  await app.waitFor("id:page-plugins");
  expect(app.accessibility("id:agent-integration-switch")?.checked).toBe("false");
  await app.press("id:agent-integration-switch");
  await app.waitUntil(() => asked.includes("setup"), { timeout: 5000 });
  expect(asked).not.toContain("remove");
  await app.waitUntil(() => JSON.parse(app.storage()[KEY] ?? "{}").agentIntegration === true, { timeout: 5000 });
  expect(app.accessibility("id:agent-integration-switch")?.checked).toBe("true");
  app.dispose();
}, 40000);

test("a partly failed setup stays on so it can be turned off, and reports incompatible hooks", async () => {
  const asked: string[] = [];
  let setup = false;
  const app = await open("../App.tsx", {
    width: 1200,
    height: 720,
    platform: "macos",
    storage: { [KEY]: JSON.stringify({ onboarded: true, revision: 9 }) },
    modules: {
      "nex-native": {
        "Nex.agentIntegration": (action: string) => {
          asked.push(action);
          if (action === "setup") {
            setup = true;
            return {
              installed: false,
              partly: true,
              changed: ["installed the skill"],
              error: "could not write hooks.json",
              incompatible: ["Claude Code"],
            };
          }
          if (action === "remove") setup = false;
          return { installed: setup, partly: setup, changed: [], error: null, incompatible: [] };
        },
      },
    },
  });
  await app.waitFor("id:toolbar-palette", { timeout: 20000 });
  await app.keyboard.press("cmd+,");
  await app.waitFor("id:settings-nav-plugins");
  await app.press("id:settings-nav-plugins");
  await app.waitFor("id:page-plugins");
  await app.press("id:agent-integration-switch");
  await app.waitUntil(() => JSON.parse(app.storage()[KEY] ?? "{}").agentIntegration === true, { timeout: 5000 });
  await app.waitFor("text:Hooks for another system are left in place: Claude Code.");
  expect(app.accessibility("id:agent-integration-switch")?.checked).toBe("true");
  await app.press("id:agent-integration-switch");
  await app.waitUntil(() => asked.includes("remove"), { timeout: 5000 });
  await app.waitUntil(() => JSON.parse(app.storage()[KEY] ?? "{}").agentIntegration === false, { timeout: 5000 });
  expect(app.accessibility("id:agent-integration-switch")?.checked).toBe("false");
  app.dispose();
}, 40000);
