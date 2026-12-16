# Changelog

## Unreleased

- Shortcuts work on Windows: it starts on the Default keymap (Ctrl+Shift+…), as Windows keeps most Super keys for
  itself; Omarchy's keys now come on top of Default's instead of replacing them. The palette, switcher, activity,
  find bar and dialogs take their keys even while a terminal has the keyboard.
- Glass on Windows: the window sits on Acrylic, so the desktop shows through, blurred. Settings opens on Mica Alt.
- Popovers and dialogs are frosted in both styles, with softer layered shadows and a lighter scrim; dialog buttons
  follow Rex (white on the blue default, red on dark red to close), and the palette's and switcher's search sits in
  the panel's header.
- The Command Palette scrolls only when the selection reaches its edge, one row at a time.
- Settings opens over the middle of the main window, kept on the screen.
- Terminal text: 14 pt by default (13 on macOS) with a roomier 1.25 line; SF Mono first on macOS.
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
