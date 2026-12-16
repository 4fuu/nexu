# Changelog

## Unreleased

- Shortcuts work on Windows: it starts on the Default keymap (Ctrl+Shift+…), as Windows keeps most Super keys for
  itself; Omarchy's keys now come on top of Default's instead of replacing them. The palette, switcher, activity,
  find bar and dialogs take their keys even while a terminal has the keyboard.
- Glass on Windows: the window sits on Acrylic, the desktop blurred through the toolbar and around the panes; the
  panes keep most of their colour, so what is behind glows through without blotching the text. Settings opens on
  Mica Alt.
- Popovers and dialogs are frosted in both styles, with softer layered shadows and a lighter scrim; dialog buttons
  follow Rex (white on the blue default, red on dark red to close), and the palette's and switcher's search sits in
  the panel's header.
- The Command Palette scrolls only when the selection reaches its edge, one row at a time.
- Settings opens over the middle of the main window, kept on the screen.
- Terminal text: 14 pt by default (13 on macOS) with a roomier 1.25 line. Meslo LG S (Menlo's open take, Apache 2.0)
  ships with Nex and is the default on macOS; Windows keeps Cascadia Mono until NSH's canvas draws bundled fonts
  there (#5661, after 0.9.0).
- Dialogs: the message, then a footer bar with a quiet Cancel (Esc, the default) and the action that ends something
  in solid red; the terminals recede behind them. Popovers, toasts and dialogs no longer blur what is behind them
  off macOS, which left a ghost of their own text on Windows.
- The toolbar's + and ⌄ are one split button.
- Input methods: letters an input method commits as it is switched off are typed at once, not held back and sent
  with the next commit.
- Windows: shells run in the current ConPTY, shipped beside Nex.exe, so Nushell no longer scrolls the screen a line
  per key typed (Windows' own ConPTY misplaces its prompt around the OSC 133 marks).
- Terminal bold is semibold, so bold text no longer smudges; character spacing now moves each character to its cell
  (before, text drifted off the grid, past table borders).
- The session sidebar: every session down the window's left edge, shown by default (Toggle Sidebar, the toolbar's
  stack button), with its tabs, where it is and a status dot; the Session Switcher stays on Ctrl+Shift+K.
- Sessions survive the app's restarts: releases ship nexd beside Nex, and development builds start the one built in
  crates/nexd. The window opens where it was left.
- Omarchy keys on Windows: Super shortcuts (Super+Enter, Super+W, Super+arrows, Super+1…9…) work while Nex is in
  front, taken from the shell with a keyboard hook; Win+Space stays the input method's. The Omarchy keymap follows
  Omarchy's current bindings (Super+Q, Super+O, Super+L, Super+C/V, Super+0, Super+Ctrl/Alt+F).
- Wheel scrolling follows the system's direction (it was reversed on Windows).
- Updates work: releases publish the updater's manifest, signed (nsh.json's updater.publicKey).
- Windows: the window draws its own minimize, maximize and close buttons (Snap Layouts kept), at the toolbar's end
  or in the top-right pane's header with the sidebar open.
- The focused pane stands out on the theme's own ground, the others a step toward the text colour; the focused pane
  keeps its header when headers show on hover.
- Settings opens at Rex's size, 740 × 570.
- Fixed: a first launch could start two sessions.
- Windows: choose the default shell (Settings ▸ Terminal, Choose Default Shell…) and open a tab with any installed
  shell (New Tab with Shell…, or the ⌄ beside + in the toolbar): PowerShell 7, Windows PowerShell, Nushell,
  Command Prompt. macOS and Linux start the login shell.

## 0.1.0

The first release of Nex, an open-source clone of Rex, the terminal.

- Sessions, tabs and splits that keep running when the window closes.
- Ghostty's terminal engine (libghostty-vt): true color, the Kitty keyboard protocol, mouse reporting, hyperlinks,
  prompt marks and the working directory.
- Command Palette, Session Switcher, Find, and the Activity popover for programs and coding agents (OSC 7501).
- Themes: Rex's Merino Light and Dark, built-in themes, a theme editor, Ghostty and iTerm2 theme import, and the
  window tinted with the theme.
- Settings for the interface, tabs, panes, terminal (shell, font, cursor, selection), shortcuts and notifications.
- Two keymaps: Default (Rex's keys) and Omarchy (Super keys for panes and tabs).
- The shell of your choice for new panes on Windows: PowerShell, Nushell, Command Prompt.
- Windows (x86_64) and macOS (Apple silicon).
