// Renders Nexu's app icons from assets/icons/*.svg:
// - assets/icon/variants/<id>.png (256 px, full-bleed: the picker, Nexu's mark
//   and Windows' runtime icon)
// - assets/icon/variants/<id>-macos.png (512 px, inset on a transparent canvas
//   as the Dock's icons are)
// - assets/icon/icon.png and assets/icon/icon-macos.png (the default, Green
//   Graphite, 1024 px, bundled by `nsh package` for Windows and Linux and for
//   macOS)
//
// Apple's macOS template puts the tile at 824 of 1024 pixels, centered, with
// the rest for the shadow. The SVGs already draw the tile with a margin (28…484
// of 512), so the viewBox is cropped to put that tile at 824/1024. Scaling the
// whole SVG canvas to 824 instead applies the margin twice, and the icon shows
// smaller than the others in the Dock.
//
//   bun add --no-save @resvg/resvg-js && bun scripts/render-macos-icons.ts

import { Resvg } from "@resvg/resvg-js";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const TILE = { from: 28, to: 484 }; // the tile in the SVGs' 512 viewBox
const SHARE = 824 / 1024;

function render(svg: string, out: string, size: number) {
  writeFileSync(out, new Resvg(svg, { fitTo: { mode: "width", value: size } }).render().asPng());
}

function renderFull(svgPath: string, out: string, size: number) {
  render(readFileSync(svgPath, "utf8"), out, size);
}

function renderMacos(svgPath: string, out: string, size: number) {
  const tile = TILE.to - TILE.from;
  const width = tile / SHARE;
  const x = (TILE.from + TILE.to) / 2 - width / 2;
  const svg = readFileSync(svgPath, "utf8").replace(/viewBox="[^"]+"/, `viewBox="${x} ${x} ${width} ${width}"`);
  render(svg, out, size);
}

const icons = join(root, "assets/icons");
const variants = join(root, "assets/icon/variants");
for (const file of readdirSync(icons).filter((f) => f.endsWith(".svg"))) {
  const id = file.replace(/^nex-icon-/, "").replace(/\.svg$/, "");
  renderFull(join(icons, file), join(variants, `${id}.png`), 256);
  renderMacos(join(icons, file), join(variants, `${id}-macos.png`), 512);
}
const byDefault = join(icons, "nex-icon-green-graphite.svg");
renderMacos(byDefault, join(root, "assets/icon/icon-macos.png"), 1024);
renderFull(byDefault, join(root, "assets/icon/icon.png"), 1024);
