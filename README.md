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

Choose **Settings → Interface → Appearance → Glass**. Under **Acrylic**, lower **Window tint opacity** to see more of the desktop or raise **Terminal background opacity** to improve contrast without changing the toolbar. **Reset opacity** restores only these two sliders.

The preview uses a sample background. Focus the terminal to see the effect over your desktop. Windows controls the blur radius.

## Development

See the [contribution guide](CONTRIBUTING.md), [upstream sync procedure](docs/upstream-sync.md) and [release guide](docs/RELEASING.md).

## Credits and licensing

Nexu builds on Jason Lee's [Nex](https://github.com/huacnlee/nex), [Native Shell](https://nsh.dev), [Ghostty](https://ghostty.org) and [Lucide](https://lucide.dev). The design follows [Rex](https://www.superlogical.com/rex). Nexu is independent of Nex and Superlogical.

See the [MIT license](LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md). The built-in Rex theme palettes and `--super-*` design token definitions are Copyright © Superlogical.
