# Nex

**Nex is an open-source clone of [Rex](https://www.superlogical.com/rex)**, the terminal multiplexer from
Superlogical, built on [NSH](https://nsh.dev). It reproduces Rex's capabilities and design: a server owns sessions, tabs,
split layouts and terminals; the app attaches to it and draws Rex's interface; closing the app leaves programs running.
Terminal emulation is Ghostty's (libghostty-vt), on both sides.

Nex is an independent project. It is not affiliated with, endorsed by or supported by Superlogical or the Rex authors,
and it does not speak Rex's own protocol: it has a server of its own.

**Nex 是 [Rex](https://www.superlogical.com/rex) 的开源克隆版本。** Rex 是 Superlogical 出品的终端复用器，Nex 基于
[NSH](https://nsh.dev) 实现，完整还原 Rex 的能力与设计：服务端持有会话、标签页、分屏布局和终端，应用连接上去并绘制
Rex 的界面，关闭应用后程序继续运行。终端模拟在服务端和客户端都使用 Ghostty 的 libghostty-vt。

Nex 是独立项目，与 Superlogical 及 Rex 作者无任何关联，未获其认可或支持；它不使用 Rex 自身的协议，而是自带服务端。

```text
App.tsx                 the app root: window, shortcuts, overlays
src/ui/                 the design system: tokens, icons, buttons, controls, forms, popover chrome, marks, dialogs
src/rex/                the server's model and typed requests (TSX side)
src/state/              settings, themes, commands (every action and its shortcut), closing rules, notices
src/workspace/          toolbar (session pill, tabs), panes placed from the server's layout, titles
src/overlays/           command palette (and its pages), session switcher, activity, find bar, notices
src/settings/           the Settings window and its pages
ext/rex-nsh-native/     the app's Rust (nshm): the connection, and RexTerminal, the libghostty terminal view
crates/rex-core/        protocol, libghostty emulator wrapper, split layouts, the server, the client
crates/rexd/            the server binary
docs/design/            Rex's design, measured from its screenshots
docs/DESIGN.md          this app's design system and motion inventory
```

## How it works

- **Server** (`rex-core::server`, run by `rexd` or inside the app when no `rexd` is installed). Each pane is a program in a
  pseudo-terminal (ConPTY on Windows) with an emulator thread owning its libghostty terminal: it answers the program's
  queries, records title, directory (OSC 7), prompts (OSC 133), notifications (OSC 9/777), progress (OSC 9;4) and
  Rex activity (OSC 7501), and streams output to subscribed clients. Attaching sends a libghostty snapshot (both
  screens, scrollback, modes, even a half-parsed sequence) ordered before the live stream, so a client sees every byte
  once. Sizes follow the client that owns the terminal (the last to type).
- **Client** (`ext/rex-nsh-native`). Output is fed to a client-side libghostty terminal on the engine thread; at most
  once per display frame libghostty's render state says which rows changed, and only those rows' canvases are drawn
  again. Text is placed by cell (wide characters and fallback glyphs never drift), box drawing and block elements are
  drawn as shapes. Keys and mouse are encoded by libghostty (legacy or Kitty keyboard protocol, every mouse format);
  selection uses its gestures, search its incremental search. Terminal bytes never reach JavaScript.
- **UI** (TSX). The toolbar, tabs, panes, palette, switcher, activity, find, notices and Settings follow Rex's
  measured design through `src/ui`.

## Commands

```sh
nsh check                    # cargo check + TypeScript
nsh run                      # the app (Win32 on Windows)
REX_NSH_HOME=$TMP/rex REX_NO_DAEMON=1 nsh test     # headless behavior tests, isolated from your own server
nsh test tests/visual.test.tsx --target windows   # screenshots of the real window
cd crates/rexd && cargo build --release            # the server; put rexd beside the app or on PATH
rexd --status | --stop
```

On Windows MSVC, libghostty-vt's prebuilt library links with `rust-lld` (`.cargo/config.toml`).

Shortcuts follow Rex on macOS (⌘); on Windows and Linux ⌘ becomes Ctrl+Shift (Ctrl+Shift+P palette, Ctrl+Shift+K
sessions, Ctrl+Shift+T tab, Ctrl+Shift+D / E split, Ctrl+Shift+W close, Ctrl+Shift+F find), so Ctrl with a letter always
reaches the program. Every command is in the Command Palette and rebindable in Settings ▸ Shortcuts.
