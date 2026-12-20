// Settings ▸ General: where Nexu's own updates stand (Rex's update card: the
// app's mark with a status badge, a title, "Last checked … ago", and the
// one action that fits: Check Now, Install, Restart to Update), and how
// updates arrive.

import { cleanup, Image, openUrl, signal, Text, View } from "nsh";
import { APP_ICONS, appIconDef } from "../state/appIcon";
import { setSetting, settings } from "../state/settings";
import {
  appVersion,
  checkForUpdates,
  hasDetachedServer,
  installedVersion,
  installUpdate,
  isScoopInstall,
  lastCheckedLabel,
  SCOOP_HINT,
  scoopAvailableText,
  updateState,
  type UpdateState,
} from "../state/updates";
import { AppMark, Button, Card, Icon, ProgressBar, Row, Section, Switch, type AppMarkBadge } from "../ui";

function badgeOf(st: UpdateState): AppMarkBadge {
  switch (st.kind) {
    case "upToDate":
    case "idle":
      return "upToDate";
    case "available":
    case "ready":
      return "available";
    case "error":
      return "error";
    case "checking":
    case "downloading":
      return "busy";
    case "scoop":
      switch (st.status) {
        case "available":
          return "available";
        case "error":
          return "error";
        case "checking":
          return "busy";
        case "upToDate":
          return "upToDate";
        default:
          return null;
      }
    case "unavailable":
      return null;
  }
}

function UpdateCard() {
  // "Last checked 3 minutes ago" moves on while the page is open.
  const now = signal(Date.now());
  const tick = setInterval(() => now.set(Date.now()), 30_000);
  cleanup(() => clearInterval(tick));

  const st = updateState;
  const title = () => {
    const s = st();
    switch (s.kind) {
      case "unavailable":
        return `Nexu ${appVersion()}`;
      case "scoop":
        return "Updates are managed by Scoop";
      case "checking":
        return "Checking for updates…";
      case "available":
        return `Nexu ${s.update.version} is available`;
      case "downloading":
        return `Downloading Nexu ${s.update.version}…`;
      case "ready":
        return `Nexu ${s.update.version} is ready`;
      case "error":
        return "Couldn't check for updates";
      default:
        return "Nexu is up to date";
    }
  };
  const subtitle = () => {
    const s = st();
    switch (s.kind) {
      case "unavailable":
        return "This build has no update source configured.";
      case "scoop":
        switch (s.status) {
          case "available":
            return scoopAvailableText(s.version);
          case "checking":
            return "Checking for updates…";
          case "error":
            return s.message;
          default:
            return SCOOP_HINT;
        }
      case "available":
        return s.update.notes?.split("\n").find((l) => l.trim())?.replace(/^#+\s*/, "") ?? `You have ${installedVersion() ?? appVersion()}.`;
      case "ready":
        if (!hasDetachedServer()) return "Restarting may end running sessions. Save your work first.";
        return s.onQuit ? "Installs when Nexu quits." : "Restart to install it.";
      case "error":
        return s.message;
      case "downloading":
        return s.progress != null ? `${Math.round(s.progress * 100)}%` : "Starting…";
      default:
        return lastCheckedLabel(now());
    }
  };
  const action = () => {
    const s = st();
    if (s.kind === "ready") return <Button testID="update-restart" variant="primary" label="Restart to Update" onPress={() => void installUpdate()} />;
    if (s.kind === "available" && s.update.canInstall) return <Button testID="update-install" variant="primary" label="Install Update" onPress={() => void installUpdate()} />;
    if (s.kind === "available") return <Button testID="update-download" variant="primary" label="Download" onPress={() => void installUpdate()} />;
    if (s.kind === "downloading") return null;
    return (
      <Button
        testID="update-check"
        label={s.kind === "error" || (s.kind === "scoop" && s.status === "error") ? "Try Again" : "Check Now"}
        disabled={s.kind === "checking" || s.kind === "unavailable" || (s.kind === "scoop" && s.status === "checking")}
        onPress={() => void checkForUpdates()}
      />
    );
  };

  return (
    <View class="flex-row items-center gap-3 py-3" testID="update-card">
      <AppMark badge={badgeOf(st())} />
      <View class="flex-1 gap-0.5">
        <Text role="header" class="text-[13px] font-semibold text-foreground">
          {title()}
        </Text>
        <Text class="text-[11px] text-fg-muted line-clamp-2">{subtitle()}</Text>
        {st().kind === "downloading" ? (
          <ProgressBar class="mt-1 max-w-[220px]" value={Math.round(((st() as { progress: number | null }).progress ?? 0) * 100)} />
        ) : null}
      </View>
      {action()}
    </View>
  );
}

export function GeneralPage() {
  const s = settings;
  const updatesDisabled = () => isScoopInstall() || updateState().kind === "unavailable";
  const installDisabled = () => updatesDisabled() || !s().autoDownloadUpdates || !hasDetachedServer();
  return (
    <View testID="page-general">
      <Section>
        <Card>
          <UpdateCard />
          <Row
            label="Download updates automatically"
            description="Downloads new versions in the background."
            disabled={updatesDisabled()}
            control={
              <Switch
                testID="auto-download-updates"
                label="Download updates automatically"
                checked={!updatesDisabled() && s().autoDownloadUpdates}
                disabled={updatesDisabled()}
                onChange={(v) => setSetting("autoDownloadUpdates", v)}
              />
            }
          />
          <Row
            label="Install updates when Nexu quits"
            description="Requires a separate session server."
            disabled={installDisabled()}
            control={
              <Switch
                testID="auto-install-updates"
                label="Install updates when Nexu quits"
                checked={!installDisabled() && s().autoInstallUpdates}
                disabled={installDisabled()}
                onChange={(v) => setSetting("autoInstallUpdates", v)}
              />
            }
          />
        </Card>
      </Section>
      <Section title="App Icon" footnote="The icon in the taskbar, the Dock and here.">
        <Card>
          <AppIconPicker />
        </Card>
      </Section>
      {/* About Nexu: where it lives, what it is built on, and its upstream credit. */}
      <Section title="About" footnote="Nexu is open source, based on Nex by Jason Lee, built with NSH and Ghostty's terminal engine inside.">
        <Card>
          <LinkRow first label="GitHub" value="4fuu/nexu" url="https://github.com/4fuu/nexu" testID="about-github" />
          <LinkRow label="NSH" value="nsh.dev" url="https://nsh.dev" testID="about-nsh" />
        </Card>
      </Section>
    </View>
  );
}

/** The icons to pick from, in a grid: the chosen one ringed. */
function AppIconPicker() {
  return (
    <View class="flex-row flex-wrap gap-2 py-3 justify-center" role="radiogroup" testID="app-icon-picker">
      {APP_ICONS.map((def) => {
        const chosen = () => appIconDef().id === def.id;
        return (
          <View
            testID={`app-icon-${def.id}`}
            role="radio"
            accessibilityLabel={def.label}
            accessibilityState={{ checked: chosen() }}
            class={`p-[3px] rounded-[16px] border-2 ${chosen() ? "border-ring" : "border-transparent hover:bg-panel-hover"}`}
            onPress={() => setSetting("appIcon", def.id)}
          >
            <Image src={def.image} accessibilityLabel={def.label} style={{ width: 64, height: 64 }} />
          </View>
        );
      })}
    </View>
  );
}

/** A row that opens `url` in the browser: its label, then where it goes. */
function LinkRow(props: { label: string; value: string; url: string; first?: boolean; testID?: string }) {
  return (
    <Row
      testID={props.testID}
      first={props.first}
      label={props.label}
      onPress={() => openUrl(props.url)}
      control={
        <View class="flex-row items-center gap-1.5">
          <Text class="text-[13px] text-fg-muted">{props.value}</Text>
          <Icon name="externalLink" size={12} tone="fg-placeholder" />
        </View>
      }
    />
  );
}
