# Design review 1: Nex vs Rex screenshots

How this was measured: Nex captures are Windows at 1.5x, so every Nex number below is already divided by 1.5 and given in pt. Rex captures are 1x (1 px = 1 pt). Colours were sampled with PIL. The side-by-side crops are in the session scratchpad `crops/` folder, with Rex scaled 1.5x above Nex. Platform differences (caption buttons, Segoe vs SF, PowerShell, Ctrl vs ⌘ glyphs) are ignored.

Overall verdict: the token layer is mostly right. Chrome colours (`#0B0F13`, `#0F1217`, `#1C1D20`, `#333436`, `#0055BF`, `#12161A`, `#26292D`), the 13 pt type scale, the 28 pt rows, the 46 pt toolbar, and the palette, activity and find widths all match within about 1 pt. Most of the "far from Rex" impression comes from a few things:
- one component bug (disabled `IconButton`s collapse),
- wrong glyphs (Lucide stand-ins for SF Symbols, drawn too small and too thin),
- the Settings window opening at its minimum size,
- art that is missing or wrong (appearance tiles, theme tiles),
- a heavier terminal font,
- a handful of extra elements Rex doesn't have.

Priorities: **P0** = obviously wrong or broken-looking, **P1** = noticeable, **P2** = polish.

---

## 0. Cross-cutting

| # | Pri | Issue | Measured (Rex → Nex) | Where / fix |
|---|---|---|---|---|
| 0.1 | **P0** | **Disabled icon buttons lose their box and collapse to glyph size.** In `IconButton` the `v().box` classes (`w-6 h-6`, `w-8 h-8`) are only applied when *not* disabled, so a disabled button shrinks to its 12–13 pt glyph. This causes (a) the uneven pane-header pitch on a single pane and (b) the broken-looking Settings back/forward pill (both buttons disabled, so the pill is 45 pt instead of 73 pt). | Pane header pitch: Rex 24/24/24/24 pt → Nex 30, 25, 19 pt (01-main, x = 1810/1855/1892/1920 px). Nav pill: Rex 73 × 35 → Nex 45 × 33. | `src/ui/button.tsx` `IconButton`: always apply the size classes (`w-6 h-6` etc.) and drop only the hover/active classes when disabled. |
| 0.2 | P1 | **Glyphs are about 30% smaller and thinner than Rex's SF Symbols** everywhere in popovers: the palette chevron is 6 pt tall vs 10 pt, the switcher checkmark is about 8 pt and hairline vs about 12 pt and bold, and the find chevrons are 6 × 4 pt vs 9 × 6 pt. Lucide at `strokeWidth 1.75` and 11–12 px reads as faint next to 13 pt medium text. | See sections 3–6. | `src/ui/icon.tsx` default `strokeWidth` (try 2–2.25 for sizes ≤ 13). Bump `PanelRow` chevron from `size={11}` to 13 and check from 12 to 14 (`src/ui/panel.tsx`). Bump the find arrows to 14. |
| 0.3 | P1 | **Lucide stand-ins that don't read as the Rex glyph.** Session icon `Layers` (a diamond stack) vs Rex `square.stack` (a tray with two lines above). New Session `SquarePlus` vs a stack with a + badge. Pane style "Comfortable" `Layers` vs a 2 × 2 grid. "Compact" `Columns2` vs a window with 4 quadrants. Activity filter `ListFilter` vs `line.3.horizontal.decrease.circle` (lines inside a circle). Pane split icons are square (`Columns2`/`Rows2`, 11 × 11 pt) vs Rex's landscape 13 × 10 pt rectangles. | n/a | `src/ui/icons.ts`. Candidates: `stack` → Lucide `Archive`/`SquareStack` or a custom glyph; comfortable → `LayoutGrid`; compact → `Grid2x2`/`LayoutPanelTop`; `filter` → `ListFilter` inside `Circle` (custom) or `CircleEllipsis`-like custom; split → `PanelLeft`-style with a 4:3 frame. |
| 0.4 | P1 | **Terminal monospace renders noticeably heavier than Rex's Menlo regular.** This shows in the main terminal, in the Settings preview (line 1 is not marked bold but reads bold), and in the font field. Vertical stems are about 1.5 pt vs about 1.1 pt in Rex. | Stem of "P" in `PS` = 171/232/118 luminance across 3 px (1.5 pt). The Rex "L" stem is 170/104 across about 1.2 px. | `theme.json` `font-mono` = "Cascadia Mono, Consolas, …". Cascadia Mono's regular is heavier than Menlo. Check that weight 400 is actually selected (Cascadia ships variable weights) and the text gamma. Consider Consolas first, or Cascadia Mono at weight 350. |

---

## 1. Main window (01-main, 02-split vs 001)

### Toolbar (`src/workspace/Toolbar.tsx`)
| # | Pri | Issue | Rex → Nex | Fix |
|---|---|---|---|---|
| 1.1 | P1 | Session-pill icon is the wrong glyph (see 0.3): Lucide layers diamond vs Rex tray. | 14 pt `#A2A9AF` both; the shape differs. | `SessionPill` `Icon name="stack"` maps to `Layers` in `icons.ts`. |
| 1.2 | P2 | The tab's shell-icon tile is **lighter** than the pill, so it inverts Rex. In Rex it is darker than the pill with a faint border. | Rex tile `#26282C` on pill `#2A2C30` → Nex tile `#3A3D41` on `#2A2C30`. | `ShellTile` `bg-tab-icon` (`src/ui/marks.tsx`) / `theme.json` `tab-icon`. |
| 1.3 | P2 | The active tab pill has a visible 1 pt ring (`border-tab-border`, `#3B3D41` at top). Rex has only a 1 pt top highlight `#3E4044`, with no full outline. | n/a | `TabPill` `border … border-tab-border`. Use a top-only highlight (inset shadow) or drop the border. |
| 1.4 | P2 | Tab title copy "powershell — ~" vs Rex "shuv@shuvbot:~" (the shell-set title). This is acceptable, but the em-dash plus tilde reads oddly. Prefer the shell's own OSC title when present. | n/a | `src/workspace/titles.ts` `tabTitle`. |
| ✓ | n/a | These match: toolbar height 46, pill 240 × 30, radius 15, pill fill `#2A2C30`, title 13 pt `#E1EAF1`, session label 13 pt semibold `#A3A9AF`, eye/⌘/+ at 34 pt pitch and `#A3A9AF`. | n/a | n/a |

### Pane (`src/workspace/Panes.tsx` `PaneCard`)
| # | Pri | Issue | Rex → Nex | Fix |
|---|---|---|---|---|
| 1.5 | **P0** | Header action pitch is uneven when only one pane is open (0.1). Zoom and close crowd into the corner. | 24 pt even → 30/25/19 pt. | `IconButton` fix in 0.1. |
| 1.6 | P1 | The **Float pane** button (two overlapping squares, 3rd of 5) is missing, so there are 4 icons instead of 5. Even if float isn't implemented, Rex shows it disabled. | 5 → 4 icons. | Add `IconButton icon="float"` (disabled) between split-down and zoom. |
| 1.7 | P1 | Header icons are too bright and slightly too big. Enabled: Rex `#595E63` 13 × 10 pt → Nex `#8A9096` 11 × 11 pt. Disabled: Rex `#1C1F24` (almost invisible) → Nex `#2E3438` (clearly visible). | n/a | `theme.json` `pane-icon` → about `#595E63`, `pane-icon-disabled` → about `#1C1F24`. Hover brightens to `#8A9096`. |
| 1.8 | P2 | Pane title weight is `font-medium`, where Rex's single-pane title is regular. | n/a | `PaneCard` title `font-medium` → regular (keep medium only if it marks focus in splits). |
| 1.9 | P2 | Leading `>_` glyph is a little small and thin. | Rex 11 × 9 pt bold-ish → Nex 9 × 8 pt. | `Icon name="terminal" size={12}` → 13–14, heavier stroke. |
| 1.10 | P2 | Pane corner radius looks about 9–10 pt vs Rex about 6–7 pt in 001. Spec part 1 says 6 and part 2 says 10; at 6× zoom the 001 corner is about 6–7 pt. | n/a | `tokens.ts` `radius.pane` 10 → 7 (check against 089/125 too). |
| 1.11 | P2 | The 1 pt pane border renders as 2 device px (`#22252A` + `#191B21`), which is softer than Rex's crisp line. | n/a | Fine at 1.5x. Ignore unless it looks blurry at 100%. |
| ✓ | n/a | These match: 8 pt gutter, pane bg `#0F1217`, border `#22252A`, title centre 18 pt below pane top, text x-inset ≈ 11 pt, inactive split pane fades title and text. | n/a | n/a |

---

## 2. Command palette (03, 04 vs 090) — `src/overlays/CommandPalette.tsx`, `src/ui/panel.tsx`

| # | Pri | Issue | Rex → Nex | Fix |
|---|---|---|---|---|
| 2.1 | P1 | The sub-page chevron `›` is too small and thin, and nearly disappears on unselected rows. | 10 pt tall → 6 pt. | `PanelRow` chevron `size={11}` → 13, stroke ≥ 2. |
| 2.2 | P2 | Shortcut text is dimmer than Rex. | `#828385` → `#727274`. | `theme.json` `shortcut` → `#828385`/`#8B8C8D`. |
| 2.3 | P2 | Windows shortcut strings are long ("Ctrl+Alt+Shift+W"), which turns the right column into a wall of grey. Consider rendering Ctrl/Alt/Shift as compact keycap tokens, or use a lighter "Ctrl Alt Shift W" with thin spacing. Shortcuts that are always paired with a chevron could also drop the chevron on Windows. | n/a | `shortcutLabel` in `panel.tsx`. |
| 2.4 | P2 | Filter matches render bold (in "Split Pane Right" the matched letters are bold and the rest medium), which makes the word jitter. Rex has no fuzzy filter capture; if kept, use colour or underline instead of weight on the selected row. | n/a | `Highlighted` (`panel.tsx`) `font-bold`. |
| 2.5 | P2 | The footer hint label is a touch large and bright. | Rex 11 pt `#767C81` → Nex about 11.5 pt `#8B8C8D`. | Footer `Text` class in `CommandPalette.tsx`. |
| ✓ | n/a | These match: width 328 vs 331, top 77 pt, row 28, field 30, fill `#1C1D20`, field `#333436`, selection `#0055BF`, footer keycap 16 pt. | n/a | n/a |

## 3. Session switcher (05 vs 089) — `src/overlays/SessionSwitcher.tsx`

| # | Pri | Issue | Rex → Nex | Fix |
|---|---|---|---|---|
| 3.1 | P1 | The popover is too wide. | 195 pt → 237 pt. | `PanelFrame width={240}` → 195 (the file's own header comment says 195; `tokens.size.switcherWidth` also says 240). |
| 3.2 | P1 | **"New Session" text is misaligned**: it starts 22 pt right of the session names, because the icon is added after the check column. In Rex the icon sits *in* the check column and all labels align at one x. | Names x = 43 pt, New Session x = 65 pt (Nex). Rex has one column. | `PanelRow`: when `icon` and `checkColumn` are both set, render the icon inside the 14–22 pt leading column instead of after it. |
| 3.3 | P1 | The checkmark is hairline and small (about 8 pt). Rex's is bold, about 12 pt, and white on the selection. | n/a | `PanelRow` check `size={12}` → 14, stroke about 2.5. |
| 3.4 | P2 | The New Session glyph is `SquarePlus`; Rex uses a stack with a + badge. The "Add Remote Host…" row (globe + badge, inset separator) is missing. That is a feature gap, so add it only if remote hosts exist. | n/a | `icons.ts` `stackPlus`. |
| ✓ | n/a | These match: pill open state `#1C1D20` capsule, top 44 pt, row 28, selection capsule `#0055BF`, shortcut `#B2CCEC` on selected. | n/a | n/a |

## 4. Activity popover (06 vs 091) — `src/overlays/ActivityPopover.tsx`

| # | Pri | Issue | Rex → Nex | Fix |
|---|---|---|---|---|
| 4.1 | P1 | **Anchored to the window edge, not the eye button.** `right: 70` is Rex's mac value. On Windows the 138 pt of caption buttons push the eye left, so the popover hangs under the caption buttons, 159 pt right of the eye. | Rex: right edge = eye centre + 21 pt. Nex: eye centre + 159 pt. | Compute from the eye button's frame (or `right: 70 + captionWidth` on Windows, ≈ 210). |
| 4.2 | P2 | The empty state uses jargon: "Programs that report their status (OSC 7501, progress or bells) show here." It also has a 26 pt pulse icon plus a bold title that makes the empty popover 172 pt tall. Rex isn't captured empty, but its tone is plain. | n/a | Copy: "Programs that are working, waiting or finished will show here." Shrink to one muted 13 pt line in a 44 pt row. |
| 4.3 | P2 | The filter glyph lacks Rex's surrounding circle (0.3). The field is pill-shaped and 31 pt tall. Rex looks like 28 pt with a softer radius (about 10–14). | n/a | `PanelSearch icon="filter" capsule`. |
| 4.4 | P2 | The filter field auto-focuses and shows a caret. In Rex the list has focus; nothing is focused in the field. | n/a | Pass `autoFocus={false}` for this instance (`PanelSearch` hard-codes `autoFocus`). |
| ✓ | n/a | These match: width 299 vs 301, top 44, eye pressed circle about 31 pt `#1C2125`-ish. | n/a | n/a |

## 5. Find bar (07 vs 125/126) — `src/overlays/FindBar.tsx`

| # | Pri | Issue | Rex → Nex | Fix |
|---|---|---|---|---|
| 5.1 | P1 | The terminal *background* doesn't dim while Find is open; only the text dims. Rex drops the pane bg to `#080A0C`, so the bar and matches pop. | `#080A0C` → `#0F1217` (unchanged). | `NexTerminal dim` should also darken the bg (or overlay `rgba(0,0,0,.45)` on the content area, not the header). |
| 5.2 | P1 | The arrows and close are too small. | Chevrons 9 × 6 → 6 × 4 pt. Close 8 → 6 pt. | `IconButton` `plain` size 12 → 14 for these three, stroke 2. |
| 5.3 | P2 | The arrows, count and close are too bright. | Rex count `#767C81`, arrows `#64696D` → Nex `#A3A9AF`. | Use `fg-muted`/`panel-placeholder` tones. |
| 5.4 | P2 | The outer border is weaker: Rex's inner edge `#333436` reads as a crisp ring, Nex's `#27292B` disappears. | n/a | Check that `border-panel-border` resolves to `#333436` here (the sample says `#27292B`). |
| 5.5 | P2 | The caret is white; Rex's is accent blue. | n/a | Input `caretColor` = accent. |
| 5.6 | P2 | "0/0" for no matches. Rex shows nothing for an empty query (same here), but consider "No results" in muted text, or a red-tinted count, for a query with no hits. | n/a | `counter()`. |
| ✓ | n/a | These match: 297 × 35 vs 298 × 36, top 44 pt below pane top, capsule, fill `#1C1D20`. | n/a | n/a |

---

## 6. Settings window shell (08–11 vs 007/022/018/038) — `src/settings/SettingsWindow.tsx`

| # | Pri | Issue | Rex → Nex | Fix |
|---|---|---|---|---|
| 6.1 | **P0** | **The back/forward pill looks broken**: a 45 × 33 blob holding a hairline divider and two 5 pt chevrons. The forward chevron is invisible. | Rex 73 × 35 capsule, two 14 pt chevrons, enabled `#E1EAF1`, disabled `#5D6268`, 1 pt divider `#5B6166`. | Fixed partly by 0.1. Also give the two buttons `w-9 h-[35px]`, icon size 14–15, stroke 2, and set the disabled tone to `#5D6268` (not `pane-icon-disabled`, which is near-black). |
| 6.2 | P1 | **The window opens at its minimum size, 720 × 520**, instead of 816 × 850. Everything is cramped: cards are 465 pt wide instead of 560, and only about 1.5 sections fit. | 816 × 850 → 720 × 520 (the capture is exactly `minSize`). | `<Window … >` has `minSize` but no initial `size`. Add `size={{ width: 816, height: 850 }}` (clamped to the screen). |
| 6.3 | P2 | Sidebar app icons are flat single-colour tiles with thin Lucide glyphs. Rex uses gradient, full-colour tiles: Interface is dark with traffic-light dots, Themes is a conic rainbow, Terminal is green-black with a bright green `>_`, Notifications is a red-orange gradient, Developer is a blue-grey hammer. Glyphs are about 12 pt and white. | n/a | `AppIcon` in `src/ui/form.tsx` (`bg` map). Add per-tone gradients and a bolder glyph. Interface should be a custom "window with 3 dots" glyph, not `AppWindow`. |
| 6.4 | P2 | The sidebar search fill is slightly too light. | `#202328` → `#26272A`. | `PanelSearch alt` → `bg-panel-field-alt` token. |
| 6.5 | P2 | The Shortcuts page lacks the 36 pt circular "…" header button (Configuration menu). | n/a | `SettingsWindow` title bar trailing slot. |
| ✓ | n/a | These match: sidebar 214 pt and `#0F1217`, detail `#0B0F13`, row pitch 32, selected row `#191D22` radius 8 with a semibold label, title 15 pt bold, section header x-offset 30 pt, card x-offset 20 pt, card `#12161A` radius 10, separators `#26292D`, toggle 36 × 20 `#0676FD`, segmented 27–28 pt. | n/a | n/a |

### Interface page (08 vs 007/016) — `src/settings/InterfacePages.tsx`
| # | Pri | Issue | Rex → Nex | Fix |
|---|---|---|---|---|
| 6.6 | **P0** | **The "Light" colour-scheme tile shows a *dark* window**, identical to "Dark". The "Auto" tile's light half is also dark. `SchemeArt` `half(false)` uses `bg-card` (dark) and a dark inner frame. | Rex Light tile: white window `#F5F5F5`-ish on a blue wallpaper. | `SchemeArt`: the light half needs hard-coded light colours (white chrome, `#E6E6E6` panes) since they are illustration, not tokens. |
| 6.7 | P1 | The tiles lack Rex's **blue wallpaper backdrop** (`#0A3D8F`→`#1257C0` diagonal shapes) and the window mock is a bare outline. Rex shows a tiny toolbar plus a 2-pane grid. In ours the tiles are near-black squares on a near-black card. | n/a | `SchemeArt` outer `bg-toolbar-pressed` → a blue gradient. Add the pane grid. |
| 6.8 | P1 | Tiles are **centred** with no caption. Rex left-aligns them under a muted 13 pt caption "Color scheme". | n/a | `flex-row gap-3 justify-center` → left-aligned, add `TileCaption "Color scheme"`. |
| 6.9 | P2 | "Tint with theme" has a subtitle ("Colors the window around panes with the terminal theme.") that Rex doesn't have, which makes the row 46 pt instead of 39. | n/a | Drop the `description`. |
| 6.10 | P2 | Segmented control: the selected label is `font-medium` (in Nex it renders semibold-looking); Rex's selected label is regular weight with only the fill changing. The icons are wrong (0.3). | n/a | `Segmented` in `src/ui/controls.tsx` drops `font-medium`. In `InterfacePages` swap the icons. |
| 6.11 | P2 | Missing rows Rex shows: Interface style (Classic/Glass), Toolbar layout (Above/Left Side/Right Side). These are feature gaps; skip unless implemented. Do not show disabled stubs. | n/a | n/a |

### Terminal page (09 vs 022) — `src/settings/TerminalPage.tsx`
| # | Pri | Issue | Rex → Nex | Fix |
|---|---|---|---|---|
| 6.12 | P1 | **Typography card structure differs.** Rex has one "Terminal font" row (font name in mono plus a "Choose…" capsule), then a single 4-column row of labelled controls: Font style popup, Font size (with an "AA" glyph) + pt, Weight, Line height (with a glyph) + %. Ours stacks 4 separate 39–60 pt rows, including a 3-line description, so the same content takes about 2× the height. | Rex card about 165 pt tall → Nex about 287 pt. | Rebuild as Rex's compact grid. Move "Character spacing" to an "Advanced font settings" disclosure row as Rex does. |
| 6.13 | P1 | "Terminal font" uses a free-text field with a long explanatory subtitle ("A family name or a list ("Cascadia Mono, Consolas"). Empty uses the platform's…"). Rex shows the resolved font name and a "Choose…" button. | n/a | Show the resolved family (e.g. "Cascadia Mono") in mono `#E1EAF1` plus `Button "Choose…"`. Put the free-text field behind it. |
| 6.14 | P2 | Preview: line 1 reads bold (0.4) and the "(1.24 sec)" italic segment is missing. Rex shows "Build complete!" bold and "(1.24 sec)" italic. The git-branch glyph between `~/rex` and `main` renders as a blank (two spaces). | n/a | `Preview` lines: split line 3 into bold + italic spans. Use a glyph or "⎇". |
| 6.15 | P2 | The preview box sits 8 pt from the card edge with 12 pt inner padding. Rex insets it 6 pt and uses 10 pt padding, and its text is 12 pt Menlo at a 14 pt line height. | n/a | `Preview` `px-2.5 py-2 my-2`. |

### Themes page (10 vs 018) — `src/settings/ThemesPage.tsx`
| # | Pri | Issue | Rex → Nex | Fix |
|---|---|---|---|---|
| 6.16 | P1 | Tile gap is too wide: Rex's visible tiles are 8 pt apart, Nex's 20 pt (`gap-3` plus the 4 pt transparent ring padding on each `Tile`). As a result only 2.5 built-ins are visible vs 3.5 in Rex. | 8 pt → 20 pt. | `TileGroup` `gap-3` → `gap-0` or `gap-0.5` (the ring padding already spaces them). |
| 6.17 | P2 | Palette dots are separate circles with gaps (8 dots). Rex's 9 swatches **overlap** like a chain (each about 12 pt, offset about 9 pt) and include the bg colour first. | n/a | `ThemeArt` swatch row: negative margin `-ml-[3px]` plus a 1 pt ring in the tile bg. |
| 6.18 | P2 | The "~/" chip uses a dark chip on every light theme. Rex tints it with the theme's selection colour (Alpine Milk: light-blue chip, blue text; Buttercream: tan chip). The cursor bar is a plain rectangle where Rex's is a rounded pill with a lighter inner stroke. | n/a | `ThemeArt` in `ThemesPage.tsx` / `src/ui/art.tsx`. |
| 6.19 | P2 | Unselected tiles have no hairline border. Rex gives light tiles a 1 pt `#00000014` and dark tiles a `#FFFFFF14` edge. | n/a | `Tile` inner view. |
| 6.20 | P2 | "+ New" uses a bare plus. Rex uses a circled plus (`plus.circle`) at 12 pt before "New". | n/a | Section accessory. |
| 6.21 | P2 | "Use extended theme palette" toggle row is missing under each tile strip (feature gap). | n/a | n/a |

### Shortcuts page (11 vs 038) — `src/settings/ShortcutsPage.tsx`, `src/ui/marks.tsx`
| # | Pri | Issue | Rex → Nex | Fix |
|---|---|---|---|---|
| 6.22 | P1 | **"Omarchy window keys" card is out of place.** Rex has nothing like it, "Omarchy" is a Linux WM reference that means nothing on Windows, and it pushes the page description below a card. In Rex the description sits directly under the filter field. | n/a | Hide it unless on Linux/Omarchy. Otherwise move it to the bottom as a normal section. |
| 6.23 | P2 | Shortcut chips use `font-semibold tracking-[1px]`, so "Ctrl+Shift+W" looks letter-spaced and heavy. Rex's tracking only spaces discrete glyphs (⌘ N). | n/a | `ShortcutChip`: drop `tracking-[1px]` for text labels (keep it only for symbol glyphs), use `text-[12px] font-medium`. |
| 6.24 | P2 | Commands with 2 bindings stack two chips, which makes a 64 pt row (Command Palette). Rex rows are 39 pt and show the first binding. | n/a | Show the first chip plus "+1" or a hover list. |
| 6.25 | P2 | Filter field: Rex is `#1C1D20` fill with a 1 pt `#2B2D30` border, 28 pt tall, placeholder `#5B5F64`. Nex is `#26272A` with no border, 30 pt tall, placeholder `#84898E` (much brighter). | n/a | Filter `PanelSearch` variant on this page. |
| 6.26 | P2 | Description text is 13 pt-line / about 12 px. Rex's is 11 pt `#777D83` at an 11.5 pt line height. | n/a | Use `type.footnote`. |
| ✓ | n/a | These match: chip 160 × 24, fill `#404549`, radius 5. | n/a | n/a |

---

## 7. Things in Nex that Rex doesn't have and that look out of place
1. "Omarchy window keys" card at the top of Shortcuts (6.22).
2. Explanatory subtitles Rex doesn't show: Tint with theme (6.9), and the 3-line Terminal font description (6.13).
3. Activity empty state with "OSC 7501" jargon and a large icon and heading (4.2).
4. A visible outline ring on the active tab pill (1.3).
5. Bold fuzzy-match letters in palette rows (2.4).
6. Double-stacked shortcut chips (6.24).

## 8. Rex elements missing in Nex (functional gaps, listed for completeness; not design bugs)
- Pane float button (1.6).
- Switcher "Add Remote Host…".
- Palette: Add Remote Host, New Window, Move Tab to New Window, Refresh Sessions, Collapse Other Sessions.
- Settings: Server row, Integrations, Remote Hosts, Interface style, Toolbar layout, Gestures, App Icon, Advanced font settings, Font style/Weight, Force theme palette, Use extended theme palette, the Shortcuts "…" menu.
