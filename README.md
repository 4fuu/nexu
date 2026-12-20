<img src="assets/icon/icon.png" alt="" width="96">

# Nexu

English · [简体中文](README.zh-CN.md)

Nexu is a terminal for Windows, macOS and Linux, forked from [Nex](https://github.com/huacnlee/nex). It groups tabs and split panes into persistent sessions and uses Ghostty's terminal engine. Nexu keeps its settings, sessions and release channel separate from Nex.

## Try Nexu

Check [Nexu releases](https://github.com/4fuu/nexu/releases) for packages. Until the first release, build from source. The upstream installers install Nex.

Install [NSH](https://nsh.dev) 0.10, stable Rust and the [platform dependencies used by CI](.github/workflows/ci.yml). See [Windows development notes](CONTRIBUTING.md#commands) for ConPTY. From a desktop terminal:

```sh
git clone https://github.com/4fuu/nexu.git
cd nexu
nsh run
```

Open a tab with Ctrl+Shift+T (⌘T on macOS) and run `echo Nexu`. See Settings → Shortcuts for the active keymap, including Omarchy on Linux.

## Windows Glass

Choose **Settings → Interface → Appearance → Glass**. **Window tint opacity** controls the colour wash over the whole window; **Terminal background opacity** adds the panes' own colour without changing the toolbar. While Settings is open, a preview layers both tints over a sample background.

Windows controls the Acrylic blur radius. On Windows Glass, Nexu keeps a single hairline pane edge without the extra glow over the system material. Focus the terminal window to see your desktop; Nexu paints its Glass layers solid while the window is inactive.

## Development

See the [contribution guide](CONTRIBUTING.md), [upstream sync procedure](docs/upstream-sync.md) and [release guide](docs/RELEASING.md).

## Credits and licensing

Nexu builds on Jason Lee's [Nex](https://github.com/huacnlee/nex), [Native Shell](https://nsh.dev), [Ghostty](https://ghostty.org) and [Lucide](https://lucide.dev). The design follows [Rex](https://www.superlogical.com/rex). Nexu is independent of Nex and Superlogical.

See the [MIT license](LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md). The built-in Rex theme palettes and `--super-*` design token definitions are Copyright © Superlogical.
