<img src="assets/icon/icon.png" alt="" width="96">

# Nexu

English · [简体中文](README.zh-CN.md)

Nexu is a terminal for Windows, macOS and Linux, forked from [Nex](https://github.com/huacnlee/nex). It groups tabs and split panes into persistent sessions and uses Ghostty's terminal engine. Nexu keeps its settings, sessions and release channel separate from Nex.

## Install Nexu

Choose one method below or [download the latest release](https://github.com/4fuu/nexu/releases/latest).

### Windows (x64 or ARM64)

If you use [Scoop](https://scoop.sh/), run these commands in PowerShell:

```powershell
scoop bucket add nexu https://github.com/4fuu/nexu
scoop install nexu
```

Scoop installs only notify you of new versions. Run `scoop update nexu` to upgrade.

Without Scoop, run the [PowerShell installer](install.ps1) instead:

```powershell
irm https://raw.githubusercontent.com/4fuu/nexu/main/install.ps1 | iex
```

### macOS (Apple silicon) and Linux (x86_64)

Run the [installer](install.sh) as your regular user:

```sh
curl -fsSL https://raw.githubusercontent.com/4fuu/nexu/main/install.sh | sh
```

## Run from source

Install [NSH](https://nsh.dev) 0.11.1, stable Rust and the [platform dependencies used by CI](.github/workflows/ci.yml). See [Windows development notes](CONTRIBUTING.md#commands) for ConPTY. From a desktop terminal:

```sh
git clone https://github.com/4fuu/nexu.git
cd nexu
nsh run
```

Open a tab with Ctrl+Shift+T (⌘T on macOS) and run `echo Nexu`. See Settings → Shortcuts for the active keymap, including Omarchy on Linux.

Drag tabs to reorder them in the tab bar or sidebar. To move a running tab to another session, drag it onto the session name in the sidebar or right-click it and choose **Move to Session**. Moving the last tab leaves the original session empty and ready for a new tab.

## Find plugins

**Settings → Plugins** combines the [Rex community registry](https://github.com/bedirhangull/rex-plugin-registry) and [rexplugins.dev](https://rexplugins.dev/). Each list stays available from its own cache when offline. Nexu enables **Install** only for supported plugins on your platform. Plugins can run commands as you, so install only those you trust.

## Use coding agents

In a local pane of the installed app, run `rex whoami` to identify your session, tab and pane. Nexu includes its own [rex command](crates/nexd/src/guide.md). It lets programs running as your user read other panes and send commands to them. To disable the default local control channel, set `NEXU_REX_LISTEN=none` before starting the session server.

**Settings → Plugins → Coding Agents** optionally installs skills and session hooks for Claude Code, Codex, OpenCode and Pi. This switch controls agent configuration, not access to the local channel.

## Windows Glass

Choose **Settings → Interface → Appearance → Glass**. **Window tint opacity** controls the colour wash over the whole window; **Terminal background opacity** adds the panes' own colour without changing the toolbar. While Settings is open, a preview layers both tints over a sample background.

Windows controls the Acrylic blur radius. On Windows Glass, Nexu keeps a single hairline pane edge without the extra glow over the system material. Focus the terminal window to see your desktop; Nexu paints its Glass layers solid while the window is inactive.

## Development

See the [contribution guide](CONTRIBUTING.md), [upstream sync procedure](docs/upstream-sync.md) and [release guide](docs/RELEASING.md).

## Credits and licensing

Nexu builds on Jason Lee's [Nex](https://github.com/huacnlee/nex), [Native Shell](https://nsh.dev), [Ghostty](https://ghostty.org) and [Lucide](https://lucide.dev), with notification sounds from [earshot](https://github.com/Leonxlnx/earshot). The design follows [Rex](https://www.superlogical.com/rex). Nexu is independent of Nex and Superlogical.

Upstream Nex code is under the [MIT license](LICENSE). Modifications and additions in this fork are under the [MIT + NO CLAUDE license](LICENSE-MITNC). See [third-party notices](THIRD_PARTY_NOTICES.md). The built-in Rex theme palettes and `--super-*` design token definitions are Copyright © Superlogical.
