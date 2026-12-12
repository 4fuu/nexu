# Nex

**Nex is an open-source clone of [Rex](https://www.superlogical.com/rex)**, the terminal from Superlogical, built on
[NSH](https://nsh.dev) with Ghostty's terminal engine (libghostty-vt). It brings Rex's design and how it works to an
open-source terminal: sessions, tabs and splits that keep running when the window closes, a keyboard-first command
palette, and a calm, compact interface.

**Nex 是 [Rex](https://www.superlogical.com/rex) 的开源克隆版本。** Rex 是 Superlogical 出品的终端；Nex 基于
[NSH](https://nsh.dev) 与 Ghostty 的终端引擎（libghostty-vt）实现，把 Rex 的设计和使用方式带到开源终端里：会话、标签页、
分屏在关闭窗口后继续运行，键盘优先的命令面板，以及安静、紧凑的界面。

> Nex is an independent project, not affiliated with, endorsed by or supported by Superlogical or the Rex authors.
> Nex 是独立项目，与 Superlogical 及 Rex 作者无任何关联，未获其认可或支持。

## Features

- **Sessions, tabs and splits.** A session holds tabs; a tab holds panes split right, left, down, up or best fit.
  Resize by dragging, balance, zoom a pane, swap panes, move a pane to another tab. Programs keep running when you
  close the window.
- **Ghostty's terminal.** libghostty-vt emulation: true color, wide and combining characters, the alternate screen,
  bracketed paste, mouse reporting, the Kitty keyboard protocol, synchronized output, hyperlinks (OSC 8), shell
  prompt marks (OSC 133), working directory (OSC 7).
- **Fast rendering.** Only the rows that changed are drawn again, once per frame however much output arrives; box
  drawing and block elements are drawn as shapes so lines join perfectly.
- **Command Palette.** Every action, found by name or abbreviation (`splr` → Split Pane Right), with its shortcut;
  plus Rename Tab, Rename Session, Go to Directory, Insert Path, Change Theme and Move Pane to Tab pages.
- **Session Switcher.** Filter, switch, or create a session by typing its name.
- **Find.** Search the screen and scrollback with every match highlighted.
- **Selection and links.** Word, line and block selection, copy on select, Ctrl/⌘-click links.
- **Activity.** Programs and coding agents report working, blocked, error and done (OSC 7501), progress (OSC 9;4) and
  notifications (OSC 9 / 777): marks on tabs and pane headers, an Activity popover, in-app and system notifications.
- **Themes.** Rex's Merino Light and Dark and a set of built-in themes, a theme editor, import of Ghostty and iTerm2
  theme files, and the window tinted by the theme.
- **Settings.** Interface (color scheme, pane style, headers, animation, closing), tabs, panes (padding, fading,
  focus follows mouse), terminal (font, size, line height, cursor, contrast, links), shortcuts (record your own),
  notifications.
- **Keyboard first.** Rex's shortcuts on macOS (⌘); on Windows and Linux ⌘ becomes Ctrl+Shift, so Ctrl with a letter
  always reaches your programs. Every shortcut can be changed.
- **Safe closing.** Closing a pane, tab or session says what will end and defaults to keeping it running.

## 功能

- **会话、标签页与分屏。** 会话包含标签页，标签页可向右、左、下、上或自动分屏；拖动调整大小、平均分配、放大单个
  面板、交换面板、移动到其他标签页。关闭窗口后程序继续运行。
- **Ghostty 终端。** 基于 libghostty-vt：真彩色、宽字符与组合字符、备用屏幕、括号粘贴、鼠标上报、Kitty 键盘协议、
  同步输出、超链接（OSC 8）、提示符标记（OSC 133）、工作目录（OSC 7）。
- **高速渲染。** 每帧只重绘有变化的行；制表符与方块字符以图形绘制，线条无缝衔接。
- **命令面板。** 按名称或缩写查找所有操作（`splr` → Split Pane Right），显示快捷键；并提供重命名标签页/会话、
  跳转目录、插入路径、切换主题、移动面板等子页面。
- **会话切换器。** 输入即可过滤、切换或新建会话。
- **查找。** 搜索屏幕与回滚缓冲区，高亮所有匹配。
- **选择与链接。** 按词、按行、矩形选择，选中即复制，Ctrl/⌘ 点击打开链接。
- **活动状态。** 程序与编码代理可上报工作中、等待中、出错、完成（OSC 7501）、进度（OSC 9;4）和通知（OSC 9 / 777），
  显示在标签页与面板标题上，并提供活动弹窗、应用内与系统通知。
- **主题。** Rex 的 Merino Light / Dark 与多款内置主题，主题编辑器，导入 Ghostty 与 iTerm2 主题文件，窗口随主题着色。
- **设置。** 界面（配色、面板样式、标题栏、动画、关闭确认）、标签页、面板（内边距、淡化、焦点跟随鼠标）、
  终端（字体、字号、行高、光标、对比度、链接）、快捷键（可自行录制）、通知。
- **键盘优先。** macOS 上沿用 Rex 的 ⌘ 快捷键；Windows 与 Linux 上 ⌘ 对应 Ctrl+Shift，Ctrl+字母始终交给终端程序。
  所有快捷键均可修改。
- **安全关闭。** 关闭面板、标签页或会话前会说明将结束什么，并默认保持运行。

## Shortcuts / 快捷键

| Action | macOS | Windows / Linux |
|---|---|---|
| Command Palette | ⇧⌘P | Ctrl+Shift+P |
| Change Session | ⌘K | Ctrl+Shift+K |
| New Tab | ⌘T | Ctrl+Shift+T |
| Split Right / Down | ⌘D / ⇧⌘D | Ctrl+Shift+D / Ctrl+Shift+E |
| Zoom Pane | ⇧⌘↩ | Ctrl+Shift+Z |
| Close Pane | ⌘W | Ctrl+Shift+W |
| Find | ⌘F | Ctrl+Shift+F |
| Copy / Paste | ⌘C / ⌘V | Ctrl+Shift+C / Ctrl+Shift+V |
| Settings | ⌘, | Ctrl+, |

## Building / 构建

See [CONTRIBUTING.md](CONTRIBUTING.md). / 开发与构建说明见 [CONTRIBUTING.md](CONTRIBUTING.md)。
