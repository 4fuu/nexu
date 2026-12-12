# Rex Beta: design spec, part 1 (screenshots 001–070)

Source: `rex-beta-ui-2026-11-10/screenshots/001…070`. These are Rex Beta 0.1.0 (1932), Bleeding Edge channel, Rex Server 0.1.0-preview.15, captured 2026‑11‑10 in macOS dark appearance. Only the screenshots were used. No source code was read.

## 0. Conventions and scale

- **Scale: 1×. 1 screenshot pixel = 1 pt.** These are not @2x captures. Menu crops such as 076×074 px for a 3-item menu imply about 22 pt rows, and a 12 pt Menlo terminal line measures 14 px. Every number below is in points.
- The window captures include the macOS drop shadow, with about 56 px of transparent margin at left and right and about 38 px at the top. Coordinates written as `x=…` are raw image coordinates. Sizes are already corrected for the shadow.
- Colors were sampled directly from pixels with PIL. They are sRGB hex values as rendered, so translucent surfaces show their composited result over the dark background.
- The UI font is the system font (SF Pro). The terminal and code font is Menlo, the user's configured terminal font. Hex values and `index:`/`key:` parameters use a monospaced font (SF Mono/Menlo).
- Only the **dark** appearance of the app chrome was captured. The only light surface in this range is the light theme editor sheet (019/020), which renders in light appearance because a light theme is being edited.
- Several captures (007, 008, 011, 016, 018) have a stale tooltip ("Server Version 0.1.0-preview.15 / API Version Revision 13") stuck over the page title. It is a capture artifact. The page title underneath is the category name ("Interface", "Tabs", "Panes", "Interface", "Themes").

---

## 1. Main window, 001-main-terminal

**Surface:** the primary terminal window. Window title (from the capture log): `shuv@shuvbot:~ - lunar-basin`, in the form `<active tab title> - <session name>`.

### 1.1 Window frame
- Window: about **1302 × 760 pt** (image x 56→1358, y 38→797). macOS window corner radius about 10–12 pt. Outer 1 pt border `#23272B`.
- Window/chrome background (toolbar area and the gutter around the pane): **`#0B0F13`**.
- The toolbar is **unified with the titlebar**. There is no separate titlebar or divider. The toolbar strip is **46 pt** tall (y 38→84).

### 1.2 Toolbar (layout "Above")
Left to right, all vertically centered at about y = 23 pt from the window top:
1. **Traffic lights**: standard macOS buttons, about 14 pt diameter. Centers are at 23, 46 and 69 pt from the window's left edge, 23 pt pitch. Colors are close `#F4504E`/`#EF4442`, minimize `#FFB80E`, zoom `#00B800`/`#30BD00`.
2. **Session switcher** (label button, no background) starting about 99 pt from the left edge:
   - Icon: a stacked-rectangles glyph (SF Symbol `square.stack`‑like: a rectangle with two thin lines stacked above it), about 14 pt, color `#A2A9AF`.
   - Text **"lunar-basin"** (the session name), SF 13 pt **semibold**, color `#A2A9AF` (muted, because it is not the focused tab). Icon-to-text gap about 10 pt.
3. **Tab pill** (the single open tab, active) at x 273→512, so **240 × 30 pt**, about 24 pt after the session label:
   - Fully rounded capsule (radius 15). Fill **`#2A2C30`**. 1 pt top/bottom edge highlight `#3E4044`/`#3C3F42`.
   - Leading tab icon: a 20 × 18 pt dark rounded square (radius about 4, fill `#26282C`→`#2A2C30` with a faint border), holding a green terminal-prompt glyph `>_` (`#65C26D`). This is the "shell icon".
   - Title **"shuv@shuvbot:~"**, SF 13 pt regular, `#E1EAF1`, starting 14 pt after the icon.
   - Trailing close button **"×"** (thin xmark, about 9 pt, `#A5ABB0`) about 16 pt from the right end of the pill.
   - Padding: about 12 pt from the left edge of the pill to the icon.
4. Flexible space.
5. Right-side toolbar buttons, plain glyphs with no background, color **`#A3A9AF`**, about 16 pt glyphs, centers about 34 pt apart, the last one about 23 pt from the right window edge:
   - **Eye** (SF Symbol `eye`): toggles activity / visibility of agents (exact meaning not shown).
   - **Command key ⌘** (SF Symbol `command`): opens the Command Palette (⇧⌘P).
   - **Plus +** (SF Symbol `plus`): new tab (⌘T).

### 1.3 Pane
- A single pane inset **8 pt** from the window edges on left, right and bottom, starting directly below the toolbar (x 64→1349, y 84→789).
- Pane background **`#0F1217`** (the terminal background of theme Merino Dark). Pane border 1 pt **`#22252A`**, corner radius about **6 pt**.
- **Pane header** (Pane header behavior = "Always show"), about **28 pt** tall, same background as the pane (Include pane header = on extends the bg). No divider under the header.
  - Leading icon `>_` (SF Symbol `apple.terminal`-like prompt glyph, white `#E1EAF1`, about 11 pt) at 13 pt from the pane's left edge.
  - Title **"shuv@shuvbot:~"**, SF 13 pt regular, `#E1EAF1`, about 6 pt after the icon.
  - Trailing pane action icons, 24 pt pitch, about 14 pt glyphs:
    1. Split vertical (a rectangle with a vertical divider, `rectangle.split.2x1`), **enabled**, `#595E63`.
    2. Split horizontal (`rectangle.split.1x2`), **enabled**, `#595E63`.
    3. Float / duplicate (two overlapping squares, `square.on.square`), **disabled**, nearly invisible `#1C1F24`.
    4. Zoom (diagonal expand arrows `arrow.up.left.and.arrow.down.right`), **disabled**, `#1C1F24`.
    5. Close (xmark), **disabled**, `#1C1F24`.
    Zoom and close are disabled because there is only one pane. Enabled icons are low-contrast grey and presumably brighten on hover.
- **Terminal content** starts at y = 128, so about 44 pt below the pane top (28 pt header plus about 16 pt top padding). Left padding is **10 pt** (Minimum size horizontal = 10). Font Menlo 12 pt, **line height 14 pt**, foreground `#E1EAF1`.
  - Content shown: `Last login: Tue Nov 10 23:46:47 on ttys000` / `You have mail.` / a Powerlevel10k-style prompt: Apple logo (`#D6DFE6`), thin chevron `>`, house icon plus `~` in teal `#397E90`. Right prompt: `✔` lime `#C0E36D`, `<` chevron, **`shuv@shuvbot`** bold orange `#F4A63B`, `<`, `23:47:29` slate `#4D6D82`-ish, clock icon. This is shell output and not part of the app design, but it shows true-color rendering.

---

## 2. App menu, 002-menu-rex-beta

**Reached by** clicking the app name "Rex Beta" in the macOS menu bar. Standard NSMenu (system vibrancy, dark).

Items, with separators shown as `—`:
| Item | Shortcut | Notes |
|---|---|---|
| About Rex Beta | | |
| Check for Updates... | | |
| — | | |
| ⚙ Settings... | ⌘ , | Leading gear-in-circle icon (SF `gearshape`), shortcut shown as "⌘ ," |
| — | | |
| Services | ▸ | Submenu |
| — | | |
| Hide Rex Beta | ⌘H | |
| Hide Others | ⌥⌘H | |
| Show All | | |
| — | | |
| Quit Rex Beta | ⌘Q | |

Menu metrics: rows about 24 pt, SF 13 pt, separators inset about 10 pt, menu corner radius about 10 pt (macOS 14+ style), translucent dark material (`#2B3B46`→`#333335` composited over the wallpaper).

## 3. Services submenu, 003-menu-rex-services

This is the system Services submenu, not app-specific; it shows the user's system services. Hovered row highlight is **accent blue `#0A64F0`-ish** with white text, row radius about 5 pt.
- Section "Development": Activity Monitor (highlighted), Allocations & Leaks, File Activity, System Trace (each with an Instruments icon).
- Section "Shortcuts": Lights 1%, Lights 100%, Turn Text Into Audio.
- — separator — Services Settings...

## 4. About window, 004-about-rex-beta

**Reached by** Rex Beta ▸ About Rex Beta. A small standard NSPanel in system dark appearance (window id differs from main).
- Window about **280 × 245 pt**, background **`#1B1B1B`** (system window background, not the Rex palette), radius about 10. Only the close traffic light is colored. Minimize and zoom are disabled grey `#474747`.
- Centered vertical stack:
  - App icon, about 64 pt, top about 40 pt. A stylized creature/flame with a gradient from orange `#FF7216` through pink `#F25381` to magenta/purple `#C551FB` on a transparent background.
  - **"Rex Beta"**: SF 14 pt **bold**, `#DCDCDC`.
  - **"Version 0.1.0 (1932)"**: SF 11 pt **medium**, `#D8D8D8`.
  - **"Bleeding Edge"**: SF 11 pt, secondary `#9A9A9A`.
  - **"Rex Server 0.1.0-preview.15"**: SF 11 pt, secondary.
  - Button **"Copy Version Info"** with a leading doc-on-doc icon (SF `doc.on.doc`). Height 22 pt, fill `#2D2D2D`, radius 6, SF 12 pt text `#DFDFDF`, about 16 pt below the text block.

---

## 5. Settings window: common shell

**Reached by** Rex Beta ▸ Settings… (**⌘,**). Window title format: `Settings - <Page>` (e.g. "Settings - Server").

### 5.1 Geometry
- Window about **816 × 850 pt** (x 56→872, y 38→888). Corner radius about 12. Border `#23272B`/`#272A2E` (1 pt).
- **Sidebar**: full height, **214 pt** wide (x 57→270), background **`#0F1217`**. The traffic lights sit in the sidebar at y≈63 (window top + 25), first light at x = window + 26.
- **Detail area**: background **`#0B0F13`**, from x = 271 to the right edge (about 600 pt wide).
- **Detail toolbar** (inline in the titlebar), about 52 pt tall, no divider:
  - **Back/forward segmented pill** at x 279→352 (**73 × 35 pt**). Capsule with radius 17.5, fill `#292E33`, top highlight `#50565A` and bottom `#4F555C`. Two chevrons ‹ and ›, about 14 pt, separated by a 1 pt vertical divider (`#5B6166`). Enabled chevron is `#E1EAF1`. Disabled chevron (forward, usually) is `#5D6268`. Back is disabled (grey) on top-level pages (005, 006) and enabled after navigating.
  - **Page title** at x = 365, SF **15 pt bold**, `#E1EAF1` (e.g. "Server", "Interface", "Terminal", "Advanced Font Settings").
  - Optional trailing button: on Shortcuts, a **36 pt circular "…" (ellipsis) button**, fill `#292F33`, white dots, at the far right (center x≈845).
- **Content column**: cards span x 291→851, so **560 pt wide**, with 20 pt margins on both sides of the detail area. Content scrolls under the toolbar. An overlay scrollbar appears at x≈866 (thin, `#5B5F64`-ish thumb about 5 pt wide) when the content is long.

### 5.2 Sidebar contents
1. **Search field** at x 66→260, y 102→129: **194 × 28 pt**, radius 8, fill **`#202328`**, no visible border. Leading magnifier glyph (`#767C81`, 13 pt) at 10 pt inset. Placeholder **"Search Settings"** SF 13 pt `#767C81`.
2. **Server row** (2-line account-style row) at y 142→181, **40 pt** tall, x 66→260, radius about 8. Background `#191D22` (always tinted, like a status card). Content: Rex app icon in a **28 pt circle** (rainbow gradient, pink/orange/blue, with the white creature glyph), title **"Server"** SF 13 pt semibold `#E1EAF1`, subtitle **"Running"** SF 11 pt `#8A9096`.
3. Gap of 14 pt.
4. Group A:
   - **Interface**: icon is a dark rounded square (fill `#333435`) with three traffic-light dots (red, yellow, green) at the top and a 2-column window grid.
   - **Themes**: icon is a conic rainbow gradient square (cyan `#00C2F0` … orange `#FF541C`) with a cream palette glyph (`#F9EDC3`).
5. Gap of 12 pt.
6. Group B:
   - **Terminal**: dark green-black square (`#31402E`→`#192116`) with a green `>_` prompt.
   - **Shortcuts**: grey square (`#5F5F5F`→`#434649`) with a white **⌘** glyph.
   - **Integrations**: dark square (`#313233`) with a pink→purple→blue gradient puzzle-piece/plug glyph.
   - **Notifications**: red-orange gradient square (`#FF7858`→`#FF3B22`) with a white bell outline (badge dot style).
   - **Remote Hosts**: magenta-purple gradient square (`#D64DFE`→`#AB00FF`) with a white globe.
7. Gap of 12 pt.
8. Group C:
   - **Developer**: blue-grey gradient square (`#A9B9C0`→`#93ABB5`) with a white hammer.
- Sidebar row: **32 pt** tall, pitch 32 pt. Icon **20 × 20 pt** with radius 5 at x = 72 (6 pt inset inside the row). Label at x = 100, SF 13 pt, `#E1EAF1`.
- **Selected row**: fill **`#191D22`**, radius **8 pt**, x 66→260. The label becomes **semibold** (e.g. "Interface", "Terminal"). There is no accent color on selection.
- Sub-pages (Tabs, Panes, Advanced Font Settings, Working/Blocked/Error/Done) keep their parent highlighted in the sidebar (Interface, Terminal, Notifications).

### 5.3 Grouped content (inset-grouped "card" form style)
- **Section header**: SF **13 pt bold/semibold**, `#E1EAF1`, at x = 301 (10 pt inside the card edge). 8 pt above the card. About 24–28 pt gap above the header from the previous card.
  - An optional section subtitle under the header in SF 11 pt `#8A9096` (e.g. "How status from processes and agents is handled").
  - An inline suffix in secondary color is possible, e.g. "Dark Mode **— Active**".
- **Card**: fill **`#12161A`**, radius **10 pt**, no border. Horizontal padding 10 pt.
- **Row separators**: 1 pt **`#26292D`**, inset 10 pt from both card edges.
- **Row heights**: single-line row **39 pt**; row with subtitle **45–46 pt**; 3-line descriptions grow taller.
- **Row label**: SF **13 pt regular**, `#E1EAF1`. **Row description** (subtitle): SF **11 pt**, **`#8A9096`** (secondary), 1–2 pt below the label.
- **Footnote under a card** (help text): SF 11 pt, `#8A9096`, at x = 301, 8 pt below the card, wraps at the card width.
- **Disclosure rows** (navigate to a sub-page): label plus a trailing **›** chevron `#5B5F64`, about 9 pt, 14 pt from the right edge.

### 5.4 Controls (dark)
- **Toggle switch**: **36 × 20 pt** capsule. ON track **`#0676FD`** (system accent blue), knob white `#FFFFFF` 16 pt with a soft shadow. OFF track **`#292D30`** with a white knob on the left. When the window is inactive or a popover steals key focus, ON tracks render grey (`#5A5E63`-ish), as seen in 023/024/028. Right edge aligned 10 pt inside the card.
- **Pop-up button** (borderless, value-on-right style): value text SF 13 pt `#E1EAF1` followed by an **up/down chevron badge**, a 20 pt circle with fill `#2D3237`/`#33383C` containing `chevron.up.chevron.down` (`#E1EAF1`, 9 pt). Trailing edge 10 pt from the card edge. When disabled or inactive the value is `#8A9096` and the badge is `#3A3F44`.
- **Pop-up menu** (opened): NSMenu, dark translucent material (`#2D3237`→`#30353A` composited), radius about 8, 1 pt inner border `#5F646A` at the top. Rows 24 pt, SF 13 pt `#E1EAF1`. **Selected/hover row: accent `#0069FF`** with white text, radius 5, inset 5 pt. The current value has a leading **✓**. The menu opens positioned so the checked item overlays the button.
- **Segmented control** (pill style): track fill **`#24282C`**, radius 14 (fully rounded), **28 pt** tall. Selected segment fill **`#41464B`**, radius 12, about 2 pt inset. Segment text SF 13 pt `#DEDEDF` (selected `#E2E3E3`, slightly bolder). Optional leading SF Symbol per segment.
- **Text field**: height 22–24 pt, fill **`#1C1D20`**, 1 pt border **`#2B2D30`**, radius 5–6. Text SF 13 pt `#E1EAF1`. Placeholder `#5B5F64`. **Focus ring**: 3 pt `#094389` (dark-blue halo) with an inner `#144D93`/`#164F95` line, radius about 7.
- **Push button (secondary)**: capsule, height **22–24 pt**, fill **`#22262A`**, text SF 13 pt `#E1EAF1`, horizontal padding 10–12 pt, radius 11–12 (fully rounded). Examples: "Choose…", "Sign Out...", "Import", "Add...", "Add Origin", "Add Remote Host...".
- **Destructive button**: "Stop Server..." has fill **`#3A2023`**, text **`#FF5658`**, capsule 24 pt.
- **Primary button**: "Pair" has fill **`#0676FD`/`#0A84FF`** with white text and a leading QR-code glyph.
- **Icon-only button** (copy): 36 × 24 pt capsule, fill `#22262A`/`#1C2125`, `doc.on.doc` glyph `#E1EAF1`.
- **Info button**: a ⓘ circle glyph, 12 pt, `#8A9096`. Shows a popover on click or hover (see 006).
- **Stepper field**: composite of a text field (`#1C1D20` fill, `#2B2D30` border, radius 5) with an optional leading SF Symbol (muted `#5B5F64`), a number, and a trailing NSStepper (`chevron.up`/`chevron.down` stacked in a 13 × 22 pt rounded rect, fill `#4D4E50` around the arrows).
- **Slider**: track 4 pt, filled portion **`#176EDA`**, remaining `#5B5F64`. Knob is a white **vertical pill about 10 × 18 pt**. Tick marks are small dots (`#5B5F64`) below the track.
- **Link button**: text in accent `#0A84FF`/`#0073FF`, no background (e.g. "Show Details", "Hide Details", "+ New").

---

## 6. Settings ▸ Server, 005-settings-overview

Title "Server". The back button is disabled.

**Card 1 (status)**, 56 pt tall, y 102→157:
- Rex app icon in a 28 pt circle (rainbow) at x = 303.
- **"Rex Server"**: SF 13 pt **semibold** `#E1EAF1`.
- **"Running for 10m"** SF 11 pt `#8A9096`, followed by an ⓘ info button.
- Trailing button **"Stop Server..."** (destructive capsule: bg `#3A2023`, text `#FF5658`, 101 × 24 pt).

**Card 2 (address)**, 45 pt tall, y 168→212:
- Label **"Remote Address"**, subtitle **"https://shuvbot-rex.tail586a6d.ts.net"** (SF 11 pt secondary).
- Trailing: a copy icon button (doc.on.doc, 36 × 24 capsule `#22262A`), 8 pt gap, then the **"Pair"** primary button (blue `#0676FD` capsule, 68 × 24, leading `qrcode` glyph, white SF 13 pt).

**Section "Tailscale"**, card y 269→540:
1. Row (56 pt): circular icon, a dark 32 pt circle (`#22262A`) containing the Tailscale 3×3 dot-grid glyph (white/grey dots). Title **"Signed in to Tailscale"** (13 pt semibold) and subtitle **"Signed in as shuv1337@github"**. Trailing button **"Sign Out..."**.
2. **Serve over Tailscale**: "Connect to your local Rex server over your Tailnet." Toggle **ON**.
3. **Limit access to your Tailscale account**: "Rex will verify the caller is signed in as shuv1337@github." Toggle **ON**.
4. **Tags**: trailing value **"None"** (`#8A9096`) followed by a **?** help circle button (`questionmark.circle`).
5. **Control Server**: trailing **"Tailscale"** (secondary) and a ? help button.
6. **Preferred Hostname**: "Used to generate the Tailscale address." Trailing **text field** (x 523→842, about 320 × 24) with value **"shuvbot-rex"**.

**Section "Client Info"**, card y 597→683:
1. **Label**: text field x 373→842 (469 × 22), placeholder/value **"shuvbot"** in placeholder grey `#5B5F64`. It is the default from the hostname, so it renders as a placeholder.
2. **Remote Control**: "Let Rex and other clients perform actions in this app." Toggle **ON**.

## 7. Server info popover, 006-settings-server-details

**Reached by** clicking (or hovering) the ⓘ next to "Running for 10m". A small popover/tooltip with an arrow pointing down at the ⓘ:
- About 215 × 56 pt, radius about 12, translucent dark fill (`#3A3D42` at about 90%) with a 1 pt light border `#5C6166`.
- Two rows, right-aligned keys and left-aligned values:
  - **"Server Version"** (secondary `#A8AEB4`, SF 12 pt) → **"0.1.0-preview.15"** (`#E1EAF1`)
  - **"API Version"** → **"Revision 13"**

---

## 8. Settings ▸ Interface, 007-settings-interface (top) and 016-settings-interface-lower (scrolled)

Title "Interface".

**Section "Appearance"**, card y 128→303:
- A two-part tile picker inside the card:
  - Caption **"Color scheme"** (SF 12 pt `#8A9096`) above three tiles. Caption **"Interface style"** above two tiles, separated from the first group by a 1 pt vertical divider `#26292D`.
  - **Tile**: **92 × 72 pt**, radius **10**. Background is a deep-blue abstract wallpaper image (`#003168`→`#004A91` diagonal facets). The selected tile has a **2 pt accent ring `#0073FF`** with a 1 pt gap (ring radius 12). Label under each tile in SF 11 pt: selected label **bold `#E1EAF1`**, unselected `#8A9096`.
  - Color scheme tiles:
    - **Auto** (selected): a mini window, left half white and right half dark, split diagonally, with traffic-light dots and 3 pane rectangles.
    - **Light**: a white mini window (`#F8F8F8`) with traffic lights and pane outlines.
    - **Dark**: a black mini window (`#0B0F13`) with pane outlines.
  - Interface style tiles:
    - **Classic** (selected): a solid near-black circle (`#06080B`, about 40 pt) on the blue wallpaper.
    - **Glass**: a translucent dark-grey circle (`#1F2328`-ish with a light rim) on the blue wallpaper (a Liquid Glass look).
- Row **Tint with theme**: toggle **ON**.

**Section "Toolbar"**:
1. **Toolbar layout**: segmented control with 3 segments, each with a leading glyph:
   - **"Above"** (selected; glyph: rectangle with a top bar, `rectangle.topthird.inset`-like)
   - **"Left Side"** (glyph: rectangle with a left sidebar, `sidebar.left`)
   - **"Right Side"** (glyph: `sidebar.right`)
   - Control x 550→843, 28 pt tall.
2. **Toolbar behavior**: pop-up, value **"Always show"**. Options (014): **Always show** ✓, **Show on hover**, **Hidden**.
3. **Customize tabs**: disclosure ›, opens the Tabs page (008).

**Section "Panes"**:
1. **Pane style**: segmented control. **"Comfortable"** (selected; glyph: 2×2 grid of rounded squares, `square.grid.2x2`) and **"Compact"** (glyph: tight 2×2 grid `squareshape.split.2x2`).
2. **Pane header behavior**: pop-up **"Always show"**. Options (015): **Always show** ✓, **Show on hover**, **Hidden**.
3. **Customize panes**: disclosure ›, opens the Panes page (011).

**Section "Gestures"**:
- **Use trackpad gestures**: "Pinch to zoom panes and swipe to toggle the sidebar." Toggle **ON**.

**Section "Animation"**:
- **Animation style**: segmented control, text-only: **"Snappy"** (selected) | **"Natural"** | **"Off"**.

**Section "App Icon"** (016):
- Card containing 3 tiles on the blue wallpaper background, radius 10:
  - **Default** (selected, accent ring), wide tile (**260 × 74 pt**) showing three icon variants side by side: a light/pink-gradient "BETA" icon, a black "BETA" icon, and a dark-blue/grey translucent "BETA" icon (the Dynamic set: light, dark, tinted). Label **"Default"** bold, then **" — Dynamic"** in secondary.
  - **Bright**: a white-background icon with the colorful creature and a "BETA" ribbon. Label "Bright".
  - **Twilight**: a purple/indigo background icon with the creature. Label "Twilight".
  - Each app icon is about 40 pt, squircle radius about 9, with a "BETA" plate at the bottom (pink/purple fill, white caps text about 6 pt).
- **Show app icon**: pop-up **"Dock and menu bar"**. Options (017): **Dock and menu bar** ✓, **Dock only**, **Menu bar only**.
- Separate card: **Show window on launch**, toggle **ON**.

## 9. Settings ▸ Interface ▸ Tabs, 008-settings-customize-tabs

**Reached by** Interface ▸ Customize tabs ›. Title "Tabs" (under the stale tooltip). The back chevron is enabled.

**Section "Tab behavior"**:
- **Tabs fill available space**: toggle **OFF**.

**Section "Tab icons"**:
- **Live preview strip**: an inset well (x 297→845, about 548 × 52, radius 8, fill `#0B0F13`, 1 pt border `#202529`) showing two sample tabs:
  - Active tab pill **"Feature work"** (capsule 30 pt tall, fill `#2A2C30`, border `#3B3D41`, text `#E1EAF1`).
  - Inactive tab **"Code review"** (fill `#1C1D20`, text `#A7ADB3`).
  - Each has stacked icons: a dark rounded-square shell icon with a green `>_` (`#569B5D`), overlapped by two narrow vertical colored "card" chips, pink/red `#FF516C` and blue `#008BFF`. These are the program/agent icons stacked behind the shell icon.
- **Show tab icons**: slider with **6 tick marks** (values 0…5), current value **3**. The numeric value "3" is shown to the right (SF 12 pt `#8A9096`). Track about 160 pt (x 665→825).
- **Use color for tab icons**: pop-up **"Always"**. Options (009): **Always** ✓, **For active panes**, **For active tabs**, **Never**.
- **Shell icon theme**: pop-up **"Default"**. Options (010): **Default** ✓, **Use theme**, **Use theme accent**.

## 10. Settings ▸ Interface ▸ Panes, 011-settings-customize-panes

**Reached by** Interface ▸ Customize panes ›. Title "Panes".

**Section "Padding"**:
1. **Minimum size**: two stepper fields side by side, right-aligned:
   - Horizontal: leading glyph **↔** (`arrow.left.and.right`, muted), value **10**, stepper.
   - Vertical: leading glyph **↕** (`arrow.up.and.down`), value **6**, stepper.
   - Each field about 68 × 24 pt with a 6 pt gap.
2. **Fill with program colors**: "Extends background colors into the padding area." Pop-up **"Automatic"**. Options (012): **Off**, **Automatic** ✓, **Always**.
3. **Include pane header**: "Extends the background color into the pane headers." Toggle **ON**.

**Section "Active Pane"**:
- Card 1: **Highlight active pane edges**, toggle **OFF**.
- Card 2:
  - **Fade inactive panes**: pop-up **"Surface & Content"**. Options (013): **Off**, **Surface**, **Content**, **Surface & Content** ✓.
  - **Fade panes for inactive windows**: toggle **ON**.

**Section "Splits & Focus"**:
- **Autobalance splits**: toggle **ON**.
- **Focus follows mouse**: toggle **OFF**.

## 11. Pop-up menus 009, 010, 012, 013, 014, 015, 017
These are covered inline in sections 8–10. They are all the same NSMenu style: dark material, about 24 pt rows, the selected item has a ✓ and an accent `#0069FF` highlight under the cursor.

---

## 12. Settings ▸ Themes, 018-settings-themes

Title "Themes".

**Section "Light Mode"**. Header row trailing link button **"⊕ New"** (a `plus.circle` glyph plus text, accent `#0073FF`, SF 13 pt).
- Card: two captions, **"Default"** (above the first tile) and **"Built-in"** (above the rest), SF 12 pt `#8A9096`. A 1 pt vertical divider separates Default from Built-in. The tile row scrolls horizontally and is clipped at the card edge.
- **Theme tile**: **112 × 62 pt**, radius **10**, filled with the theme's background, 1 pt border `#282B2E` (dark) or none (light). Contents:
  - Top-left **"Aa"** in the theme foreground (SF about 18 pt regular).
  - Center **"~/"** chip: a rounded rect (about 26 × 20, radius 4) filled with the theme's selection/cursor-text color, with "~/" in mono bold.
  - Right: a **cursor bar**, a vertical pill about 10 × 20 pt in the cursor color with a small underscore notch.
  - Bottom: a row of **8 overlapping circular swatches**, 12 pt each at a 12 pt pitch (slight overlap), showing ANSI colors 0–7.
  - Selected tile: **2 pt `#0073FF` ring**, 1 pt gap. Name label under the tile in SF 11 pt: selected **bold `#E1EAF1`**, others `#8A9096`.
- Light tiles shown: **Merino Light** (Default, selected), **Alpine Milk**, **Buttercream Diner**, **Coastal Linen**, **Glaci…** (clipped; likely "Glacier…").
  - Merino Light: bg `#FFFFFF`, fg `#1C2024`, cursor `#0050F4`, "~/" chip `#1C2023` with white text. Swatches: `#20242A #D60022 #005F0E #9B4D00 #0050F4 #7337E1 #00757D #626B75`.
  - Alpine Milk: bg near-white `#F8FAFC`, chip light blue `#CEE2F7`, cursor blue.
  - Buttercream Diner: bg cream `#FFF3D6`-ish, chip `#F5D98F` amber, cursor orange-red `#D9502E`.
  - Coastal Linen: bg linen `#FAF3E8`, chip `#BFE0E6`, cursor teal `#00839A`.
- Row **Use extended theme palette**: toggle **ON**.

**Section "Dark Mode — Active"**: "— Active" is in secondary grey, meaning the app is currently in dark mode. Trailing link **"⊕ New"**.
- Tiles: **Merino Dark** (Default, selected), **Abyssal Trench**, **Basalt Shore**, **Cathode Amber**, **Charco…** (clipped; likely "Charcoal…").
  - Merino Dark: bg **`#0F1217`**, fg **`#E1EAF1`**, cursor **`#006FFF`**, "~/" chip `#E2EAF1` (light) with dark text. Swatches: `#3F454F #FF5657 #00BE19 #D68C00 #3499FF #B276FF #00C6D3 #A7B1BC`.
  - Abyssal Trench: bg `#0C1A26` (deep navy), fg `#7290A1`, chip `#18222C`, cursor `#00EAB6` (aqua).
  - Basalt Shore: bg `#1A1D1F` (charcoal), chip `#233230`, cursor mint `#5FD3B5`.
  - Cathode Amber: bg `#1A140D`, fg amber `#F0A04B`, chip brown `#4A3418`, cursor `#FFA500`.
- Row **Use extended theme palette**: toggle **ON**.

**Section "Import Theme"**:
- Row **"Import a Ghostty or iTerm theme file"**, description **"Themes are matched to an appearance based on their background color."** Trailing button **"Import"**.

## 13. Theme editor sheet: light, 019-new-light-theme-editor

**Reached by** Themes ▸ Light Mode ▸ ⊕ New. A modal **sheet** over the dimmed Settings window. The sheet renders in **light appearance**, tinted by the theme being edited (accent = the theme's blue `#004FF4`).

**Sheet frame:** about **613 × 703 pt**, radius about **16**, fill **`#F8F8F8`**. Drop shadow. The Settings window behind is dimmed (traffic lights greyed).

**Header** (about 64 pt, divider below `#E5E6E6`):
- Leading icon: **palette with a plus badge** (SF `paintpalette` plus `plus.circle.fill`), black outline, about 32 pt.
- **Name text field**: large, x 223→487 (264 × 32), value **"Untitled Light Theme"**, SF **17 pt semibold** `#1C2024`, white fill, focus ring 3 pt `#81A7F6`/`#004FF4`. Text is selected and focused.
- Trailing badge: capsule **"☀ Light Theme"** (`sun.max` glyph plus SF 11 pt), fill `#E6E7E7`, text `#8E9093`, about 96 × 22.

**Body** (scrolls):
- Header row: **"Colors"** (SF 13 pt bold) with trailing **"Preview"** label and toggle **ON** (accent `#004DEC`).
- Group card (fill **`#F1F1F1`**, radius 10):
  - **"Terminal"** (bold 12 pt). Six swatch columns with captions (SF 11 pt `#8E9093`): **Background `#FFFFFF`**, **Text `#1F2328`**, **Cursor `#0969DA`**, **Cursor Text `#B6D8FF`**, **Selection `#1F2328`**, **Selected Text `#FFFFFF`**. Grouped in pairs with wider gaps between pairs.
  - **Swatch control**: about 82 × 42 pt (Terminal) or 64 × 42 (ANSI). The top 22 pt is a color well (radius 5 top corners). The bottom 20 pt is a white label with the hex in **monospaced 11 pt** `#1C2024` (e.g. `#FFFFFF`). 1 pt border `#EBEBEB`, radius 5 overall.
  - **"ANSI Standard"**: Black `#24292F`, Red `#CF222E`, Green `#116329`, Yellow `#9D5C00`, Blue `#0969DA`, Magenta `#8250DF`, Cyan `#1B7C83`, White `#6E7781`.
  - **"ANSI Bright"**: Black `#57606A`, Red `#A40E26`, Green `#1A7F37`, Yellow `#C47A00`, Blue `#218BFF`, Magenta `#A475F9`, Cyan `#3192AA`, White `#8C959F`.
- **"Extended Palette"** (bold) with a trailing toggle **ON**.
- Card:
  - **Automatically regenerate palette**: "Changes to the base theme colors and the ANSI Standard palette update the extended palette." Toggle **ON**.
  - **Reverse palette**: "Orders generated colors from the background to the text, rather than dark to light." Toggle **ON**. (Light editor only. The dark editor does not show this row.)
  - Centered button row **"Show extended palette"** (SF 13 pt medium, `#1C2024`).

**Footer** (about 62 pt, top divider):
- Left: **"Revert..."** capsule, **disabled** (fill `#DFE7F8`, text `#6F9BF6`).
- Right: **"Cancel"** (fill `#D3DFF7`, text `#004FF4`, about 72 × 30) and **"Save & Apply"** (fill **`#004FF4`**, white text, about 110 × 30, default button). Both are capsules (radius 15), SF 13 pt medium.

## 14. Extended palette expanded, 020-theme-extended-palette
Same sheet. After clicking "Show extended palette" the button reads **"Hide extended palette"** and a new subsection **"Color Cube"** (bold 12 pt) begins below. It is clipped by the viewport (per COVERAGE, the 6×6×6 color cube and grayscale ramp are below the fold). Separator lines `#E2E2E3` between rows.

## 15. Theme editor sheet: dark, 021-new-dark-theme-editor

**Reached by** Themes ▸ Dark Mode ▸ ⊕ New. The same layout in dark appearance.
- Sheet fill **`#0B0F13`**, border `#23272B`, groups **`#12161A`**, radius 16. Sheet y 134→791 (about 657 tall because it lacks the Reverse palette row).
- Name field **"Untitled Dark Theme"**: fill `#1B1E23`, text `#E1EAF1`, focus ring `#063F86`/`#124B92`.
- Badge **"☾ Dark Theme"** (`moon` glyph), fill `#1C2125`, text `#8A9096`.
- **Colors** ▸ Preview toggle ON.
  - Terminal: **Background `#0D1117`**, **Text `#E6EDF3`**, **Cursor `#2F81F7`**, **Cursor Text `#EFF8FF`**, **Selection `#E6EDF3`**, **Selected Text `#0D1117`**.
  - ANSI Standard: Black `#484F58`, Red `#FF7B72`, Green `#3FB950`, Yellow `#D29922`, Blue `#58A6FF`, Magenta `#BC8CFF`, Cyan `#39C5CF`, White `#B1BAC4`.
  - ANSI Bright: Black `#6E7681`, Red `#FFA198`, Green `#56D364`, Yellow `#E3B341`, Blue `#79C0FF`, Magenta `#D2A8FF`, Cyan `#56D4DD`, White `#FFFFFF`.
  - The hex label area of the swatch is `#1B1E23` with `#E1EAF1` mono text and a `#2D3036` border.
- **Extended Palette** toggle ON. Row **Automatically regenerate palette** (same description), toggle ON. **"Hide extended palette"** button, then the **"Color Cube"** header (clipped).
- Footer: **"Revert..."** disabled (fill `#0A192B`, text `#054697`). **"Cancel"** (fill **`#091E37`**, text **`#0073FF`**). **"Save & Apply"** (fill **`#006FFE`**, white).
- Note: the default seed colors for a new theme are GitHub-Primer-like in both editors.

---

## 16. Settings ▸ Terminal, 022 (top), 033 (middle), 037 (bottom)

Title "Terminal".

**Section "Typography"** (card y 128→296):
1. **Terminal font**: trailing value **"Menlo"** rendered *in Menlo* (13 pt), then the **"Choose..."** button (capsule `#22262A`).
2. A four-column control strip, captions in SF 12 pt `#8A9096`, with 1 pt vertical dividers `#26292D` between columns:
   - **Font style**: pop-up field (fill `#22262A`, about 180 × 22, radius 5) value **"Regular"** with a ⌃⌄ chevron on the right. Options (029): **Regular** ✓, **Italic**, **Bold**, **Bold Italic**.
   - **Font size**: stepper field with a leading **"AA"** glyph (small/large A, `textformat.size`, muted), value **12**, stepper, suffix unit **"pt"** (SF 13 pt `#8A9096`).
   - **Weight**: **disabled** field, leading `line.3.horizontal`-like weight glyph, value **400** (`#5B5F64`). Disabled because the Menlo Regular face is fixed.
   - **Line height**: stepper field with a leading line-spacing glyph (`text.line.first.and.arrowtriangle.forward`-like), value **0**, stepper, suffix **"%"**.
3. **Preview well** (inset box x 297→845, 56 pt tall, radius 8, fill **`#0F1217`** = terminal bg, border `#24282D`), Menlo 12 pt:
   ```
   ~/rex  main $ swift build && swift test
   main.swift:4: warning: 'run() -> Bool' is deprecated
   Build complete! (1.24 sec)
   ```
   (A git-branch glyph sits between `~/rex` and `main`. "Build complete!" is **bold** and "(1.24 sec)" is *italic*, showing the bold and italic faces.)

Separate card: **Advanced font settings** ›, which opens 025.

**Section "Colors"**:
- **Improve text contrast**: "Adjust unreadable text against its background." Toggle **ON**.
- **Force theme palette for text**: "Map text colors to the nearest theme color." Toggle **OFF**.
- **Use Display P3 color space**: "Read theme and program colors as wide-gamut Display P3." Toggle **OFF**.

**Section "Cursor"**:
- Preview well: `~/rex $ ` followed by the cursor. In 023/024 the block cursor is drawn as a blue `#0057D8`-ish block. It blinks; in 022 it is mid-blink and hidden.
- **Cursor style**: pop-up **"Block"**. Options (030): **Block** ✓, **Bar**, **Underline**.
- **Blink speed**: pop-up **"Normal"**. Options (031): **Off**, — separator —, **Slow**, **Normal** ✓, **Fast**, — separator —, **Custom**.
- **Force style**: "Ignore application requests to change cursor shape." Toggle **OFF**.

**Section "Keyboard"**:
- **Show key sequence hints**: toggle **ON**.
- **Option key**: pop-up **"Automatic (by keyboard layout)"**. Options (032): **Automatic (by keyboard layout)** ✓, **Composes characters**, **Sends Alt**, **Left sends Alt**, **Right sends Alt**.
- Footnote: "Automatic sends Alt on U.S. layouts and types special keys elsewhere. Applies to all terminals on this Mac, including remote hosts."

**Section "Scrolling"**:
- **Smooth scrolling**: toggle **OFF**.
- Footnote: "Move through terminal history smoothly with a trackpad or Magic Mouse. Programs that handle scrolling themselves, and scrolling while Find is open, still move by whole lines."

**Section "Resizing"**:
- **Smooth terminal resizing**: "Reflow text on the frame a pane changes size, without waiting for the server." Toggle **ON**.

**Section "Selection"**:
- Preview well: `On branch feature/tabs`, where **`feature/tabs`** is drawn selected (selection bg `#E2EAF1` = theme fg, text `#0F1216` = theme bg, i.e. inverted, with rounded selection corners about 2 pt).
- **Copy on selection**: toggle **OFF**.
- **Play animation on copy**: toggle **ON**.
- **Foreground**: pop-up **"Theme"**. Options (034): **Theme** ✓, **Cell Foreground**, **Cell Background**.
- **Background**: pop-up **"Theme"**. Options (035): **Theme** ✓, **Cell Foreground**, **Cell Background**.
- **Rounded corners**: toggle **ON**.

**Section "Links"**:
- **Links that open apps**: pop-up **"Ask First"**. Options (036): **Ask First** ✓, **Always Open**, **Never Open**.
- Footnote: "Web, mail, and file links open directly. Other links, such as ssh://, launch the app registered for them, and any program in a terminal can print one."

**Section "Integrated Path Browser"**. The header is followed by an inline **shortcut badge `^⌘I`** (small keycap capsule, 1 pt border `#3A3F44`, SF 10 pt `#A2A9AF`).
- **Show recently used paths**: toggle **ON**.
- Footnote: "Insert Path types the path of a file or folder at the cursor. Recently used paths are shared by every session on the same host."

**Section "Titles"**:
- **Prefer generated titles**: toggle **ON**.
- Footnote: "Show the running program and its directory instead of titles that shells set. Titles that programs set for themselves, and names you give tabs, still appear."

**Section "Shell"**:
- **Startup command**: text field (x 445→842, about 397 × 22), **monospaced** placeholder **"Default login shell"**.
- Footnote: "Executable and arguments. Use quotes to group arguments. Applies to new terminals on this Mac. Remote hosts use their own default shell. New tabs and splits use the source terminal's working directory when available. Otherwise, they use the server's default directory."

## 17. Font picker popover, 023 (Monospaced) and 024 (All Fonts)

**Reached by** Terminal ▸ Terminal font ▸ **Choose...**. An NSPopover anchored under the button (arrow hidden or top-left).
- Popover x 471→758 (**288 pt wide**), y 135→506 (about **372 pt tall**), radius about 12, fill **`#0F1217`**, 1 pt border `#272A2E`. While it is open the Settings window shows inactive states (grey toggles and pop-ups).
- **Search field** at the top (inset 5 pt): 278 × 28, fill **`#272A2E`**, radius 8, magnifier glyph, placeholder **"Search fonts"**, focused (caret visible).
- **Segmented control**: **"Monospaced"** | **"All Fonts"**, 278 × 22, track `#212429`, selected segment `#3E4248`, text `#E1E2E3`.
- 1 pt divider, then a **list**: rows **28 pt**, SF 13 pt `#E1EAF1`, each name rendered in the system font (not in its own face), 10 pt left padding. **Selected row: fill `#0055BF`, radius 6**, white text, trailing **✓** (`#C8D8F0`). A thin overlay scrollbar.
- Monospaced list (023): Andale Mono, Courier New, Hack Nerd Font Mono, **Menlo ✓**, MesloLGL Nerd Font Mono, MesloLGLDZ Nerd Font Mono, MesloLGM Nerd Font Mono, MesloLGMDZ Nerd Font Mono, MesloLGS Nerd Font Mono, MesloLGSDZ Nerd Font Mono, Monaco…
- All Fonts list (024, scrolled to the selection): …Kokonor, Krungthep, KufiStandardGK, Lao MN, Lao Sangam MN, Lucida Grande, Luminari, Malayalam MN, Malayalam Sangam MN, Marker Felt, **Menlo ✓**…

## 18. Settings ▸ Terminal ▸ Advanced Font Settings, 025

Title **"Advanced Font Settings"**. Back is enabled.
- Card 1:
  - Preview well (same 3-line sample as Typography).
  - **Character spacing**: stepper field with a leading **"Abc"** glyph with a width arrow (`character.cursor.ibeam`/`textformat.abc` with an underline arrow), value **0**, stepper. Then a unit pop-up **"px"** shown as text plus a ⌃⌄ badge. Unit options (026): **px** ✓, **%**.
  - **Ligatures**: toggle **ON**.
  - **Render bold and italic**: pop-up **"Both"**. Options (027): **Both** ✓, — separator —, **Bold only**, **Italic only**, — separator —, **Neither**.
- Card 2: **Font smoothing**, toggle **OFF**.
- Card 3: **Fallback fonts**, "Used in order for characters the terminal font doesn't have." Trailing button **"Add..."**. No fallback fonts are configured, so the list is empty.

## 19. Fallback font picker, 028-fallback-font-picker

**Reached by** Advanced Font Settings ▸ Fallback fonts ▸ **Add...**. The same popover component as 023, anchored below "Add..." (x 495→781, y 352→722, 286 × 370).
- Search "Search fonts", segmented **Monospaced | All Fonts** with **All Fonts selected by default** here.
- List starting at the top with the first row highlighted (keyboard selection, `#0055BF`): **Academy Engraved LET**, Al Bayan, Al Nile, Al Tarikh, American Typewriter, Andale Mono, Apple Braille, Apple Chancery, Apple Color Emoji, Apple SD Gothic Neo, Apple Symbols…
- No ✓, because no current value exists.

---

## 20. Settings ▸ Shortcuts, 038–051

Title **"Shortcuts"**, with a trailing circular **"…" menu button** (36 pt, fill `#292F33`).

### 20.1 Page structure
- **Filter field** (pinned under the toolbar; content scrolls beneath it): x 290→852 (**562 × 28**), **capsule radius 14**, fill **`#1C1D20`**, border `#2B2D30`. Magnifier glyph and placeholder **"Filter Shortcuts..."**.
- Intro text (SF 11 pt `#8A9096`): "A shortcut recorded here takes priority over file-based configuration. Search for a key, such as cmd+k, to see everything bound to it. The first result is the one the key performs."
- Sections as cards with 39 pt rows. Each row has the action name on the left (SF 13 pt `#E1EAF1`) and a **shortcut control** on the right (x 682→842, **160 × 24 pt**, radius 5):
  - **Bound**: fill **`#404549`**, centered key glyphs in **SF 13 pt semibold `#E1EAF1`**, glyphs letter-spaced (e.g. "⇧ ⌘ W").
  - **Unbound**: fill **`#1E2327`**, centered placeholder **"Record Shortcut"** in SF 12 pt `#767C81`.
  - **Multiple bindings**: additional 160 × 24 chips stacked vertically under the first (4 pt gap). The row grows (e.g. 66 pt).
  - **Parameterized action** (no direct binding; set through a sub-action or config): a trailing **ⓘ** info glyph (`#8A9096`) instead of a chip.
  - **Read-only parameter bindings** (Go to Tab, Send Key): a sub-list below the action name. Each line has a parameter in **monospaced 11 pt `#8A9096`** (e.g. `index: 1`, `key: ctrl+u`) and, right-aligned, **individual keycaps**, each about 24 × 22, radius 5, fill `#3B4045`, glyph `#767C81` (muted, non-editable look), 4 pt gap. Line pitch 30 pt.

### 20.2 "…" menu, 039-menu-shortcuts-configuration
Items:
- **No GUI Overrides Yet** (disabled, grey; a status line)
- —
- **Copy Configuration File Path** (enabled)
- **Copy Shortcuts as Lua** (disabled)
- —
- **Reset All...** (disabled)

### 20.3 Shortcut recorder, 040-shortcut-recorder
Clicking a chip (here "New Window") turns it into a recording field:
- Fill `#1C1D20` with a **3 pt focus ring `#094389`**/`#164F95`, radius about 7.
- Placeholder **"Type Shortcut..."** (SF 12 pt `#5B5F64`).
- Trailing **orange circular "revert to default" button** (`arrow.uturn.backward.circle.fill`, fill **`#FF862D`**, about 14 pt) and a **grey "clear" button** (`xmark.circle.fill`, `#5B5F64`).

### 20.4 Full binding table (verbatim, in page order)
Glyph legend: ⌘ Command, ⇧ Shift, ⌥ Option, ⌃ Control, ⇥ Tab, ↩ Return, ⌫ Delete, ⇞ PageUp, ⇟ PageDown, ←→↑↓ arrows. "—" means unbound ("Record Shortcut"). "ⓘ" means a parameterized action that shows an info glyph.

**Global**
| Action | Binding |
|---|---|
| Toggle Visibility | — |
Footnote: "Works from any app: shows Rex, or hides it when it's in front."

**Window**
| Action | Binding |
|---|---|
| New Window | ⌘N |
| Close Window | ⇧⌘W |
| Toggle Full Screen | ⌃⌘F |
| Close | ⌘W |

**App**
| Action | Binding |
|---|---|
| Command Palette... | ⇧⌘P |
| Settings... | ⌘, |
| Rex Diagnostics | ⇧⌘, |
| Open Onboarding Session... | — |
| Grant System Permissions... | — |
| Copy Version Info | — |
| Copy Debug Info | — |
| Pair Device with QR Code... | — |
| Install Update | ⇧⌘U |
| Relaunch when Idle | ⌥⇧⌘U |
| Check for Updates in Background | — |
| Report Update Status | — |
| Install Update and Relaunch | — |
| Set Update Automation | ⓘ |
| Set Update Channel | ⓘ |
| Dismiss Notice | ⇧⌘. |
| Change Shortcut... | — |
| Install Rex for Agents | — |
| Restart Server... | — |

**Session**
| Action | Binding |
|---|---|
| New Session | ⇧⌘N |
| Change Session... | ⌘K |
| Go to Session | ⓘ |
| Next Session | — |
| Previous Session | — |
| Rename Session | — |
| Close Session | — |
| Refresh Sessions | ⌘R |
| Collapse Session | — |
| Expand Session | — |
| Collapse Other Sessions | — |

**Host**
| Action | Binding |
|---|---|
| Switch Host | — |
| Add Remote Host... | — |
| Remove Host... | — |

**Tab**
| Action | Binding |
|---|---|
| New Tab | ⌘T |
| Close Tab | ⌥⌘W |
| Close Other Tabs | — |
| Rename Tab | — |
| Show Next Tab | ⇧⌘] **and** ⌃⇥ |
| Show Previous Tab | ⇧⌘[ **and** ⌃⇧⇥ |
| Go to Tab | `index: 1` ⌘ 1 · `index: 2` ⌘ 2 · `index: 3` ⌘ 3 · `index: 4` ⌘ 4 · `index: 5` ⌘ 5 · `index: 6` ⌘ 6 · `index: 7` ⌘ 7 · `index: 8` ⌘ 8 · `index: -1` ⌘ 9 |
| Move Tab | ⓘ |
| Move Tab Backward | ⌃⇧⇞ (Page Up) |
| Move Tab Forward | ⌃⇧⇟ (Page Down) |
| Move Tab to New Window | — |

**Pane**
| Action | Binding |
|---|---|
| Split Pane | ⓘ |
| Split Pane Left | ⇧⌘← |
| Split Pane Right | ⇧⌘→ **and** ⌘D |
| Split Pane Up | ⇧⌘↑ |
| Split Pane Down | ⇧⌘↓ **and** ⇧⌘D |
| Split Pane Best Fit | ⌘↩ |
| Focus Pane | ⓘ |
| Focus Pane Left | ⌥⌘← |
| Focus Pane Right | ⌥⌘→ |
| Focus Pane Up | ⌥⌘↑ |
| Focus Pane Down | ⌥⌘↓ |
| Focus Next Pane | ⌘] |
| Focus Previous Pane | ⌘[ |
| Move Pane | ⓘ |
| Move Pane Left | ⌥⇧⌘← |
| Move Pane Right | ⌥⇧⌘→ |
| Move Pane Up | ⌥⇧⌘↑ |
| Move Pane Down | ⌥⇧⌘↓ |
| Float Pane | ⌥⌘↩ |
| New Floating Pane | — |
| Minimize Floating Window | ⌥⌘M |
| Minimize Floating Windows | ⌥⇧⌘↩ |
| Zoom Pane | ⇧⌘↩ |
| Close Pane | ⌘W |
| Close Other Panes | — |
| Balance Splits | — |
| Resize Pane | ⓘ |
| Move Pane to New Tab | — |
| Move Pane to Tab... | — |
| Go to Directory... | ⇧⌘G |
| Go to Anything... | ⌘P |
| View Activity... | — |
| Insert Path... | ⌃⌘I |
| Copy Pane ID | — |
| Rename Pane | — |
| Paste into Pane | — |
| Copy from Pane | — |
| Select All in Pane | — |
| Send Key | `key: ctrl+u` ⌘ ⌫ · `key: ctrl+a` ⌘ ← · `key: ctrl+e` ⌘ → · `key: alt+b` ⌥ ← · `key: alt+f` ⌥ → |
| Send Key to Server | — |
| Jump to Previous Prompt | ⌘↑ |
| Jump to Next Prompt | ⌘↓ |
| Scroll Page Up | — |
| Scroll Page Down | — |
| Quick Look | ⌘Y |
| Clear Terminal | — |
| Reset Terminal | — |

**Keys**
| Action | Binding |
|---|---|
| Enter Mode | ⓘ |
| Exit Mode | — |
| Exit All Modes | — |

**Find**
| Action | Binding |
|---|---|
| Find... | ⌘F |
| Find Next | ⌘G |
| Find Previous | ⇧⌘G |

**View**
| Action | Binding |
|---|---|
| Increase Font Size | ⌘= **and** ⌘+ |
| Decrease Font Size | ⌘- |
| Reset Font Size | ⌘0 |
| Toggle Sidebar | ⌘/ |
| Toggle Activity | ⌘. |
| Show Activity by Session | — |
| Show Activity by Priority | — |
| Focus Tab Filter | — |
| Toggle Toolbar Layout | ⇧⌘S |
| Reveal Toolbar | ⌥⌘T |
| Reveal Pane Header | ⌥⇧⌘T |
| Change Theme... | — |
| Import Theme File | ⓘ |
| Switch Appearance Mode | ⓘ |
| Copy Config File Path | — |
| Reload Config | — |

Notes: ⌘W is bound to both Window ▸ Close and Pane ▸ Close Pane. "The first result is the one the key performs." The ellipsis is written as "..." in all action names.

---

## 21. Settings ▸ Integrations, 052

Title "Integrations".

**Section "Coding Agents"**:
- Card row (56 pt): a top line of **4 small agent logos** (14 pt, grey `#8A9096`, monochrome): Claude (asterisk/starburst), OpenAI/Codex (knot), OpenCode (rectangle-in-rectangle), Pi (blocky "π"/P glyph). Then **Integrate with available agents**, "Installs a Rex skill and session hooks for supported agents." Toggle **ON**.
- Footnote: "Teach Claude Code, Codex, OpenCode and Pi how to use Rex."

**Section "Agent Behavior"**:
- **Let agents name sessions**: "Agents label the session after the task they're working on." Toggle **ON**.
- Footnote: "Changes apply to new agent sessions."

## 22. Settings ▸ Notifications, 053 (top) and 070 (scrolled)

Title "Notifications".

**Section "In-App Notifications"**:
- **Notification position**: subtitle **"Displayed bottom right"**. Trailing **position picker**, a mini screen 112 × 64 pt (radius 10, fill `#1E2225`, border `#25292C`) with a **3 × 2 grid of small capsules** (about 28 × 12, fill `#25292C`): top-left/center/right and bottom-left/center/right. The selected one (bottom right) is filled accent **`#0073FF`** with a white ✓.

**Section "Program Activity"**, subtitle "How status from processes and agents is handled":
- Card 1:
  - **Show activity in tabs**: ON
  - **Show system notifications**: ON
  - **Badge Dock icon**: ON
  - **Play sounds**: ON
  - **Sound volume**: slider with leading `speaker.fill` and trailing `speaker.wave.3.fill` glyphs (`#E1EAF1`). Track about 158 pt (x 659→816), **value about 75%**, 10 tick dots.
- Card 2 (status types, each row 45 pt with a disclosure ›):
  - **Working**, subtitle "Tabs". Icon: **blue circle** (`#0A86FE` gradient) with three white dots (`ellipsis`).
  - **Blocked**, "Tabs, Notifications, Dock Badge, Sound". Icon: **orange/amber circle** (`#FFAE0F`) with a white `nosign` (⊘).
  - **Error**, "Tabs, Notifications, Dock Badge, Sound". Icon: **red-orange circle** (`#FF7352`) with a white `exclamationmark.triangle`.
  - **Done**, "Tabs, Notifications, Dock Badge, Sound". Icon: **green circle** (`#92CB5C`) with a white `checkmark.circle`.
  - Icons are 24 pt circles at x = 303 with a subtle vertical gradient. The title is at x = 339.
- Card 3:
  - **Include idle processes in activity**: ON
  - **Show each process in tabs**: ON

**Section "System Notifications"**:
- Card: **Terminal notifications**, "Programs can send notifications with OSC 9 or OSC 777." ON.
- Card: **Tailscale sign-in** ON. **Tailscale device approval** ON. More rows are below the fold and are not captured.

## 23. Notification status sub-pages, 063 Working, 064 Blocked, 065 Error, 066 Done

**Reached by** Notifications ▸ (status row) ›. Title = the status name. The sidebar keeps "Notifications" selected.
- Card 1 (45 pt): status icon (24 pt circle, as above) and **Enable status**, toggle **ON**. Subtitle per status:
  - Working: "Shown when a program is busy or reports progress."
  - Blocked: "Shown when a program needs you to respond."
  - Error: "Shown when a program reports that something went wrong."
  - Done: "Shown when a program finishes a task."
- Card 2: **Show activity in tabs**, **Show system notifications**, **Badge Dock icon**.
- Card 3: **Play sound**, and when ON, a **Sound** row: pop-up value, then a ⌃⌄ badge, then a **▶ play button** (`play.fill`, 12 pt, `#E1EAF1`) to preview.

| Status | Show activity in tabs | Show system notifications | Badge Dock icon | Play sound | Sound |
|---|---|---|---|---|---|
| Working | ON | OFF | OFF | OFF | (row hidden) |
| Blocked | ON | ON | ON | ON | **Attention** |
| Error | ON | ON | ON | ON | **Error** |
| Done | ON | ON | ON | ON | **Success** |

Sound options (067/068/069), identical lists: **Attention**, **Warning**, **Error**, **Success**, **Ready**, **Loading**, **Tap** (✓ on the current value).

## 24. Settings ▸ Remote Hosts, 054

Title "Remote Hosts".
- **Empty-state card** (x 291→851, y 102→289, **560 × 188**, radius 10, fill `#12161A`), centered:
  - Globe glyph (`globe`, about 36 pt, `#5B5F64`).
  - **"No Remote Hosts"**: SF 15 pt **bold** `#E1EAF1`.
  - **"Add a Rex HTTP or HTTPS address to use its sessions in every window."**: SF 15 pt regular `#E1EAF1`, centered, wrapping to 2 lines.
- Below, right-aligned: button **"Add Remote Host..."** (capsule `#1B1F24`, SF 13 pt).

## 25. Add Remote Host sheet, 061; icon menu, 062

**Reached by** "Add Remote Host..." (also the Host ▸ Add Remote Host... action). A dark sheet centered on the window: x 224→704 (**480 × 346 pt**), radius about 16, fill **`#0B0F13`**, border `#23272B`. The window behind is dimmed.
- Header (about 64 pt, divider `#22262A`):
  - Globe glyph (`globe`, about 28 pt, white).
  - Title **"Add Remote Host"**: SF 17 pt bold `#E1EAF1`.
  - Subtitle **"Rex connects to the address and saves it on this Mac."**: SF 13 pt `#8A9096`.
- Body:
  - Section header **"Host Details"** (13 pt bold).
  - Card (`#12161A`, radius 10):
    - **URL**: text field (x 325→675), placeholder **"https://machine.tailnet.ts.net"**, **focused** (ring `#094389`).
    - **Name**: text field, placeholder **"Host Name"**.
    - **Icon**: pop-up **"🌐 Globe"** (glyph plus text plus ⌃⌄ badge).
  - Footnote: "Rex does not provide transport authentication. Use a trusted tunnel such as Tailscale or an SSH-forwarded socket."
- Footer (divider above): **"Cancel"** (fill `#091E37`, text `#0073FF`) and **"Add"** (fill `#006FFE`, white). Capsules about 30 pt tall.
- **Icon menu** (062), each item with its SF Symbol:
  - **Globe** ✓ (`globe`)
  - **Server** (`server.rack`, horizontal stripes)
  - **Cloud** (`cloud`)
  - **MacBook** (`laptopcomputer`)
  - **Mac mini** (`macmini`)
  - **Mac Studio** (`macstudio`)
  - **Desktop** (`desktopcomputer`)

## 26. Settings ▸ Developer, 055 (top), 059 (scrolled), 060 (details expanded)

Title "Developer".

**Section "Developer"**:
- **Developer Mode**: "Expose settings for development and debugging." Toggle **ON**.

**Section "App Version"**:
- **Update Channel**: "Every commit that passes CI. Expect some instability." This subtitle describes the selected channel. Pop-up **"Bleeding Edge"**. Options (056): **Preview**, **Bleeding Edge** ✓.

**Section "Rex Installation"**:
- **Location**: "Uses the Rex helper included with this app." Pop-up **"Included with Rex.app"**. Options (057): **Included with Rex.app** ✓, **Source Checkout**.
- Status row: a **green check circle** (`checkmark.circle.fill`, `#00BD1A`, 14 pt), **"Included Rex ready"**, and a trailing link button **"Show Details"** (accent `#0073FF`).
- Expanded (060): the link changes to **"Hide Details"** and three rows are added, each with a trailing copy button (doc.on.doc, 36 × 24 capsule):
  - **Version**: `0.1.0-preview.15` (SF 13 pt secondary `#8A9096`)
  - **Commit**: `99caa8e07107e0ec57eeaa868f9f589ccd8bd7cb` (**monospaced** 12 pt secondary)
  - **Final SHA-256**: `f001dcb6be8e62aeccc0a…df99ec4abc9fb106bda0c` (monospaced, **middle-truncated** with "…")

**Section "Local API"**:
- **Local API URL**, subtitle `unix:///Users/shuv/Library/Application%20Support/rex/server.sock` (SF 11 pt secondary). Trailing copy button.

**Section "Web Client Origins"**:
- Row: **`https://rex.superlogical.com`** (SF 13 pt) with a trailing tag **"Default"** (SF 11 pt `#8A9096`).
- Row: text field (x 300→747) with placeholder **"https://example.com or https://*.example.com"**, and a trailing button **"Add Origin"** (capsule `#1C2125`, disabled-looking text `#7F868C` while the field is empty).
- Footnote: "Browser origins allowed to open Rex WebSocket streams. The hosted Rex client is always allowed. Wildcards match subdomains, e.g. https://*.vercel.app. Changes apply after Rex restarts."

**Section "Experimental"**:
- **Download new updates when available**: "Downloads updates in the background and asks before restarting." **ON**.
- **Install updates automatically**: "Relaunches into the new version while Rex is not visible. Sessions keep going." **ON**.
- **Terminal anchoring**: "Pin terminal text to the top of each pane, or to the bottom so the last row meets the pane's bottom edge." Pop-up **"Top"**. Options (058): **Top** ✓, **Bottom**.
- **New quick switcher**: "Go to Anything, Go to Session, and View Activity open one list of every session, block, and reporting process, in place of the session switcher and the tab bar's popovers." **OFF**.
- **Quick Look links**: "The Quick Look shortcut, ⌘Y by default, previews the files and web links on screen. Shift-Command-click or the context menu previews one link." **ON**.
- **Cursor shaders**: "Terminal cursors draw a Ghostty-style shader effect that follows focus between panes." **OFF**.

---

## 27. Behaviors implied
- **Navigation:** the Settings detail area is a navigation stack. Disclosure rows push sub-pages (Tabs, Panes, Advanced Font Settings, status pages). Back/forward chevrons in the toolbar pill navigate history. The sidebar selection stays on the parent category.
- **Inactive/key-loss state:** when a popover (font picker) is open, all toggles in the window turn grey (`#5A5E63` track), pop-up values grey out, and the accent is removed. Implementers should support a `controlActiveState` dimmed rendering.
- **Disabled states:** Weight is disabled for fixed-weight fonts. "Revert..." is disabled until edits are made. In the "…" menu, "Copy Shortcuts as Lua" and "Reset All..." are disabled when no GUI overrides exist. "Add Origin" stays dim until there is input. Pane header float/zoom/close are disabled with a single pane.
- **Conditional rows:** the Sound row appears only when Play sound is ON (Working has neither). The Update Channel subtitle changes per channel. "Show/Hide Details" expands inline rows. The Reverse palette row appears only in the light theme editor.
- **Live previews:** the typography/cursor/selection preview wells re-render with current settings, the cursor preview blinks, and the theme editor "Preview" toggle applies colors live.
- **Tile pickers:** selection is shown by a 2 pt accent ring with a 1 pt gap. Labels bold when selected.
- **Hover:** menu items highlight in the accent color. Toolbar and pane icons are low-contrast and presumably brighten on hover (not captured).
- **Shortcut chips:** click to record. While recording they show a focus ring, "Type Shortcut...", a revert button (orange, only when the binding differs from or exists against the default) and a clear button.

---

## 28. Design tokens

### 28.1 Color palette, dark (app chrome; Merino Dark tinting, "Tint with theme" ON)
| Token | Hex | Use |
|---|---|---|
| `bg.window` | `#0B0F13` | Main window toolbar/gutter, Settings detail background, sheets (dark) |
| `bg.sidebar` | `#0F1217` | Settings sidebar, popover background |
| `bg.terminal` | `#0F1217` / `#0F1216` | Pane/terminal background (= theme background) |
| `bg.card` | `#12161A` | Grouped form cards |
| `bg.sidebarSelected` | `#191D22` | Selected sidebar row, Server status row |
| `bg.searchField` | `#202328` | Sidebar search field |
| `bg.field` | `#1C1D20` | Text fields, filter field, recorder |
| `border.field` | `#2B2D30` | Text-field border |
| `bg.button` | `#22262A` | Secondary capsule buttons, font-style pop-up field |
| `bg.buttonAlt` | `#1B1F24` / `#1C2125` | Secondary buttons on the dark bg, copy buttons |
| `bg.navPill` | `#292E33` | Back/forward pill, "…" circle button |
| `bg.segmentTrack` | `#24282C` | Segmented control track |
| `bg.segmentSelected` | `#41464B` | Selected segment |
| `bg.tabActive` | `#2A2C30` | Active tab pill (border `#3E4044`) |
| `bg.tabInactive` | `#1C1D20` | Inactive tab pill |
| `bg.keyChip` | `#404549` | Bound shortcut chip |
| `bg.keyChipEmpty` | `#1E2327` | "Record Shortcut" chip |
| `bg.keycapMuted` | `#3B4045` | Read-only parameter keycaps |
| `bg.popupBadge` | `#2D3237` | ⌃⌄ circle on pop-ups |
| `bg.menu` | `#2D3237`→`#30353A` (translucent) | Pop-up menus |
| `border.window` | `#23272B` | Window/sheet hairline |
| `border.pane` | `#22252A` | Pane outline |
| `separator` | `#26292D` | Row separators, column dividers |
| `border.preview` | `#24282D` | Preview wells |
| `text.primary` | `#E1EAF1` | Labels, titles, terminal fg |
| `text.secondary` | `#8A9096` | Subtitles, captions, footnotes, values |
| `text.tertiary` | `#767C81` | Placeholders (search), keycap glyphs |
| `text.placeholder` | `#5B5F64` | Field placeholders, disabled values, chevrons |
| `text.toolbar` | `#A2A9AF` / `#A3A9AF` | Toolbar icons, session name, inactive tab text `#A7ADB3` |
| `icon.paneEnabled` | `#595E63` | Pane header actions |
| `icon.paneDisabled` | `#1C1F24` | Disabled pane header actions |
| `accent` | `#0073FF` (rings, links), `#0676FD` (toggles), `#0069FF` (menu highlight), `#006FFE` (primary button) | System/theme accent blue |
| `accent.list` | `#0055BF` | Selected list row (font picker) |
| `accent.slider` | `#176EDA` | Slider fill |
| `accent.focusRing` | `#094389` outer / `#164F95` inner | Text-field focus |
| `button.tinted.bg` | `#091E37` | "Cancel" in dark sheets (text `#0073FF`) |
| `destructive.bg` / `destructive.text` | `#3A2023` / `#FF5658` | Stop Server... |
| `success` | `#00BD1A` | "Included Rex ready" check |
| `status.working` | `#0A86FE` | Working icon |
| `status.blocked` | `#FFAE0F` | Blocked icon |
| `status.error` | `#FF7352` | Error icon |
| `status.done` | `#92CB5C` | Done icon |
| `revert.orange` | `#FF862D` | Shortcut revert button |
| `traffic.red/yellow/green` | `#F4504E` / `#FFB80E` / `#00B800` | Window buttons |

### 28.2 Color palette, light (theme editor sheet, light appearance)
| Token | Hex |
|---|---|
| `bg.sheet` | `#F8F8F8` |
| `bg.group` | `#F1F1F1` |
| `bg.field` | `#FFFFFF` (border `#EBEBEB`) |
| `separator` | `#E2E2E3` / `#E5E6E6` |
| `text.primary` | `#1C2024` |
| `text.secondary` | `#8E9093` |
| `badge.bg` | `#E6E7E7` (text `#A1A3A5`) |
| `accent` | `#004FF4` (theme-tinted; toggles `#004DEC`) |
| `button.tinted.bg` | `#D3DFF7` (text `#004FF4`) |
| `button.disabled.bg` | `#DFE7F8` (text `#6F9BF6`) |
| `focusRing` | `#81A7F6` / `#004FF4` |

### 28.3 Built-in theme colors (from tiles)
- **Merino Dark** (default dark): bg `#0F1217`, fg `#E1EAF1`, cursor `#006FFF`. ANSI 0–7: `#3F454F #FF5657 #00BE19 #D68C00 #3499FF #B276FF #00C6D3 #A7B1BC`.
- **Merino Light** (default light): bg `#FFFFFF`, fg `#1C2024`, cursor `#0050F4`. ANSI 0–7: `#20242A #D60022 #005F0E #9B4D00 #0050F4 #7337E1 #00757D #626B75`.
- **New-theme seed (light):** see §13. **New-theme seed (dark):** see §15.

### 28.4 Radii
| Token | pt |
|---|---|
| window | 10–12 |
| sheet | 16 |
| card / theme tile / appearance tile / popover | 10 (popover 12) |
| selection ring (tile) | 12 (2 pt stroke, 1 pt gap) |
| sidebar row / search field / list row | 8 / 8 / 6 |
| pane | 6 |
| text field / key chip / swatch / keycap | 5–6 |
| capsules (buttons, tabs, segmented, toggles, filter field, nav pill) | height / 2 |
| menu | 8–10, item highlight 5 |

### 28.5 Spacing scale
`2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 28` pt.
- Window → pane inset: 8. Terminal padding: 10 horizontal / 6 vertical (configurable).
- Card inner horizontal padding: 10. Separator inset: 10.
- Content margins in Settings detail: 20. Content width: 560.
- Section header → card: 8. Card → next section header: 24–28. Card → card (same section): 10. Card → footnote: 8.
- Sidebar: rows 32 pt, groups separated by about 12 pt, row inset 6.

### 28.6 Heights
| Element | pt |
|---|---|
| Main toolbar | 46 |
| Tab pill | 30 (width 240 in "not fill" mode) |
| Pane header | about 28 |
| Terminal line (Menlo 12) | 14 |
| Settings toolbar | about 52 (nav pill 35) |
| Form row: single / with subtitle | 39 / 45–46 |
| Server status row | 56 |
| Sidebar row / Server row | 32 / 40 |
| Toggle | 20 (× 36 wide) |
| Segmented control | 28 |
| Buttons | 22–24 (sheet footer 30) |
| Text field | 22–24; search 28 |
| Shortcut chip | 24 × 160 |
| Menu row | 24 |
| Font list row | 28 |

### 28.7 Typography
| Role | Font | Size | Weight |
|---|---|---|---|
| Settings page title | SF Pro | 15 | Bold |
| Sheet title | SF Pro | 17 | Bold / Semibold |
| Section header | SF Pro | 13 | Bold (semibold) |
| Row label / body / buttons / menu | SF Pro | 13 | Regular |
| Row subtitle, footnote, caption, tile label | SF Pro | 11 (captions 12) | Regular |
| Selected tile label | SF Pro | 11 | Bold |
| Sidebar label (selected) | SF Pro | 13 | Regular (Semibold) |
| Toolbar session name | SF Pro | 13 | Semibold |
| Tab title / pane title | SF Pro | 13 | Regular |
| Shortcut chip glyphs | SF Pro | 13 | Semibold |
| "Record Shortcut" placeholder | SF Pro | 12 | Regular |
| Empty-state title / body | SF Pro | 15 | Bold / Regular |
| About: name / version / meta | SF Pro | 14 bold / 11 medium / 11 | |
| Terminal & previews | Menlo (user font) | 12 | Regular (bold/italic faces used) |
| Hex values, `index:`/`key:` params, startup command, commit hashes | SF Mono / Menlo | 11–12 | Regular |

---

## 29. Settings schema (from pages 005–070)

Keys are proposed names (dot-namespaced). Defaults are the values shown in the screenshots, which appear to be a near-default install.

### server
| Key | Type | Value shown | Options / notes |
|---|---|---|---|
| server.running | action/status | Running for 10m | Stop Server... button |
| server.remoteAddress | read-only string | https://shuvbot-rex.tail586a6d.ts.net | copy + Pair (QR) |
| tailscale.signedIn | status | Signed in as shuv1337@github | Sign Out... |
| tailscale.serve | bool | true | "Serve over Tailscale" |
| tailscale.limitToAccount | bool | true | |
| tailscale.tags | read-only | None | help ? |
| tailscale.controlServer | read-only | Tailscale | help ? |
| tailscale.preferredHostname | string | "shuvbot-rex" | |
| client.label | string | "" (placeholder "shuvbot") | |
| client.remoteControl | bool | true | |

### interface
| Key | Type | Default | Options |
|---|---|---|---|
| appearance.colorScheme | enum | auto | auto, light, dark |
| appearance.interfaceStyle | enum | classic | classic, glass |
| appearance.tintWithTheme | bool | true | |
| toolbar.layout | enum | above | above, leftSide, rightSide |
| toolbar.behavior | enum | alwaysShow | alwaysShow, showOnHover, hidden |
| panes.style | enum | comfortable | comfortable, compact |
| panes.headerBehavior | enum | alwaysShow | alwaysShow, showOnHover, hidden |
| gestures.trackpad | bool | true | |
| animation.style | enum | snappy | snappy, natural, off |
| appIcon.variant | enum | default | default (Dynamic), bright, twilight |
| appIcon.show | enum | dockAndMenuBar | dockAndMenuBar, dockOnly, menuBarOnly |
| window.showOnLaunch | bool | true | |
| tabs.fillAvailableSpace | bool | false | |
| tabs.iconCount ("Show tab icons") | int slider | 3 | 0–5, step 1 |
| tabs.iconColor | enum | always | always, forActivePanes, forActiveTabs, never |
| tabs.shellIconTheme | enum | default | default, useTheme, useThemeAccent |
| panes.padding.horizontal | int (stepper) | 10 | pt |
| panes.padding.vertical | int (stepper) | 6 | pt |
| panes.fillWithProgramColors | enum | automatic | off, automatic, always |
| panes.includeHeaderInFill | bool | true | |
| panes.highlightActiveEdges | bool | false | |
| panes.fadeInactive | enum | surfaceAndContent | off, surface, content, surfaceAndContent |
| panes.fadeForInactiveWindows | bool | true | |
| splits.autobalance | bool | true | |
| focus.followsMouse | bool | false | |

### themes
| Key | Type | Default | Options |
|---|---|---|---|
| theme.light | theme id | Merino Light | Merino Light, Alpine Milk, Buttercream Diner, Coastal Linen, Glaci…, custom |
| theme.dark | theme id | Merino Dark | Merino Dark, Abyssal Trench, Basalt Shore, Cathode Amber, Charco…, custom |
| theme.light.extendedPalette | bool | true | |
| theme.dark.extendedPalette | bool | true | |
| (action) import | file | — | Ghostty or iTerm theme file |
| Theme object | name, background, foreground (Text), cursor, cursorText, selection, selectedText, ansi[0..7], ansiBright[0..7], extendedPalette{enabled, autoRegenerate, reverse (light only)}, colorCube, grayscale | | |

### terminal
| Key | Type | Default | Options |
|---|---|---|---|
| font.family | string | Menlo | picker: Monospaced / All Fonts |
| font.style | enum | Regular | Regular, Italic, Bold, Bold Italic |
| font.size | number | 12 | pt, stepper |
| font.weight | int | 400 | disabled for fixed faces |
| font.lineHeight | number | 0 | %, stepper |
| font.characterSpacing | number | 0 | stepper |
| font.characterSpacingUnit | enum | px | px, % |
| font.ligatures | bool | true | |
| font.renderBoldItalic | enum | both | both, boldOnly, italicOnly, neither |
| font.smoothing | bool | false | |
| font.fallbacks | string[] | [] | Add... (font picker, All Fonts) |
| colors.improveContrast | bool | true | |
| colors.forceThemePalette | bool | false | |
| colors.displayP3 | bool | false | |
| cursor.style | enum | block | block, bar, underline |
| cursor.blink | enum | normal | off, slow, normal, fast, custom |
| cursor.forceStyle | bool | false | |
| keyboard.showKeySequenceHints | bool | true | |
| keyboard.optionKey | enum | automatic | automatic (by keyboard layout), composes, sendsAlt, leftSendsAlt, rightSendsAlt |
| scrolling.smooth | bool | false | |
| resizing.smooth | bool | true | |
| selection.copyOnSelect | bool | false | |
| selection.animateCopy | bool | true | |
| selection.foreground | enum | theme | theme, cellForeground, cellBackground |
| selection.background | enum | theme | theme, cellForeground, cellBackground |
| selection.roundedCorners | bool | true | |
| links.openApps | enum | askFirst | askFirst, alwaysOpen, neverOpen |
| pathBrowser.showRecent | bool | true | shortcut ^⌘I |
| titles.preferGenerated | bool | true | |
| shell.startupCommand | string | "" (placeholder "Default login shell") | |

### shortcuts
| Key | Type | Notes |
|---|---|---|
| shortcuts.<action> | key-chord[] | See the §20.4 table for all actions and defaults. GUI-recorded overrides take priority over the file config. Menu: Copy Configuration File Path, Copy Shortcuts as Lua, Reset All... |
| shortcuts.goToTab[index] | read-only | index 1–8 → ⌘1–⌘8, index -1 → ⌘9 |
| shortcuts.sendKey[key] | read-only | ctrl+u ← ⌘⌫, ctrl+a ← ⌘←, ctrl+e ← ⌘→, alt+b ← ⌥←, alt+f ← ⌥→ |

### integrations
| Key | Type | Default |
|---|---|---|
| agents.integrate | bool | true |
| agents.nameSessions | bool | true |

### notifications
| Key | Type | Default | Options |
|---|---|---|---|
| inApp.position | enum | bottomRight | topLeft, topCenter, topRight, bottomLeft, bottomCenter, bottomRight |
| activity.showInTabs | bool | true | |
| activity.systemNotifications | bool | true | |
| activity.badgeDock | bool | true | |
| activity.playSounds | bool | true | |
| activity.soundVolume | float 0–1 | about 0.75 | slider |
| activity.includeIdle | bool | true | |
| activity.showEachProcess | bool | true | |
| status.<working/blocked/error/done>.enabled | bool | true | |
| status.<s>.showInTabs | bool | true (all) | |
| status.<s>.systemNotification | bool | working false; others true | |
| status.<s>.badgeDock | bool | working false; others true | |
| status.<s>.playSound | bool | working false; others true | |
| status.<s>.sound | enum | blocked Attention, error Error, done Success | Attention, Warning, Error, Success, Ready, Loading, Tap |
| system.terminalNotifications | bool | true | OSC 9 / OSC 777 |
| system.tailscaleSignIn | bool | true | |
| system.tailscaleDeviceApproval | bool | true | |

### remote hosts
| Key | Type | Notes |
|---|---|---|
| remoteHosts[] | {url: string, name: string, icon: enum} | url placeholder "https://machine.tailnet.ts.net"; name placeholder "Host Name"; icon ∈ globe (default), server, cloud, macbook, macMini, macStudio, desktop |

### developer
| Key | Type | Default | Options |
|---|---|---|---|
| developer.mode | bool | true | |
| updates.channel | enum | bleedingEdge | preview, bleedingEdge |
| rex.location | enum | includedWithApp | includedWithApp ("Included with Rex.app"), sourceCheckout |
| localApi.url | read-only | unix:///Users/shuv/Library/Application%20Support/rex/server.sock | copy |
| webClientOrigins | string[] | [] (+ built-in default https://rex.superlogical.com) | wildcards allowed |
| updates.autoDownload | bool | true | |
| updates.autoInstall | bool | true | |
| terminal.anchoring | enum | top | top, bottom |
| experimental.newQuickSwitcher | bool | false | |
| experimental.quickLookLinks | bool | true | |
| experimental.cursorShaders | bool | false | |
