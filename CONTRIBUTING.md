# Contributing to Nexu

Nexu is a TSX app on [NSH](https://nsh.dev) with a Rust session server and a libghostty terminal view. Internal crate and module names retain the `nex` prefix to simplify [syncing with Nex](docs/upstream-sync.md).

## Design references

Use the [Rex](https://www.superlogical.com/rex) screenshots and specs in `docs/design` as the baseline. For Nexu-specific changes such as Windows Glass controls, explain the platform need and show how the change fits the existing interface.

## Layout

```text
App.tsx                 the app root: windows, shortcuts, overlays
src/ui/                 the design system: tokens, icons, buttons, controls, forms, popover chrome, marks, dialogs
src/nex/                the session server's model and typed requests (TSX side)
src/state/              settings, themes, commands (every action and its shortcut), closing rules, notices
src/workspace/          toolbar (session pill, tabs), panes placed from the layout, titles
src/overlays/           command palette and its pages, session switcher, activity, find bar, notices
src/settings/           the Settings window and its pages, the theme editor
src/onboarding/         first-run onboarding
src/diagnostics/        the Diagnostics window (Developer mode): the terminal traffic trace
ext/nex-native/         the app's Rust (nshm): the connection, NexTerminal (the libghostty terminal view), stats
crates/nex-core/        protocol, libghostty emulator wrapper, split layouts, the session server, the client
crates/nexd/            the session server as its own process
website/                the website, and the address the installers are served from
docs/design/            Rex's design, measured from its screenshots
docs/DESIGN.md          the design system and motion inventory
docs/performance.md     benchmarks and how to rerun them
```

## How it works

- **Session server** (`nex-core::server`). It runs inside the app, or as `nexud` when installed, so programs outlive
  the window. Each pane is a program in a pseudo-terminal (ConPTY on Windows) with an emulator thread owning its
  libghostty terminal: it answers the program's queries, records title, directory (OSC 7), prompts (OSC 133),
  notifications (OSC 9/777), progress (OSC 9;4) and activity (OSC 7501), and streams output to the app. Attaching
  sends a libghostty snapshot ordered before the live stream, so every byte arrives once.
- **Terminal view** (`ext/nex-native`). Output feeds a libghostty terminal on the engine thread; at most once per
  display frame its render state says which rows changed, and only those rows' canvases are drawn again. Text is
  placed by cell; box drawing is drawn as shapes. Keys, mouse and paste are encoded by libghostty; selection uses
  its gestures and search its incremental search. Terminal bytes never reach JavaScript.
- **Interface** (TSX). Built only from `src/ui` and the theme tokens in `theme.json`; see `docs/DESIGN.md`.

## Commands

```sh
nsh check                    # cargo check + TypeScript
nsh run                      # the app (Win32 on Windows)
scripts/demo.sh              # demo mode for recording (scripts/demo.ps1 on Windows), see below
NEXU_HOME="$(mktemp -d)" NEXU_NO_DAEMON=1 nsh test  # headless tests in a separate session directory
nsh test tests/visual.test.tsx --target windows   # screenshots of the real window
cargo test --manifest-path crates/nex-core/Cargo.toml
cargo test --manifest-path ext/nex-native/Cargo.toml
cargo build --release --manifest-path crates/nexd/Cargo.toml  # put nexud beside the app
```

Demo mode (`scripts/demo.sh`, `scripts/demo.ps1`) builds `crates/nex-demo` and starts Nexu with `NEXU_DEMO` naming it,
on a throwaway `NEXU_HOME` and server: three sessions of scripted work around NSH (an agent working on it beside an
introduction to it and its example app hot reloading, packaging for six platforms, git), an agent waiting for a
permission (Enter answers it), a deploy. Nothing of your own sessions, paths or host name shows.

Environment: `NEXU_HOME` (where the server writes its endpoint), `NEXU_NO_DAEMON` (never start `nexud`), `NEXU_SHELL` (the shell new panes start), `NEXU_SERVER_BIN` (where `nexud` is), `NEXU_REX_LISTEN` (Rex control endpoints), `NEXU_REX_ALLOW_ANONYMOUS` (allow non-loopback TCP Rex listeners).

By default, a local `nexud` publishes a private Rex control endpoint for the current user: a Unix socket or a Windows named pipe. `nexud --status` lists the endpoints. Use `NEXU_REX_LISTEN=none` to disable the default, or `--rex-listen` to select `unix://PATH`, `npipe://NAME` or `HOST:PORT`. TCP provides no user authentication, even on loopback. Non-loopback TCP requires `--rex-allow-anonymous`.

When testing agent setup or removal, point `NEXU_AGENT_HOME` at a disposable user directory. `NEXU_HOME` alone isolates the session server, not the agent settings.

On Windows MSVC, libghostty-vt's prebuilt library links with `rust-lld` (`.cargo/config.toml`); no Zig is needed.

On Windows, Nexu runs shells through the current ConPTY (Microsoft's `conpty.dll` and `OpenConsole.exe`), not the one
Windows ships, which mangles a prompt's OSC 133 marks (Nushell then scrolls the screen a line per key typed).
`scripts/fetch-conpty.sh <dir>` puts it beside a program: the release does it for `Nexu.exe`; do it once for the
development host (`.nsh/rust/target/debug`) and beside `nexud.exe` when you install it.

## Releases

Follow the [Nexu release guide](docs/RELEASING.md) for versioning, package checks and updater signing. Never reuse Nex's update configuration.

## Website

In `website/`, use [Bun](https://bun.sh) to run `bun install`, then `bun run dev`, `bun run build` and `bun run test`. The Website workflow checks changes automatically. Only a manual run from `main` can publish the site and installers.

## Rules

- Build interfaces from `src/ui`; a missing look becomes a `ui` variant first. File names in `src/ui` are lowercase.
- Colours come from theme tokens; never raw hex in presentation code (a theme's own colours are data).
- Show only what works: no controls that do nothing.
- Every action is a command in `src/state/commands.ts`, with a shortcut where Rex has one, and in the palette.
- Don't copy code from other Rex clients; Rex's screenshots and the specs in `docs/design` are the reference.

## Pull requests

Every change goes through a topic branch and a pull request, releases and CI fixes included. Never push to `main`
directly or bypass the required checks.

Submit **one pull request that does one thing**: it is easier to review and faster to merge. A refactor needed to
fix a fault at its root is part of that one thing (reproduce the defect, trace the faulty state to its origin,
migrate the callers and remove the paths it made obsolete); unrelated refactors, clean-up and formatting are not.
Don't paper over a fault with retries, swallowed errors or guards you can't explain.

AI-assisted contributions are welcome, including pull requests whose code was entirely generated. What matters is
that the change is needed, follows the existing patterns and the rules above, and is tested; the contributor is
responsible for the result. Before opening one:

- The problem is real and the change is necessary.
- It is tested at the layer that owns the behavior: `nsh test` for the interface (`tests/`, `App.test.tsx`),
  `cargo test` for `crates/nex-core` and `ext/nex-native`.
- A visible change has before / after screenshots of the real window (`--target windows` or `macos`), and, where it
  follows Rex's design, the screenshot in `docs/screenshots` it was measured against.
- The pull request title says what changed for someone using Nexu.

The description follows `.github/pull_request_template.md`. A change to the session server's protocol
(`crates/nex-core/src/proto.rs`) says so: new requests are appended at the end of `Request` (postcard numbers them by
position), and a running `nexud` must be restarted for the app to use them.

## Commits and pull request titles

Commit subjects and pull request titles name the area first, then say what changed as an imperative sentence:

```
<area>: <What the change does>
```

- The area is the part of Nexu the change is mostly about, in lower case: `panes`, `sidebar`, `toolbar`, `palette`,
  `settings`, `onboarding`, `keymap` (commands and shortcuts), `theme` (tokens and colours), `ui` (the design
  system in `src/ui`), `terminal` (`ext/nex-native`), `server` (`crates/nex-core`, `nexd`), `windows`, `macos`,
  `update`, `docs`, `ci`. Name one area only: when a change spans several, name the part it is mostly about.
- The sentence starts with a capital letter, uses the imperative mood, has no trailing period and fits in about 72
  characters with its area. It says what the change does for someone using Nexu, not which files moved:
  `panes: Dock a pane dragged onto another's edge`, not `panes: Update Panes.tsx`.
- No conventional prefixes (`fix:`, `feat:`, `chore:`). Pull requests are squash merged and GitHub appends their
  number: `sidebar: Resize by dragging its edge (#12)`.
- The body (optional for small changes) explains why, wrapped at 72 columns: the problem, the approach and what it
  costs.

Examples:

```
panes: Dock a pane dragged onto another's edge, or swap with its middle
sidebar: Slide open and closed, and resize by dragging its edge
keymap: Show Super in Omarchy's shortcuts whatever key stands in for it
terminal: Drag the pane when Super is held instead of selecting text
server: Add DockPane to move a pane beside another
windows: Toggle full screen with the window's own mode
```
