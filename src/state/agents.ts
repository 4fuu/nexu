// Settings ▸ Plugins ▸ Coding Agents (Rex's Settings ▸ Integrations): the
// rex skill and session hooks that teach Claude Code, Codex, OpenCode and Pi
// to use Nexu's `rex` command. The switch shows whether Nexu was asked to
// integrate (`agentIntegration`, off by default), not whether some install
// happens to exist on disk: a Rex install or a partly failed setup must not
// force it on or off. Turning it on installs, off removes only what Nexu
// wrote for this system and nobody edited. At launch an enabled install only
// gets what it lacks (an agent installed since, say).

import { signal } from "nsh";
import { Nex } from "nex-native";
import { demoMode } from "./demo";
import { setSetting, settings } from "./settings";
import { showToast } from "./toasts";

type Answer = { installed: boolean; partly: boolean; changed: string[]; error: string | null; incompatible?: string[] };

/** Agents with a hook that was written for another system. */
export const agentsIncompatible = signal<string[]>([]);

async function ask(action: "status" | "setup" | "remove"): Promise<Answer> {
  const answer = (await Nex.agentIntegration(action)) as Answer;
  agentsIncompatible.set(answer.incompatible ?? []);
  return answer;
}

/** At launch: an enabled install gets what it lacks. */
export function startAgentIntegration(settingsLoaded: Promise<void>) {
  if (demoMode) return;
  void settingsLoaded.then(async () => {
    if (!settings().agentIntegration) return;
    const now = await ask("status");
    if (!now.installed) await ask("setup");
  });
}

export async function setAgentIntegration(on: boolean) {
  const answer = await ask(on ? "setup" : "remove");
  // Record the choice even when part of it failed, so it can be turned off
  // again to undo what did get written.
  setSetting("agentIntegration", on);
  if (answer.error) {
    showToast({ kind: "error", title: on ? "Could not set up every agent" : "Could not remove everything", body: answer.error }, 8000);
  }
}
