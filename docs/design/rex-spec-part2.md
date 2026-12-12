# Rex Beta design spec, part 2 (screenshots 071–137)

Source: Rex Beta 0.1.0 (1932), Bleeding Edge channel; Rex Server 0.1.0-preview.15; captured 2026-11-10 on macOS (Tahoe-era chrome). Dark color scheme, default theme "Merino Dark", Interface Style "Classic", Toolbar Layout "Above", Pane Style "Comfortable".

## Conventions used in this document

- **Scale: the screenshots are 1x, so 1 screenshot pixel = 1 pt.** Evidence: traffic lights are about 12 px in diameter, menu rows are 24 px apart, and the main window measures 1302×760 px. 135 is the same window captured without its shadow, at exactly 1302×760. Every size below is in points.
- Window screenshots include the macOS drop shadow. The window frame starts at about (56, 38) in the 1414×872 captures, so subtract that offset to get coordinates relative to the window.
- Hex values were sampled from the PNGs. Menus use macOS vibrancy/blur, so their background values depend on what sits behind them and are only approximate. Custom Rex surfaces (palette, switcher, popovers, diagnostics) are opaque, and their values are exact samples.
- Shortcut glyphs: ⌘ Command, ⇧ Shift, ⌥ Option, ⌃ Control, ↩ Return, ⇥ Tab, ←→↑↓ arrow keys (macOS draws arrow keys as filled triangles ◀ ▶ ▲ ▼ in menus), fn = Globe/fn key.
- "(disabled)" means the item is drawn in the disabled gray (about 30–35% white) and cannot be chosen in the captured state.
- Sentence/title case and the ellipsis character (…) are reproduced as shown. Items ending in "..." in this doc use the single "…" glyph in the app.

---

## 0. Shared main-window chrome (seen in 089–095, 125–134, 136–137)

The window is 1302×760 pt with a standard 10–12 pt macOS corner radius and full-size content (transparent titlebar).

### Title/tab bar (y = 0–46 within the window)
- Background `#0b0f13`, which continues into the window chrome.
- Traffic lights: centers at x ≈ 23, 46, 69 and y ≈ 23; diameter about 12; colors close `#f4504e`, minimize `#ffba0d`, zoom `#33bd00`.
- **Session pill** begins at x ≈ 89 (window-relative). It holds an icon (a stacked-tray/box glyph, outline, about 14 pt, which looks like SF Symbol `square.stack`/`archivebox`) and the session name in **13 pt semibold** (`lunar-basin`, or `Onboarding` during onboarding).
  - The pill has no background at rest. While the Session Switcher is open it gets `#1c1d20`, height about 30, with a fully rounded capsule.
  - Text at rest is `#a3a4a5`-ish (secondary) and becomes `#e1eaf1` when active.
- **Tab pills**: capsule, height about 30, radius 15, background `#2a2c30`, starting about 10 pt right of the session pill; the captured tab spans x 217–457, about 240 wide.
  - Contents: a leading 20×20 rounded-square icon tile (`#3a3d41`) holding a green `>_` terminal glyph, then the title in 13 pt regular `#e1eaf1` (`shuv@shuvbot:~`), then a trailing `×` close glyph (11 pt, `#9a9ea3`).
  - During onboarding the tab icon is the Rex mascot app icon and the title reads `Welcome, Kyle`.
- **Right-side toolbar buttons**, all borderless glyphs at about 16 pt in `#c9d1d8`:
  - **eye** (Show Activity). It is pressed in 091, shown as a 32 pt circle in `#1c2125`.
  - **⌘** (Command Palette).
  - **+** (New Tab).
  - Their centers are about 34 pt apart, and the + sits about 24 pt from the right edge.

### Pane area
- The pane sits inset about 8 pt from the window edges (x 8 → 1294, y 46 → 752).
- It has a 1 px border `#22252a`, corner radius about 10, and background `#0f1216`/`#0f1217`.
- **Pane header**, about 36 pt high:
  - Leading: a `>_` glyph (12 pt, white), then the title `shuv@shuvbot:~` in 12–13 pt medium `#e1eaf1`. During onboarding the glyph is a small mascot icon and the title reads `Get Started with Rex`.
  - Trailing: five 12 pt glyph buttons spaced about 24 pt apart:
    1. split-vertical (rectangle split in 2 columns) in `#8a9096`
    2. split-horizontal (rectangle split in 2 rows) in `#8a9096`
    3. float/pop-out (two overlapping squares), dimmer `#4a4f55`
    4. zoom (diagonal ↖↘ arrows), dimmer
    5. close `×`, dimmest `#2f3439`
  - In the captured state the last three render as disabled.
- **Terminal text** uses SF Mono / Menlo at 12 pt with a line height of about 14 pt.
  - Foreground `#e2eaf1`; muted output `#6b7177`.
  - Prompt glyphs: an Apple logo, a `>` chevron, and a cyan/teal house icon `~` in `#4aa3c0`.
  - Cursor: a blue outline block (`#1f6feb`-ish).
  - The right-aligned prompt segment reads `✔ ⟨ shuv@shuvbot ⟨ 23:47:29 🕒`. The check is lime `#c0e36d`, the user@host is orange bold `#f5a623`-ish, and the time plus clock glyph are slate blue `#5b7a99`.

---

## 071 — Pair Device sheet (Settings → Server → "Pair")

**How it's reached:** Settings window, Server category, then the "Pair" button with a QR glyph in the Remote Address row. The sheet appears centered over the Settings window.

**Background, visible behind the sheet:** the Settings window. Its sidebar lists Search Settings, Server/Running, Interface, Themes, Terminal, Shortcuts, Integrations, Notifications, Remote Hosts, Developer. The Server page shows:
- A "Rex Server / Running for 16m ⓘ" card with a `Stop Server…` button.
- "Remote Address" with a copy icon and a `Pair` button.
- `Sign Out…`, toggles, `None ⓘ`, and `Tailscale ⓘ`.
- The parent settings pane is dimmed while the sheet is up.

**Layout**
- Sheet: 481 × 552 pt, x 167–648 relative to the Settings window. Corner radius about 18. Background `#0b0f13`. Border is 1 px `#23272b` inside plus a 1 px `#010101` outer hairline. Large soft shadow.
- **Header**, 76 pt tall:
  - Icon at left inset 20: a two-device glyph (a monitor with a phone in front, outline, about 44×28, white).
  - Title `Pair Device`: 17 pt bold `#e1eaf1`, at x+84.
  - Subtitle below it: `Tap "Pair via QR Code" in Rex on your other device.` in 13 pt regular, secondary `#a8b0b7`.
- Separator: 1 px `#22262a` at y 77 across the full width.
- **Body:**
  - A white QR card (`#ffffff`), 272 × 272 pt, corner radius about 12, centered, top about 24 pt below the separator. The QR code fills it with about 24 pt padding.
  - Below the card, 18 pt down: a laptop glyph (`laptopcomputer`) and `shuvbot` in 13 pt bold.
  - Then the hostname `shuvbot-rex.tail586a6d.ts.net` in 11 pt regular, muted `#646a6f`.
  - 20 pt gap, then centered help text in 12 pt regular, secondary `#9aa1a8`, two lines: `Your device must be able to reach this machine, such as on the same Tailscale network.`
- Footer separator: 1 px `#22262a` about 62 pt above the bottom.
- **Footer:** a right-aligned `Done` button, capsule 61 × 30, background `#006ffe`. The label is 13 pt semibold in **dark** text (`#0b0f13`; Rex's prominent buttons use dark labels on the accent). Right inset 16, vertically centered in the 62 pt footer.

---

## Menu bar — common styling for 072–088, 092, 094–095, 113

- These are native macOS (Tahoe) NSMenus: translucent dark vibrancy (`rgba(40,42,46,0.85)` over blur), corner radius about 10, 1 px light inner border `rgba(255,255,255,0.12)`.
- Row height **24 pt**. Text is 13 pt system regular, `#ffffff` at about 90%. Disabled text is about 30% white (`#5e6064`-ish on these backgrounds).
- Shortcuts are right-aligned, 13 pt, secondary (about 45% white `#8d8f93`).
- Separators are 1 px `rgba(255,255,255,0.12)`, inset 14 pt horizontally, with about 5 pt of vertical space on each side.
- The highlighted row is an inset rounded rectangle (radius about 6, 5 pt side inset) filled with the system accent `#0a63e0`–`#0b68ec`, with white text.
- Submenu arrow: `>` (chevron.right) at the trailing edge.
- Checkmark `✓` sits in a leading 18 pt column.
- Menu padding is about 5 pt top and bottom. Left text inset is about 16 pt, or about 30 pt when the menu has a leading icon or checkmark column.

### 072 — File menu (menu bar "File")
Width about 210 pt.

| Item | Shortcut | State |
|---|---|---|
| New Window | ⌘N | |
| New Session | ⇧⌘N | |
| Add Remote Host… | — | |
| New Tab | ⌘T | |
| Go to Directory… | ⇧⌘G | |
| — separator — | | |
| Close | ⌘W | |
| Close Tab | ⌥⌘W | |
| Close Session | — | |
| Close Window | ⇧⌘W | |

### 073 — Edit menu
Width about 212 pt.

| Item | Shortcut | State |
|---|---|---|
| Undo | ⌘Z | disabled |
| Redo | ⇧⌘Z | disabled |
| — separator — | | |
| Cut | ⌘X | disabled |
| Copy | ⌘C | disabled |
| Paste | ⌘V | |
| Delete | — | disabled |
| Select All | ⌘A | |
| Insert Path… | ⌃⌘I | |
| Find | ▸ submenu | |
| — separator — | | |
| Writing Tools | ▸ submenu | |
| — separator — | | |
| AutoFill | ▸ submenu (leading icon: keyboard-with-pencil glyph) | |
| Start Dictation | fn D (leading icon: microphone) | |
| Emoji & Symbols | fn E (leading icon: globe/emoji circle) | |

### 074 — View menu
Width about 222 pt.

| Item | Shortcut | State |
|---|---|---|
| Command Palette… | ⇧⌘P | |
| Change Session… | ⌘K | |
| Refresh Sessions | ⌘R | |
| — separator — | | |
| Pane | ▸ submenu | |
| — separator — | | |
| Customize View | ▸ submenu | |
| — separator — | | |
| Reset Font Size | ⌘0 | disabled |
| Increase Font Size | ⌘+ | |
| Decrease Font Size | ⌘− | |
| — separator — | | |
| Toggle Sidebar | ⌘/ | disabled |
| Show Activity | ⌘. | |
| Focus Tab Filter | — | |
| — separator — | | |
| Reveal Toolbar | ⌥⌘T | disabled |
| Reveal Pane Header | ⌥⇧⌘T | disabled |
| Enter Full Screen | fn F | |

### 075 — Window menu
Width about 306 pt.

| Item | Shortcut | State |
|---|---|---|
| Minimize | ⌘M | |
| Minimize All | — | |
| Zoom | — | |
| Fill | ⌃fn F | |
| Center | ⌃fn C | |
| — separator — | | |
| Move & Resize | ▸ (leading icon: window with left half filled) | |
| Full Screen Tile | ▸ (leading icon: rectangle split in two) | |
| — separator — | | |
| Rex Beta Diagnostics | ⇧⌘, | |
| Copy Version Info | — | |
| Copy Debug Info | — | |
| — separator — | | |
| Show Previous Tab | ⌃⇧⇥ | disabled |
| Show Next Tab | ⌃⇥ | disabled |
| Move Tab Backward | ⌃⇧↑ | disabled |
| Move Tab Forward | ⌃⇧↓ | disabled |
| — separator — | | |
| Previous Session | — | |
| Next Session | — | |
| — separator — | | |
| Bring All to Front | — | |
| Remove Window from Set | — | disabled |
| — separator — | | |
| ✓ [window glyph] shuv@shuvbot:~ - lunar-basin | — | checked (current window). Window title format: `<tab title> - <session name>` |

### 076 — Help menu
Width about 352 pt.
- A Help search field at the top: rounded about 8, fill `rgba(0,0,0,0.25)`, magnifier glyph, placeholder `Search`, focus ring in accent blue.
- `Send Rex Beta Feedback to Apple`, with a leading speech-bubble-with-exclamation icon.
- — separator —
- `Rex Help` ⌘?

### 077 — Edit ▸ Find submenu
| Item | Shortcut | State |
|---|---|---|
| Find… | ⌘F | (highlighted) |
| — separator — | | |
| Find Next | ⌘G | disabled |
| Find Previous | — | disabled |

### 078 — Edit ▸ Writing Tools submenu
All items are disabled. Show Writing Tools is hover-highlighted but its text stays gray.
- Show Writing Tools
- — sep —
- Proofread
- Rewrite
- — sep —
- Make Friendly
- Make Professional
- Make Concise
- — sep —
- Summarize
- Create Key Points
- Make List
- Make Table
- — sep —
- Compose…

### 079 — Edit ▸ AutoFill submenu
- `Contact…`, with a leading person-in-circle icon
- `Passwords…`, with a leading key icon
- `Credit Card…`, with a leading credit-card icon

### 080 — View ▸ Pane submenu
Width about 270 pt.

| Item | Shortcut | State |
|---|---|---|
| Split Left | ⇧⌘← | |
| Split Right | ⌘D | |
| Split Up | ⇧⌘↑ | |
| Split Down | ⇧⌘D | |
| Split Best Fit | ⌘↩ | |
| — separator — | | |
| Float Pane | ⌥⌘↩ | disabled |
| New Floating Pane | — | |
| Minimize Floating Window | ⌥⌘M | disabled |
| Minimize Floating Windows | ⌥⇧⌘↩ | disabled |
| Zoom Pane | ⇧⌘↩ | |
| — separator — | | |
| Focus Left | ⌥⌘← | |
| Focus Right | ⌥⌘→ | |
| Focus Up | ⌥⌘↑ | |
| Focus Down | ⌥⌘↓ | |
| Focus Previous Pane | ⌘[ | |
| Focus Next Pane | ⌘] | |
| — separator — | | |
| Move Pane Left | ⌥⇧⌘← | disabled |
| Move Pane Right | ⌥⇧⌘→ | disabled |
| Move Pane Up | ⌥⇧⌘↑ | disabled |
| Move Pane Down | ⌥⇧⌘↓ | disabled |

### 081 — View ▸ Customize View submenu
- Change Theme…
- — sep —
- Color Scheme ▸
- Toolbar Layout ▸
- Pane Style ▸
- Interface Style ▸

### 082 — Customize View ▸ Color Scheme
These are radio items (checkmark column):
- ✓ Auto
- — sep —
- Light
- Dark

### 083 — Customize View ▸ Toolbar Layout
These are two radio groups.
- ✓ Above
- Left Side
- Right Side
- — sep —
- ✓ Always Show
- Show on Hover
- Hidden

### 084 — Customize View ▸ Pane Style
- ✓ Comfortable
- Compact
- — sep —
- Pane Headers ▸

### 085 — Pane Style ▸ Pane Headers
- ✓ Always Show
- Show on Hover
- Hidden

### 086 — Customize View ▸ Interface Style
- ✓ Classic
- Glass
- — sep —
- ✓ Tint with theme (an independent toggle)

### 087 — Window ▸ Move & Resize (macOS standard window-tiling submenu)
Section headers are 11 pt semibold gray (`#8d8f93`) and are not selectable. Each item has a small window-layout glyph on the left showing the target region.
- **Halves**
  - Left ⌃fn←
  - Right ⌃fn→
  - Top ⌃fn↑
  - Bottom ⌃fn↓
- **Quarters**
  - Top Left
  - Top Right
  - Bottom Left
  - Bottom Right
- **Arrange**
  - Left & Right ⌃⇧fn←
  - Right & Left ⌃⇧fn→
  - Top & Bottom ⌃⇧fn↑
  - Bottom & Top ⌃⇧fn↓
  - Quarters
- — sep —
- Return to Previous Size ⌃fn R (disabled)

### 088 — Window ▸ Full Screen Tile
- Left of Screen (icon: left half filled)
- Right of Screen (icon: right half filled)

---

## 089 — Session Switcher popover

**How it's reached:** click the session pill (`lunar-basin`) in the tab bar, or View ▸ Change Session… (⌘K). The popover is anchored directly below the session pill, with its left edge about 7 pt left of the pill's left edge.

**Container**
- 195 × 182 pt in the screenshot, at window-relative x 81–276, y 42–224.
- Background `#1c1d20`, opaque.
- Border: 1 px inner highlight `#333436`, a 1 px `#212224` step, and a 1 px outer hairline `#020203`.
- Corner radius about 12. Drop shadow.
- Padding: 6 pt on all sides.

**Search field**
- Height 30, full width minus 6 pt insets (x+6 to x+189). Background `#333436`, corner radius 8–9 (capsule-ish).
- Leading magnifier glyph, 13 pt, `#8b8c8d`, inset 10.
- Placeholder `Filter or create…` in 13 pt regular `#6d7278`.
- The field doubles as "create new session with this name".

**Rows**
- Row height **28 pt**, with no gap between rows. The selected row is a capsule with radius about 8 and an inset of 6.
- `✓ lunar-basin` with shortcut `⌘1`: this is the current session and selected row. Fill `#0055bf`, white checkmark and text, shortcut in `#b2ccec` (white about 70%).
- `still-atoll` with shortcut `⌘2`: text `#e1e1e2`, shortcut `#727274`.
- Name text is 13 pt medium/semibold. Shortcuts are 11–12 pt regular. A 22 pt leading column holds the checkmark.
- Separator: 1 px `#2a2b2d`, inset 0, with 4 pt vertical padding.
- `New Session` with shortcut `⇧⌘N`. Leading icon: the stacked-tray glyph with a small `+` badge at its bottom-left, `#a3a4a5`.
- Separator: 1 px `#242528`, inset 12 pt each side.
- `Add Remote Host…`. Leading icon: a globe with a `+` badge.

**Behavior**
- Sessions are numbered ⌘1…⌘9 in list order.
- The check marks the current session.
- Typing filters the list. A non-matching string offers create.

---

## 090 — Command Palette

**How it's reached:** View ▸ Command Palette… (⇧⌘P) or the ⌘ toolbar button.

**Container**
- 331 × 501 pt (outer), at window-relative x 485–816, centered horizontally in the window, top at y 75, which is 29 pt below the tab bar.
- Same chrome as the switcher: `#1c1d20` fill, `#333436` inner border, `#020203` hairline, radius about 12, padding 6.

**Search field**
- 30 pt tall, fill `#333436`, radius 8, magnifier at inset 10.
- Placeholder `Search commands, sessions, and tabs…` in 13 pt `#8b8c8d`.
- The blue text caret is visible.

**List**
- Starts 10 pt below the field. Rows are **28 pt**, with text inset 10 pt from the row edge (16 pt from the palette edge).
- The first row is preselected: fill `#0055bf`, radius 8, white text.
- Trailing area shows the shortcut (12 pt, `#8b8c8d`) and/or a `>` chevron (12 pt, `#6d7278`) that signals the command opens a sub-page.
- Entries, in display order:

| Entry | Shortcut | Chevron (sub-page) |
|---|---|---|
| Change Session… | ⌘K | › |
| Rename Session | — | › |
| Rename Tab | — | › |
| Add Remote Host… | — | › |
| New Session | ⇧⌘N | |
| New Tab | ⌘T | |
| Go to Directory… | ⇧⌘G | › |
| New Window | ⌘N | |
| Move Tab to New Window | — | |
| Close Tab | ⌥⌘W | |
| Previous Session | — | |
| Next Session | — | |
| Refresh Sessions | ⌘R | |
| Collapse Other Sessions | — | |
| Close Session | — | |

The list scrolls. The visible portion holds 15 rows, about 420 pt.

**Footer**
- A 1 px separator `#2a2b2d` spans the full width. Footer height is about 34 pt.
- Right-aligned hint pairs, 11 pt `#8b8c8d`:
  - `Change Keybinding` followed by a keycap `⌘↩`
  - `Action` followed by a keycap `↩`
- Keycaps are 1 px bordered rounded rects (border `#3c3d42`, fill `#242529`, radius 4, height 16, padding 4) with 10 pt glyphs.

---

## 091 — Activity popover ("Working")

**How it's reached:** the eye toolbar button, or View ▸ Show Activity (⌘.). While it's open, the eye button shows a pressed state: a 32 pt circle in `#1c2125`.

**Container**
- 301 × 117 pt, at window-relative x 931–1232, y 43–160. Right-aligned under the eye button, about 6 pt below the tab bar.
- Chrome matches the palette (`#1c1d20`, `#333436` border, radius about 12).

**Content**
- Section header `Working`: 11 pt semibold `#8b8c8d`, inset 16, at the top with 10 pt padding.
  - Status groups in the app are Working, Blocked, Error and Done. Only "Working" is visible here.
- **Activity row**, 44 pt tall, radius 10, inset 6. Selected/hover fill `#0055bf`. Contents:
  - Left: a 22×22 rounded-square app tile (dark `#2a2b2e` with a white rectangular "terminal window" glyph).
  - Title `Shell` in 13 pt semibold white.
  - Subtitle `Rex beta app screenshots` in 11 pt regular, white about 80%.
  - Top-right: `•••`, three 4 pt dots. The first is dimmer, reading as an animated "working" indicator.
  - Bottom-right: elapsed time `4m` in 11 pt.
- **Filter field**: 30 pt tall, fill `#26272a`, radius 15 (capsule), 6 pt inset. Leading icon is a "line.3.horizontal.decrease.circle" filter glyph (`#9a9a9c`). Placeholder `Filter` in 13 pt `#9a9a9c`.

---

## 092 — Tab context menu

**How it's reached:** right-click a tab pill. Native NSMenu, about 190 pt wide.

| Item | Shortcut | State |
|---|---|---|
| Rename Tab… | — | |
| Mute Tab | — | |
| — separator — | | |
| Move Tab Left | ⌃⇧↑ | disabled |
| Move Tab Right | ⌃⇧↓ | disabled |
| — separator — | | |
| Close Tab | ⌥⌘W | |

---

## 093 — Rename Tab (palette sub-page)

**How it's reached:** Tab context ▸ Rename Tab…, or Palette ▸ Rename Tab.

This is the same palette container (331 pt wide, same position) collapsed to its content: 77 pt tall.
- The search field is pre-filled with the current tab title shown as placeholder text (`shuv@shuvbot:~` in `#8b8c8d`), with the caret at the start.
- Single row: `Restore Default Title`, selected (`#0055bf`), with a trailing `↩` glyph indicating Return activates it.
- Behavior: typing a new name and pressing ↩ renames the tab. Choosing the row resets it.

---

## 094 — Terminal (pane) context menu

**How it's reached:** right-click inside a terminal pane. Native NSMenu, about 136 pt wide, with no shortcuts displayed.
- Copy (disabled when nothing is selected)
- Paste
- — sep —
- Split Right
- Split Left
- Split Down
- Split Up
- Float Pane
- Zoom Pane
- — sep —
- Close Pane
- Reset Terminal
- — sep —
- AutoFill ▸ (leading keyboard-with-pencil icon)

## 095 — Terminal context ▸ AutoFill
Same as 079: `Contact…`, `Passwords…`, `Credit Card…`, each with its icon.

---

## 096–124 — Diagnostics window ("Rex Beta Diagnostics")

**How it's reached:** Window ▸ Rex Beta Diagnostics (⇧⌘,).

### Window layout
- Window: 960 × 600 pt for the single-column pages (096–099). The Network, GPU and inspector captures (100–124) are 960–1091 × 654 pt. Corner radius about 12. Full-size content with a transparent titlebar.
- **Sidebar**: 144 pt wide, full height, background `#1c1f22`/`#1c2023`, with a slight vertical gradient and a 1 px edge `#343536` at the window border.
  - Traffic lights sit at the top-left of the sidebar, y = 25.
  - A circular sidebar-toggle button sits right of them: 34 pt diameter, fill `#393e43`, glyph `sidebar.left` in white.
  - Sidebar items start at y ≈ 52 (window-relative). Row pitch is **32 pt**.
  - The item highlight is 124 × 32 with radius 8, inset 10 pt from the sidebar edges, fill `#006ffe`, and **dark** label/icon (`#0f1217`).
  - Unselected label: 13 pt regular `#e1eaf1`. Icon is 16 pt outline, white.
- **Sidebar items** (icon → label):
  1. Terminal window glyph with `>_` (rectangle.terminal) → `Rex Binary`
  2. Server rack, three stacked rounded rects (server.rack) → `Rex Server`
  3. Globe (network) → `Rex API`
  4. Two circular arrows (arrow.triangle.2.circlepath) → `RexSync`
  5. Three dots connected as a graph (point.3.connected.trianglepath.dotted) → `Network`
  6. Gauge/speedometer in a circle (gauge.with.dots.needle) → `GPU`
- **Content area**: background `#0b0f13`.
  - Title block at window x 164 (20 pt right of the sidebar), y 13: the page name in **13 pt bold** `#e1eaf1` (e.g. `Rex Server`), and below it `Diagnostics` in 11 pt `#a0a8b0`.
  - Content scrolls under this transparent titlebar (115–124 show content overlapping the title text).
- **Top-right toolbar** sits in the titlebar, at y center 26.
  - A pill group of controls: fill `#292e33` or `#313437`, height 34–36, fully rounded, with a 1 px `#070709` outline.
  - A separate circular inspector button with an `ⓘ` (info.circle) glyph, white, 34 pt.
  - On the Rex Server page the pill contains `■` (stop, white filled square 14 pt), a 1 px vertical divider `#575c61`, and a "clear log" glyph (three lines with a ⓧ badge, gray `#575c61` = disabled).
  - On the other pages the pill is just the info toggle, rendered as a 55 pt-wide capsule.
- **Cards** (content groups):
  - Max width 704 pt, centered in the content column with about 56 pt side margins at a 960 window. They span full width minus 16 pt once the inspector is shown.
  - Fill `#12161a`, corner radius about 10, no border.
  - Section headings sit above the cards: 13 pt semibold `#e1eaf1`, 10 pt indent, 18 pt gap above the card.
- **Key/value rows** inside cards:
  - Row height 39 pt. Separators are 1 px `#26292d`, inset 10 pt left and right.
  - Key: 13 pt regular, muted `#72787e`, left inset 10.
  - Value: 13 pt regular `#e1eaf1`, right-aligned. Hashes, commits and commands use **SF Mono 12–13 pt**.
  - Trailing copy button (`doc.on.doc`, 12 pt, `#6b7075`) sits 10 pt from the edge. Some rows use an `⋯` (ellipsis.circle) button instead, which opens a reveal/open menu.
- **Inspector pane** (toggled by ⓘ; 102–107):
  - Right column 279 pt wide, fill `#131518`, 1 px divider `#2f3134` on its left.
  - Section headings: 12 pt semibold `#e1eaf1`, inset 20.
  - Cards: fill `#1a1c1f`, radius 10, inset 10 pt from the column edges. Text is 13 pt, secondary `#7e8389` for help text, with `#24272a` separators.

### 096 — Rex Server page (default page when opened)
- **Status card** (46 pt tall):
  - Green filled circle with a white check (`checkmark.circle.fill`, `#00bd19`, 18 pt), then `Rex server is running` in 13 pt semibold.
  - Trailing destructive pill button `Stop Server`: fill `#3a2023`, text `#ff5a5f`-ish, 13 pt medium, height 24, radius 12, padding 10.
- Heading `Live Logs`.
- **Logs card**, filling the rest of the height (y 174 → 580, bottom margin 20): empty state `No server output yet.` in SF Mono 13 pt `#798085`, inset 20/28.

### 097 — Rex Binary page
- Status card: green check + `Included Rex ready`.
- Heading `Installation`. The card has 4 rows:
  - `Kind` — `Included with Rex.app` (no copy button)
  - `Version` — `0.1.0-preview.15` with copy
  - `Commit` — `99caa8e07107e0ec57eeaa868f9f589ccd8bd7cb` (mono) with copy
  - `Final SHA-256` — `f001dcb6be8e62aeccc0a3ccf0ddb3b656f28410337df99ec4abc9fb106bda0c` (mono) with copy. In the narrower layout it is middle-truncated as `f001dcb6be8e62aeccc…99ec4abc9fb106bda0c`.

### 098 — Rex API page
- **Connection card** (52 pt tall):
  - Globe icon in green `#28cf4d`, then `Connected to Rex` in 13 pt semibold.
  - Below it the socket URL `unix:///Users/shuv/Library/Application%20Support/rex/server.sock` in 11 pt `#a0a8b0` (middle-truncated when narrow: `unix:///Users/shuv/Library/…20Support/rex/server.sock`).
  - Trailing host picker: a `display` glyph and `This Mac` in accent blue `#3b8cff`, plus a circular up/down chevron button (`chevron.up.chevron.down` on a `#1e3a5f` circle, 20 pt).
- Heading `Invoke`. The card holds:
  - Row `Method`, with a right-aligned text field 264 × 22 (fill `#1a1e22`, 1 px border `#2d3237`, radius 5) containing mono `server.version`.
  - Separator.
  - Label `JSON Payload`, then a multiline mono text area (full width, 72 pt tall, fill `#1a1e22`, border `#2d3237`, radius 6) with placeholder `Optional; blank sends no payload` in `#5a6066`.
  - Footer hint `Blank input is distinct from an empty JSON object.` in 11 pt `#a0a8b0`.
  - A right-aligned `Send` capsule (accent `#006ffe`, dark/black label, 13 pt, height 24, width 50).
- Heading `Calls`. The card holds:
  - Header row `0 recorded` (13 pt muted) with a trailing `Clear` capsule (fill `#22262a`, text `#8a9096`, disabled-looking).
  - Separator.
  - Empty state `No API calls yet.` in 13 pt `#a0a8b0`.

### 099 — RexSync page
- Large page title `RexSync`: **17 pt bold**, at content x+16, y about 78. There is no card-header layout here; it is a Form/grouped list.
- Group caption `Terminal Policy`: 11 pt medium `#e1eaf1`, indent 10.
- Grouped card (fill `#12161a`, radius 10) with rows of 39 pt. Every row has a copy button. Keys and their values:

| Key | Value |
|---|---|
| Scheme | dark |
| Cursor Style | block |
| Cursor Blink | true |
| Option Key | actsAsAlt |
| Event Sessions | 2 |
| Hosts Migrated | Yes (rex.sync.hosts-migrated.v1) |
| Pending Mutations | 0 |
| Pending Pane Commands | 0 |
| Launch to First Drawable | 777 ms |
| Launch Prewarm | Finished (presented) |
| Last Host Reset | None |

- Next group caption: the host endpoint URL `unix:///Users/shuv/Library/Application%20Support/rex/server.sock` in 11 pt. A second card follows; see 115–124.

### 100 — Network page (inspector closed)

**Toolbar row**, y about 83 relative to the window, left to right:
- `Record`: capsule button, fill `#3a3e43`, height 24, with a leading radio-dot glyph (`record.circle`, white ring, gray dot). Label 13 pt `#e2eaf1`.
- Checkbox (16 pt rounded square, `#4a4e53` fill) labeled `Record from Launch`. It wraps to two lines when narrow ("Record / from / Launch").
- `Clear`: a trash glyph plus "Clear" in accent blue `#3b8cff` on a dark-blue tinted capsule `#0a141f`.
- **Segmented control** for the time window: `5s | 15s | 1m | 5m | All`.
  - Track fill `#1d2125`, height 24, radius 12.
  - The selected segment `15s` is an accent capsule `#016aec`/`#006ffe` with white semibold text.
  - Unselected segments are white 13 pt, separated by 1 px vertical dividers `#3a3e43`.
- `Follow`: an `arrow.right.to.line` glyph plus "Follow" in accent blue on a dark-blue capsule `#0b1d33`.
- Search field with placeholder `Filter methods` (`Filter methods and events` when wide): fill `#1d2125`, radius 6, height 26, text `#8a9096`.
- Right-aligned status `0.0s recorded` in 11 pt `#8a9096`.

**Metrics strip** of six columns, each with a caption (11 pt `#a0a8b0`), a value (15 pt bold `#e1eaf1`), and a sub-caption (11 pt muted `#5a6066`, truncated with …):

| Caption | Value | Sub-caption |
|---|---|---|
| Open | 0 ctl · 0 data | 0 connections seen |
| Control setup | – | median establish + hello |
| Request RTT | – | p95 – · 0 waiting |
| First byte | – | median from ticket req… |
| Snapshot ready | – | median size – |
| Traffic | Zero KB | data in · Zero KB control |

**Legend row**: 10 pt colored squares (radius 2) followed by 11 pt labels `#c9d1d8`:

| Label | Color |
|---|---|
| Ticket | `#8075e6` (violet) |
| Establish | `#d74b25` (red-orange) |
| Handshake | `#c57a08` (amber) |
| Awaiting data | `#4e5154` (gray, outlined) |
| Receiving data | `#11345b` (dark navy, outlined) |
| Request | `#1d79e1` (blue) |
| Event | `#0f9664` (green-teal) |
| First byte | `#0f9664` / teal `#12a37a` |
| Snapshot | `#007a00` (green) |
| APC | `#d24176` (pink) |
| App event | `#919395` (light gray) |
| Failure | `#e6585d` (red) |

In the narrow (inspector-open) layout the labels hyphenate across two lines: "Estab-/lish", "Hand-/shake", "Receiv-/ing data", "Re-/quest", "Snap-/shot", "Fail-/ure".

**Timeline**
- Lane labels in mono 10 pt `#8a9096`: `App Events` and `Throughput`.
- The time axis (`0s`, `5s`, `10s`, or `0s 2s 4s … 14s` when wide) is in 10 pt `#a0a8b0`, with vertical gridlines 1 px `#1f2327`.
- The lane band is fill `#12161a`, 22 pt tall. The plot spans from x 406 (window-relative 350) to the right edge minus 16.

**Bottom tab bar**: a segmented control, 606 pt wide, height 24, track `#1d2125`, radius 12.
- Segments: `Requests | Events | Connections | Methods | App Events | APCs`.
- Selected segment: `#006ffe` with label `#6fb0ff`→white. The sampled label is light-blue on blue; treat it as white semibold.
- On the Requests tab only, a trailing checkbox `Slowest first` appears.

**Table**
- Header row: 28 pt tall, fill `#1a1a1a`, 12 pt medium `#e1eaf1` labels, 1 px column dividers `#3a3a3a`.
- Body rows: 24 pt, alternating `#1b1b1b` / `#262626`.
- Empty state: rounded 10 pt placeholder bars in `#262626` (skeleton rows).
- Columns for the Requests tab: `Sent | Method | RTT | Status | Out / In | Conn | Preceding event`.

### 101 — GPU page (no data)
- Page title `GPU` (17 pt bold).
- Caption `Usage`. The card shows a 3-column table:
  - Headers `Now`, `Mean`, `Peak` (10 pt `#8a9096`, right-aligned).
  - Rows `Rex`, `WindowServer`, **`Total`** (bold), all values `–`.
- Caption `Last 120 Seconds`: chart card, 178 pt tall, empty, with a top-right unit label `% of GPU` (11 pt).
- Caption `Other Processes`: a card with `None using the GPU` in 13 pt `#a0a8b0`.
- Footnote in 12 pt `#a0a8b0`: `Shares are of one GPU's time over each one-second sample. WindowServer composites Rex's transparent terminals over the window's glass and blur, so terminal output that redraws often shows up there rather than under Rex. Other windows also add to WindowServer's share. Use script/gpu-usage.py to record the same counters from Terminal.`

### 102 — GPU page with data + inspector open
- Usage values:

| | Now | Mean | Peak |
|---|---|---|---|
| Rex | 0.2% | 0.1% | 0.2% |
| WindowServer | 38.6% | 47.5% | 52.1% |
| **Total** | **38.7%** | **47.6%** | **52.2%** |

- The chart has a y-axis at the right (`60`, `40`, `20`, `0`) with horizontal gridlines 1 px `#212528`/`#1a1e22`.
  - Series: Rex is drawn in blue `#0082ff`, flat near 0. WindowServer is drawn in green `#28cf4d`, a 2 pt line.
  - Legend below: `● Rex  ● WindowServer` (11 pt `#a0a8b0`).
- Other Processes: the row `Grok Bot Helper` with right-aligned `1.7%`.
- **Inspector content:** heading `GPU`, then a card with `Rex's terminals are composited by WindowServer, so their cost appears under both processes.` in 13 pt `#7e8389`.

### 103 — Inspector: Rex Binary
Heading `Launch`. The card has a row `Command` with value `rex server start` (mono, 13 pt, white) and a copy button.

### 104 — Inspector: Rex Server
Heading `Shared Server`. The card rows are:

| Key | Value |
|---|---|
| Executable | `/Users/shu…MacOS/rex` with ⋯ |
| Endpoint | `unix:///User…/server.sock` with copy |
| PID | `42496` with copy |
| Rex Version | `0.1.0-preview.15` with copy |
| Sessions | `1` |
| Started | `Nov 10, 2026 at 11:43:04 PM` |
| Log | `/Users/shuv/Li…ba03e7ad.log` with ⋯ |
| Tailnet Preference | `Enabled` |
| Tailnet Hostname | `shuvbot-rex` |
| Tailnet Status | `running` (muted gray `#a0a8b0`) |
| Tailnet DNS Name | `shuvbot-rex.tail586a6d.ts.net` (wraps right-aligned over 3 lines) |
| Tailnet HTTPS | `available (https://shuvbot-rex.tail586a6d.ts.net)` (wraps) |

A second heading `Server Build` follows, whose first row is `Version` with `0.1.0-preview.15` and a copy button (cut off at the bottom). Paths use middle truncation.

### 105 — Inspector: Rex API
- Heading `Connection`: `State` — `Connected`; `Subscription` — `Subscribed`.
- Heading `Transcript`: `Calls` — `0`; `Events` — `136`.
- Heading `Attached clients`, in 11 pt semibold. The card holds:
  - `Session` with a popup button `Select a session` and a ⌃⌄ stepper glyph in a circle.
  - Separator.
  - A `Refresh` text button in accent blue at 40% opacity (disabled).

### 106 — Inspector: RexSync
Heading `RexSync`, then a card: `Inspect the hub's servers and sessions in the main diagnostics view.` (13 pt `#7e8389`).

The left column at the bottom shows the next group: `ID` — `A4D68E7A-8A6E-4C39-9D9D-CFFEA559A42C` (wrapped), and `Kind` — `transient`.

### 107 — Inspector: Network
- Heading `Network`. The card has two paragraphs separated by a 1 px inset divider:
  - `Recording is off until you press Record. Turn on Record from Launch in the Network pane to include startup in the trace.`
  - `The trace keeps sizes, timings, and names, never message bodies.`
- With the inspector open, the Network toolbar compresses:
  - The buttons truncate to `R…`, `C…`, `F…`.
  - The filter field reads `Filter me…`.
  - `0.0s recorded` wraps.
  - Metrics wrap: `0 ctl ·` / `0 data`.
  - The legend hyphenates.

### 108–112 — Network bottom tabs (inspector closed, window 1091 pt wide)
The column sets for each tab, with header cells left-aligned and 1 px dividers:
- **108 Events**: `Time | Event | Size | Conn`. Event takes the flexible width.
- **109 Connections**: `Start | Connection | Ticket | Establish | DNS | Connect | TLS | Upgrade | Hello | First byte | Snapshot…`. It overflows and scrolls horizontally. Body uses alternating stripes `#1b1b1b`/`#262626` at 24 pt rows.
- **110 Methods**: `Method | Count | Median | p95 | Max | Errors | Waiting | Bytes`.
- **111 App Events**: `Time | Source | Event | Detail`.
- **112 APCs**: `Time | Type | Size | Stream`.

The skeleton placeholder rows (rounded pills, `#262626`) are the empty state.

### 113 — Rex API host picker menu
**How it's reached:** the ⌃⌄ button beside "This Mac" on the Rex API page. It is a small popup menu with one checked item, `✓ This Mac`, highlighted in accent blue. Width about 120 pt.

### 114 — Rex API page scrolled (Events)
The page scrolls (overlay scrollbar at the right edge, 6 pt, `#5a5f64` thumb) and continues past the Calls card with:
- Heading `Events`. The card holds:
  - Header row `All Sessions` followed by `170 recorded` (13 pt muted), with a trailing `Clear` capsule (enabled: fill `#2a2e33`, white text).
  - Separator.
  - Event entries: a timestamp `12:04:52 AM` (11 pt `#a0a8b0`) with a trailing circular copy button (24 pt, `#2a2e33`).
  - A pretty-printed JSON block in SF Mono 12 pt white:

```
{
  "payload" : {
    "client_id" : "client:01a1c9a3-6c25-7d7d-9ef0-62653fbd0bcb"
  },
  "type" : "client_left"
}
```

### 115–124 — RexSync page, scrolled (full field list)
Each row is key (muted) and value (white, right-aligned, wrapping right-aligned, with a copy button). A long value top-aligns its key, and the row grows to 44 pt for 2 lines.

**Group 1 — "Terminal Policy":** see 099.

**Group 2 — host** (caption = the endpoint URL):

| Key | Value (as captured) |
|---|---|
| ID | A4D68E7A-8A6E-4C39-9D9D-CFFEA559A42C |
| Kind | transient |
| Name | unix:///Users/shuv/Library/Application%20Support/rex/server.sock |
| Icon | None |
| Connection | ready |
| Resumes | 0 control, 0 blocks |
| Last Resume Failure | control attempt 1: The Rex control connection closed: The operation couldn't be completed. (NIOCore.IOError error 1.) |
| Resolved Endpoint | unix:///Users/shuv/Library/Application%20Support/rex/server.sock |
| Instance ID | 2e3a66ea-d1ed-48fc-81b4-3b7a5543d8e8 |
| Instance Generation | 0 |
| Host ID | HostID(rawValue: "c0332abd-8b89-4270-aca2-d1a7a3745230") |
| Client ID | ClientID(rawValue: "client:01a1c98f-73c0-7192-b125-a22ccf68bb1f") |
| Tailscale | state=running dns=shuvbot-rex.tail586a6d.ts.net tailnet=shuv1337.github |
| Last Failure | None |

**Per-session block, repeated for each session** (first lunar-basin, then still-atoll):

| Key | lunar-basin | still-atoll |
|---|---|---|
| Session ID | SessionID(rawValue: "session:01a1c993-7fd0-78ed-b86f-78ede44c4365") | SessionID(rawValue: "session:01a1c993-f469-7042-bb22-aadd2dd2da1f") |
| Session Label | lunar-basin | still-atoll |
| Session Status | live | live |
| Structure Status | current | current |
| Demands | 6 structure, 6 attachment, 2 content | 3 structure, 4 attachment, 0 content |
| Attachment Status | attached(RexAPI.ClientID(rawValue: "client:01a1c98f-73c0-7192-b125-a22ccf68bb1f")) | same |
| Window Count | 1 | 1 |
| Presented Window | WindowID(rawValue: "window:01a1c993-7fef-7e21-8f1f-a900ed0732bb") | WindowID(rawValue: "window:01a1c993-f488-7340-a053-bbd45fe71955") |
| Reporting Presentation | 7B8F77C7-12BA-4659-8F0A-32ED08CB3284 | None |
| Reporting Generation | 1 | 0 |
| Block block:01a1c993-7fd0-7af8-aca8-35abeb7960f4 | open | — |
| Block block:01a1c993-f469-7255-a1ba-982ffc8a62aa | — | cold |

The key for block rows is literally `Block <blockID>`. Block state values seen: `open`, `cold`.

The card ends with 16 pt of bottom padding (124). The scrollbar thumb is a 4 pt wide capsule at the far right, `#5a5f64`.

---

## 125 — Terminal Find bar

**How it's reached:** Edit ▸ Find ▸ Find… (⌘F) while a terminal pane is focused.

- A floating capsule overlay at the top-right of the pane, 300 × 38 pt (outer), at window-relative x 984–1284, y 88–126. That is 10 pt below the pane header and 10 pt from the pane's right edge.
- Chrome: fill `#1c1d20`, border `#333436` with an outer hairline, radius 19 (capsule).
- Contents:
  - Text field (no visible box) with placeholder `Find` in 13 pt `#6b7177`, inset 10.
  - A 1 px vertical divider `#2e2f33`.
  - Previous `⌃` (chevron.up), next `⌄` (chevron.down), and close `×`, each 12 pt. They are dim `#4a4e53` when there is no query, and `#9aa0a6` when active.
- No match count is shown when the field is empty.

## 126 — Terminal Find with results
- Query `login`, with the match counter `1/1` (13 pt `#9aa0a6`) placed left of the divider.
- **While searching, the terminal content is dimmed.** The pane background drops from `#0f1216` to `#080a0c`, and all terminal text dims to about 55% (`#6b7177`-ish).
- Matches get a **yellow highlight `#f4d722`**: a rounded rect, radius 3, padded 1 pt, with dark text `#080a0c` drawn on top.
- The pane header stays undimmed, at `#0f1217`.

## 127 — Go to Directory (palette)

**How it's reached:** File ▸ Go to Directory… (⇧⌘G) or the palette.

- Same container as the Command Palette (331 pt wide, top y 75). It is 501 tall and fills the list.
- Search field contains `/Users/shuv/`, white with caret. A trailing clear button (ⓧ, `xmark.circle.fill`, 14 pt, `#8b8c8d`/white) shows when non-empty.
- Group header `Go to`: 11 pt semibold `#8b8c8d`, inset 16, row height 24.
- Rows are 28 pt, each with a leading 16 pt **blue folder icon** (macOS folder, `#4fbced`). The first row is selected (`#0055bf`), and its folder icon shows a house glyph because it is the home folder.
- Rows: `shuv`, `agent-tools`, `agent-ws`, `Applications`, `audits`, `backups`, `bin`, `ci`, `clawd`, `codex-a2a-workspace`, `Compositor-linux-reference`, `cua-dual-display-validation`, `Desktop`, `digup-test`, `Documents`, …
- Ordering is case-insensitive alphabetical, and the current directory itself comes first.

## 128 — Insert Path (palette)

**How it's reached:** Edit ▸ Insert Path… (⌃⌘I).

- Identical to 127, except the search field is empty with placeholder `~/` and no clear button.
- The header still reads `Go to`, and the list is the same as 127.
- Behavior: choosing an entry inserts the path into the terminal instead of cd-ing.

## 129 — Theme switcher (palette)

**How it's reached:** View ▸ Customize View ▸ Change Theme….

- Same palette container. Placeholder `Select Theme…`.
- The list is scrollable, with a visible overlay scrollbar (thumb 4 pt, `#99999a`, at x = right − 6).
- The first row is the current theme: `Merino Dark`, selected `#0055bf`, with a trailing white `✓`.
- Remaining themes are alphabetical:
  - Abyssal Trench
  - Basalt Shore
  - Cathode Amber
  - Charcoal Atelier
  - Cinder Peak
  - Cobalt Foundry
  - Ember Hollow
  - Heliotrope Haze
  - Ink Meridian
  - Juniper Smoke
  - Midnight Tundra
  - Misty Forest
  - Moss Cathedral
  - Neon Arcade
  - Nocturne Rose
  - … (list continues)
- Behavior: moving the selection live-previews the theme (inferred).

---

## 130 — Menu-bar status item menu

**How it's reached:** the Rex status item in the macOS menu bar. Its icon is a monochrome mascot head (a chameleon-like dinosaur head silhouette), white, 16 pt, with a pressed capsule highlight.

- Native menu, about 286 pt wide, radius about 12, vibrancy.
- **Header row**, about 52 pt tall:
  - A 32 pt round **Rex app icon**: a gradient circle (magenta `#ff3fa4` → orange `#ff9a2e` → blue `#2e7bff`) with a white mascot.
  - `Rex Server` in 13 pt bold white.
  - Below it a green dot (6 pt, `#28cf4d`) and `Running` in 12 pt secondary `#a8acb0`.
  - A trailing `>` chevron, meaning it opens a submenu.
- Separator.
- **Version block**: a two-column grid. Labels are 12 pt secondary (`#9a9ea3`); values are 12 pt white.
  - `Rex Beta` — `0.1.0 (1932) · Bleeding Edge`
  - `Rex Server` — `0.1.0-preview.15`
  - A trailing copy glyph (`doc.on.doc`) vertically centered across both lines.
- Separator.
- `Check for Updates…`
- `Settings…` ⌘,
- Separator.
- `Quit Rex Beta` ⌘Q

## 131 — Status item: server row highlighted
- Same menu, with the `Rex Server / Running` row hover-highlighted in accent blue (`#0a63e0`, radius 8).
- The submenu itself did not open in the capture, so its contents are unknown. Likely it holds server controls (start/stop/restart/diagnostics).

---

## 132–137 — Onboarding flow

**How it's reached:** first launch, or an onboarding session.

Onboarding runs **inside a normal Rex window**:
- The session pill reads `Onboarding`.
- The tab reads `Welcome, Kyle` with the Rex mascot icon (`Welcome, <first name>`).
- The pane header reads `Get Started with Rex` with a mascot glyph.

Content is centered in the pane on background `#0f1217`.

**Common elements**
- **Hero icon** above the title. 132 uses a 160 pt mascot illustration; the other steps use a 60 pt squircle app-style icon.
- **Title**: SF Pro Display **bold**, about 26 pt, `#e1eaf1`, centered. 132's title is larger, about 32 pt.
- **Subtitle**: 15 pt regular, secondary `#8d949b`, centered, with a 12 pt gap under the title.
- **Card**: fill `#15181c`, radius 12, no border, 18–20 pt padding.
- **Navigation row** under the card (24 pt gap):
  - A circular **Back** button, 30 pt: fill `#0c2547`-ish dark-blue tint, with an accent `←` arrow `#3b8cff`.
  - 10 pt gap.
  - A **Continue** capsule, 30 pt tall and about 104 wide: fill `#006ffe`, label `Continue →` in 15 pt semibold with **dark text `#0b0f13`**.

### 132 — Step 1: Welcome
- Hero: the large 3D gradient **Rex mascot** (a dinosaur/chameleon-like head with a frilled crest). The gradient runs magenta → orange → yellow, with a cyan-blue lower jaw and a dark navy eye. About 160 × 165 pt, centered at y about 340 (window-relative 300).
- Title: `Get Started with Rex`, 32 pt bold.
- Body, two lines, 15 pt, secondary: `Take a moment to customize Rex's appearance, set up permissions, and optionally migrate your own configuration.`
- Primary capsule `Continue →`: 119 × 35 pt, `#006ffe`, 17 pt semibold dark label.
- Link below it, 30 pt down: `Skip for now` in 13 pt accent `#1a7cff`.
- There is no Back button on this step.

### 133 — Step 2: Appearance
- Hero: an icon made of a dark window tile (with traffic lights and a 2×2 grid) overlapped by a rainbow palette tile.
- Title: `Customize the look and feel of Rex`.
- Subtitle: `Choose a color scheme, style, preferred tab layout and theme.`
- **Card**: 479 × 427 pt, centered. Three sections separated by 1 px `#272a2e` lines, inset 18.
  1. **Row 1**, two groups split by a vertical 1 px divider:
     - `Color scheme` (11 pt medium `#8d949b` caption): three tiles, 74 × 66 pt, radius 12. Each tile has a blue abstract wallpaper background with a miniature window illustration. Labels: `Auto` (window half light, half dark), `Light`, `Dark`.
     - `Interface style`: two tiles, `Classic` (solid dark circle) and `Glass` (translucent circle).
     - The selected tile gets a **2 pt accent ring `#0a84ff`**, offset 3 pt, radius 14, and its label turns bold white. Unselected labels are 11 pt `#8d949b`.
     - Selected here: Auto and Classic.
  2. **Row 2**, `Toolbar layout`: three wide tiles, 139 × 66, each showing a window miniature with the tab bar in a different position. Labels `Above` (selected), `Left Side`, `Right Side`.
  3. **Row 3**: the `Default theme` group (one card), a vertical divider, then the `Built-in themes` group, which scrolls horizontally and clips at the card edge.
     - Theme cards are 112 × 66, radius 10, and use the theme's own background color.
     - Each card shows `Aa` in the theme foreground, a `~/` chip, and a cursor-block chip in the accent color.
     - Below that, a row of 9 overlapping 13 pt color dots (the ANSI palette).
     - Labels: **`Merino Dark`** (selected, ring), `Abyssal Trench`, `Basalt Shore`, `Cathode Amber` (clipped as "Cathode Amb").
     - Merino Dark dots: `#4b4f55` gray, `#f0505a` red, `#1fb83f` green, `#e8a23a` orange, `#3d8ff5` blue, `#a970e8` purple, `#25c3d6` cyan, `#9aa3ab` light gray.
- Navigation: Back (←) + `Continue →`.

### 134 — Step 3: Integrations & Permissions
- Hero: a puzzle-piece icon (a gradient pink → purple → blue piece) on a dark squircle.
- Title: `Integrations & Permissions`.
- Subtitle: `Install the Rex skill and grant permission to let agents use Rex.`
- **Card**: 481 × 231 pt, split into two equal columns by a 1 px `#282b2e` vertical divider. Each column is centered:
  - **Left column**:
    - Icon: a 44 pt dark squircle holding four tiny agent logos (Claude asterisk, Pi, OpenCode, OpenAI), with a green check badge at the bottom-right.
    - Title `Rex Agent Skill` in 15 pt semibold.
    - Badge `Recommended`: 10 pt semibold, dark text `#15181c` on a gray capsule `#64686e`, height 16.
    - Description, two lines, 12 pt `#8d949b`: `Install to give your agents the ability to fully drive Rex.`
    - Status pill `✓ Installed` (checkmark.circle): green text `#28cf4d` on a dark-green capsule `#11301c`, 13 pt, height 24.
  - **Right column**:
    - Icon: a blue squircle with a white raised hand (`hand.raised.fill`).
    - Title `System Permissions`.
    - Outlined badge `None granted yet`: 10 pt, 1 px border `#8d949b`, transparent fill.
    - Description: `Grant system permissions for a seamless Rex experience.`
    - Button `Grant…`: accent text `#3b8cff` on a dark-blue capsule `#11253f`.
- Navigation: Back + `Continue →`.

### 135 — Manage Permissions sheet (from "Grant…")
- A modal card over the dimmed onboarding window. The window darkens to about 40%, and the onboarding buttons become disabled gray.
- Sheet: 500 × 442 pt, at window x 591–1092, y 118–560. It is **not** centered; it is offset right of center. Fill `#0b0f13`, border 1 px `#23272b` with a `#010101` hairline, radius about 16.
- **Close** button: top-left, a 20 pt circle `#3a3d41` with a white `×`, inset 9.
- Hero: the **Rex Beta app icon**, 78 pt squircle (gradient mascot, with a "BETA" pill at the bottom in white text on purple-blue).
- Title `Manage Permissions`: 24 pt bold, centered.
- **List card**: 460 wide, fill `#0f1217`, 1 px border `#282b2e`, radius 12. Three rows, about 74 pt each, separated by 1 px `#282b2e` inset 12. Each row has:
  - A leading 34 pt rounded-square icon tile (`#1d2025`) with a gray glyph.
  - A title in 13 pt semibold with a trailing small `ⓘ`-style arrow-circle glyph (`arrow.up.forward.circle`, 10 pt gray), meaning "open System Settings".
  - A 12 pt secondary description.
  - A trailing `Grant…` capsule (fill `#1f2227`, white 13 pt text, height 26).
- Rows:
  1. Internal-drive glyph — **Full Disk Access** — `Allows processes running in Rex to open files in protected folders and sandboxed containers.`
  2. Screen-with-record-dot glyph — **Screen & System Audio Recording** — `Allows processes and agents running in Rex to capture the screen, windows, and system audio.`
  3. Bell glyph — **Notifications** — `Allow Rex to notify you when running processes and agents complete tasks or need your attention.`

### 136 — Step 4: Migration
- Hero: a gradient squircle (pink → orange → blue) with a white `···→` (dotted arrow) glyph.
- Title: `Migrate your config to Rex`.
- Subtitle: `Choose your agent to find and migrate your config to Rex.`
- **Card**: 543 × 203 pt, fill `#15181c`, radius 12.
  - A row of agent tiles, 87 × 66 pt each, radius 10, gap 12. Labels are 11 pt `#8d949b`.
    - `Claude Code`: coral `#e65b38` tile with a white starburst (Claude asterisk).
    - `Codex`: white `#f9f9f9` tile with the black OpenAI knot.
    - `OpenCode`: dark gray `#575757` gradient tile with a white square-in-square glyph.
    - `Pi`: off-white `#ede9e6` tile with a black pixel "P" glyph.
  - A vertical divider.
  - **`Skip migration`**: dark tile `#15181c` with a gray `⊘` (circle-slash) glyph, **selected** (2 pt accent ring `#0a84ff`, bold white label).
  - Help text, 12 pt centered, two lines: **`Using another agent?`** (semibold white), then `Copy the prompt and run it any time, in a Rex terminal or any other. Press ⌘↩ to open one beside setup.` (secondary).
  - Button `Copy Prompt`, with a leading copy glyph: capsule fill `#24272d`, text `#c8d0d7`, 13 pt, height 24.
- Navigation: Back + `Continue →`.

### 137 — Step 5: Finish
- Hero: the **Rex Beta app icon** (100 pt, BETA pill) with a green check-circle badge (`#2fbf4a`, 30 pt, white check) at the bottom-right.
- Title: `You're all set`.
- Subtitle: `A few keys worth knowing, from your keymap.`
- **Shortcut card**: 400 × 135 pt, fill `#15181c`, radius 12. Three rows of 48 pt, separated by 1 px `#282b2e` inset 14.
  - Labels are 13 pt medium `#e1eaf1`.
  - Keys are shown as separate **keycaps**: 24 × 20 pt, fill `#3e4146`, radius 5, 11 pt glyph `#a8aeb4`, gap 6.
  - Rows:
    - `Command palette` — [⇧] [⌘] [P]
    - `Switch session` — [⌘] [K]
    - `Split pane` — [⌘] [↩]
- Primary capsule `Start Using Rex`: 149 × 35, `#006ffe`, 17 pt semibold dark label.
- Link: `← Return to Migration` in 13 pt accent `#1a7cff`.

---

## Design tokens (consolidated from 071–137)

### Colors — surfaces
| Token | Hex | Use |
|---|---|---|
| bg.window / chrome | `#0b0f13` | title bar, diagnostics content, sheets (Pair Device, Manage Permissions) |
| bg.pane | `#0f1216` / `#0f1217` | terminal pane, onboarding canvas |
| bg.pane.dimmed | `#080a0c` | terminal while Find is active |
| border.pane | `#22252a` | pane outline (1 px) |
| bg.popover | `#1c1d20` | session switcher, palette, activity, find bar |
| border.popover.inner | `#333436` | 1 px inner stroke |
| border.popover.step | `#212224` | 1 px second stroke |
| border.popover.outer | `#020203` | 1 px outer hairline |
| bg.field (in popover) | `#333436` | search fields |
| bg.field.alt | `#26272a` | activity filter field |
| separator.popover | `#2a2b2d` / `#242528` | list separators |
| bg.tab | `#2a2c30` | tab capsule |
| bg.tab.icon | `#3a3d41` | tab icon tile |
| bg.sessionPill.active | `#1c1d20` | session pill when the switcher is open |
| bg.toolbarButton.pressed | `#1c2125` | eye button pressed |
| bg.sidebar (diagnostics) | `#1c1f22` → `#1c2024` | |
| bg.card (diagnostics) | `#12161a` | |
| separator.card | `#26292d` | |
| bg.inspector | `#131518` | |
| border.inspector | `#2f3134` | |
| bg.inspector.card | `#1a1c1f` | |
| separator.inspector | `#24272a` | |
| bg.titlebarControlPill | `#292e33` / `#313437` | diagnostics toolbar capsules |
| bg.segmented.track | `#1d2125` | Network segmented controls, filter field |
| bg.input (diagnostics) | `#1a1e22`, border `#2d3237` | Method field, JSON payload |
| bg.table.header | `#1a1a1a` | |
| bg.table.stripe | `#1b1b1b` / `#262626` | |
| bg.onboarding.card | `#15181c` | |
| separator.onboarding | `#272a2e` / `#282b2e` | |
| bg.keycap | `#3e4146`, glyph `#a8aeb4` | |
| bg.sheet.listCard | `#0f1217`, border `#282b2e` | Manage Permissions |
| bg.sheet.iconTile | `#1d2025` | |
| bg.button.secondary | `#1f2227` / `#24272d` / `#2a2e33` | Grant…, Copy Prompt, Clear |
| sheet.border | `#23272b` + `#010101` hairline | |
| separator.sheet | `#22262a` | Pair Device header/footer |

### Colors — text
| Token | Hex |
|---|---|
| text.primary | `#e1eaf1` (UI), `#e2eaf1` (terminal fg) |
| text.secondary | `#a0a8b0` / `#a3a4a5` / `#8d949b` |
| text.muted / keys | `#72787e` / `#6b7177` / `#6d7278` |
| text.placeholder | `#6d7278` (popovers), `#5a6066` (mono inputs) |
| text.shortcut (popover) | `#727274`; on a selected row `#b2ccec` |
| text.onAccent (list selection) | `#ffffff` |
| text.onAccent (prominent buttons, diagnostics sidebar selection) | `#0b0f13` / `#0f1217` (dark label on blue) |
| text.link / accent text | `#3b8cff` / `#1a7cff` |

### Colors — accents and status
| Token | Hex | Use |
|---|---|---|
| accent | `#006ffe` | primary buttons, diagnostics sidebar selection, segmented selection |
| accent.listSelection | `#0055bf` | palette/switcher/activity selected row |
| accent.menuHighlight (system) | `#0a63e0` | native menus |
| accent.ring | `#0a84ff` | onboarding selected tile ring (2 pt) |
| accent.tint.bg | `#0b1d33` / `#11253f` / `#0c2547` | tinted accent buttons (Follow, Grant…, Back) |
| status.ok / running / working | `#00bd19` (check fill), `#28cf4d` (dot/text/series) | |
| status.ok.bg | `#11301c` | Installed pill |
| status.danger | `#ff5a5f` text on `#3a2023` | Stop Server |
| status.failure | `#e6585d` | legend |
| find.match | `#f4d722` with dark text | |
| chart.rex | `#0082ff` | |
| chart.windowServer | `#28cf4d` | |
| legend: Ticket | `#8075e6` | |
| legend: Establish | `#d74b25` | |
| legend: Handshake | `#c57a08` | |
| legend: Awaiting data | `#4e5154` | |
| legend: Receiving data | `#11345b` | |
| legend: Request | `#1d79e1` | |
| legend: Event / First byte | `#0f9664` | |
| legend: Snapshot | `#007a00` | |
| legend: APC | `#d24176` | |
| legend: App event | `#919395` | |
| traffic lights | `#f4504e` / `#ffba0d` / `#33bd00` | |
| terminal prompt | user@host `#f5a623`, time `#5b7a99`, ok-check `#c0e36d`, path `#4aa3c0` | |

Status colors not visible in this range: blocked, error, done. Suggested values consistent with the palette are blocked `#ffba0d`/amber, error `#e6585d`, and done `#28cf4d`. These must be confirmed against part 1 or part 3.

### Radii
| Element | Radius (pt) |
|---|---|
| Popover / palette / switcher / activity | 12 |
| Popover row selection | 8 (activity row 10) |
| Search field in popover | 8–9 |
| Find bar | 19 (full capsule) |
| Tab pill / toolbar pills / buttons | full capsule (height/2) |
| Native menu | 10; highlight 6 |
| Pane | 10 |
| Diagnostics card | 10; sidebar selection 8 |
| Inputs | 5–6 |
| Onboarding card | 12; tiles 10–12; selected ring 14 |
| Sheets | 16–18 |
| QR card | 12 |
| Keycaps | 4–5 |
| Legend swatch | 2 |

### Spacing and sizes
| Element | Value (pt) |
|---|---|
| Main window (captured) | 1302 × 760 |
| Title/tab bar height | 46 |
| Pane inset from window | 8 |
| Pane header height | 36 |
| Tab pill height | 30 |
| Popover padding | 6 |
| Popover search field height | 30 |
| Popover row height | 28 |
| Group header row | 24 |
| Palette width | 331, centered, top 75 pt below window top |
| Switcher width | 195 |
| Activity popover width | 301; activity row 44 tall |
| Find bar | 300 × 38, 10 pt from pane top-right |
| Native menu row | 24; separator block about 11 |
| Diagnostics window | 960 × 600 (654 tall with Network/GPU) |
| Diagnostics sidebar | 144 wide, 32 row pitch, selection 124 × 32 |
| Diagnostics content max width | 704; key/value row 39; card inner inset 10 |
| Diagnostics inspector width | 279 |
| Pair Device sheet | 481 × 552; header 76; footer 62; QR 272 |
| Manage Permissions sheet | 500 × 442; permission row about 74 |
| Onboarding cards | 479–543 wide; primary button 30–35 tall; back button 30 circle |

### Typography
- **UI font:** SF Pro (system).
  - 13 pt regular: body, menus, rows
  - 13 pt semibold/bold: names, titles in lists, diagnostics page title
  - 11 pt: captions, sub-labels, section headers in popovers (semibold, gray)
  - 12 pt: secondary descriptions
  - 15 pt: onboarding subtitles
  - 17 pt bold: sheet titles and the RexSync/GPU page title
  - 24 pt bold: Manage Permissions
  - About 26 pt bold: onboarding step titles
  - About 32 pt bold: welcome title
  - 15–17 pt semibold: onboarding primary buttons
- **Mono font:** SF Mono / Menlo.
  - 12 pt terminal text (about 14 pt line height)
  - 13 pt for hashes, commands, method fields, JSON (JSON is 12 pt)
  - 10 pt for timeline lane labels
- **Shortcut glyphs** in popovers: 11–12 pt, secondary color.

---

## Command catalog (every action name seen in 071–137, with default shortcut)

| Command | Default shortcut | Where seen |
|---|---|---|
| New Window | ⌘N | File, Palette |
| New Session | ⇧⌘N | File, Palette, Switcher |
| Add Remote Host… | — | File, Palette (›), Switcher |
| New Tab | ⌘T | File, Palette, toolbar + |
| Go to Directory… | ⇧⌘G | File, Palette (›) |
| Close | ⌘W | File |
| Close Tab | ⌥⌘W | File, Palette, Tab context |
| Close Session | — | File, Palette |
| Close Window | ⇧⌘W | File |
| Undo / Redo | ⌘Z / ⇧⌘Z | Edit |
| Cut / Copy / Paste | ⌘X / ⌘C / ⌘V | Edit, Terminal context (Copy, Paste) |
| Delete | — | Edit |
| Select All | ⌘A | Edit |
| Insert Path… | ⌃⌘I | Edit |
| Find… | ⌘F | Edit ▸ Find |
| Find Next | ⌘G | Edit ▸ Find |
| Find Previous | — | Edit ▸ Find |
| Writing Tools: Show Writing Tools, Proofread, Rewrite, Make Friendly, Make Professional, Make Concise, Summarize, Create Key Points, Make List, Make Table, Compose… | — | Edit (system) |
| AutoFill: Contact…, Passwords…, Credit Card… | — | Edit, Terminal context |
| Start Dictation | fn D | Edit |
| Emoji & Symbols | fn E | Edit |
| Command Palette… | ⇧⌘P | View, toolbar ⌘, onboarding keymap |
| Change Session… (Switch session) | ⌘K | View, Palette, onboarding keymap |
| Refresh Sessions | ⌘R | View, Palette |
| Split Left | ⇧⌘← | View ▸ Pane, Terminal context |
| Split Right | ⌘D | View ▸ Pane, Terminal context, pane header |
| Split Up | ⇧⌘↑ | View ▸ Pane, Terminal context |
| Split Down | ⇧⌘D | View ▸ Pane, Terminal context, pane header |
| Split Best Fit (Split pane) | ⌘↩ | View ▸ Pane, onboarding keymap |
| Float Pane | ⌥⌘↩ | View ▸ Pane, Terminal context, pane header |
| New Floating Pane | — | View ▸ Pane |
| Minimize Floating Window | ⌥⌘M | View ▸ Pane |
| Minimize Floating Windows | ⌥⇧⌘↩ | View ▸ Pane |
| Zoom Pane | ⇧⌘↩ | View ▸ Pane, Terminal context, pane header |
| Focus Left / Right / Up / Down | ⌥⌘← / ⌥⌘→ / ⌥⌘↑ / ⌥⌘↓ | View ▸ Pane |
| Focus Previous Pane / Focus Next Pane | ⌘[ / ⌘] | View ▸ Pane |
| Move Pane Left / Right / Up / Down | ⌥⇧⌘← / ⌥⇧⌘→ / ⌥⇧⌘↑ / ⌥⇧⌘↓ | View ▸ Pane |
| Close Pane | — | Terminal context, pane header × |
| Reset Terminal | — | Terminal context |
| Change Theme… | — | View ▸ Customize View |
| Color Scheme: Auto / Light / Dark | — | Customize View |
| Toolbar Layout: Above / Left Side / Right Side; Always Show / Show on Hover / Hidden | — | Customize View |
| Pane Style: Comfortable / Compact; Pane Headers: Always Show / Show on Hover / Hidden | — | Customize View |
| Interface Style: Classic / Glass; Tint with theme | — | Customize View |
| Reset Font Size | ⌘0 | View |
| Increase Font Size | ⌘+ | View |
| Decrease Font Size | ⌘− | View |
| Toggle Sidebar | ⌘/ | View |
| Show Activity | ⌘. | View, toolbar eye |
| Focus Tab Filter | — | View |
| Reveal Toolbar | ⌥⌘T | View |
| Reveal Pane Header | ⌥⇧⌘T | View |
| Enter Full Screen | fn F | View |
| Minimize | ⌘M | Window |
| Minimize All | — | Window |
| Zoom | — | Window |
| Fill | ⌃fn F | Window |
| Center | ⌃fn C | Window |
| Move & Resize: Left ⌃fn←, Right ⌃fn→, Top ⌃fn↑, Bottom ⌃fn↓, Top Left, Top Right, Bottom Left, Bottom Right, Left & Right ⌃⇧fn←, Right & Left ⌃⇧fn→, Top & Bottom ⌃⇧fn↑, Bottom & Top ⌃⇧fn↓, Quarters, Return to Previous Size ⌃fn R | as listed | Window (system) |
| Full Screen Tile: Left of Screen, Right of Screen | — | Window (system) |
| Rex Beta Diagnostics | ⇧⌘, | Window |
| Copy Version Info | — | Window |
| Copy Debug Info | — | Window |
| Show Previous Tab | ⌃⇧⇥ | Window |
| Show Next Tab | ⌃⇥ | Window |
| Move Tab Backward | ⌃⇧↑ | Window |
| Move Tab Forward | ⌃⇧↓ | Window |
| Move Tab Left | ⌃⇧↑ | Tab context |
| Move Tab Right | ⌃⇧↓ | Tab context |
| Previous Session | — | Window, Palette |
| Next Session | — | Window, Palette |
| Bring All to Front | — | Window |
| Remove Window from Set | — | Window |
| Rex Help | ⌘? | Help |
| Send Rex Beta Feedback to Apple | — | Help |
| Rename Session | — | Palette (›) |
| Rename Tab / Rename Tab… | — | Palette (›), Tab context |
| Restore Default Title | ↩ (in Rename Tab) | Rename Tab page |
| Mute Tab | — | Tab context |
| Move Tab to New Window | — | Palette |
| Collapse Other Sessions | — | Palette |
| Switch to session N | ⌘1 … ⌘9 | Session Switcher |
| Change Keybinding (palette footer) | ⌘↩ | Palette footer |
| Action (run selected) | ↩ | Palette footer |
| Check for Updates… | — | Status-bar menu |
| Settings… | ⌘, | Status-bar menu |
| Quit Rex Beta | ⌘Q | Status-bar menu |
| Stop Server | — (toolbar ■ in Diagnostics) | Diagnostics ▸ Rex Server, Settings ▸ Server (`Stop Server…`) |
| Pair / Pair Device | — | Settings ▸ Server |
| Send (API invoke) / Clear (calls, events) / Refresh (attached clients) | — | Diagnostics ▸ Rex API |
| Record / Record from Launch / Clear / Follow / Slowest first | — | Diagnostics ▸ Network |
| Open terminal beside setup (onboarding) | ⌘↩ | Onboarding migration help text |
| Copy Prompt | — | Onboarding migration |
| Grant… (Full Disk Access, Screen & System Audio Recording, Notifications) | — | Onboarding permissions |
| Skip for now / Continue / Start Using Rex / Return to Migration | — | Onboarding |
