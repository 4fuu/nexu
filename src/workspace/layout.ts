// A tab's split layout as rectangles in points: panes, and the dividers
// between them (what a drag resizes). Computed from the server's layout;
// panes are placed by these, never nested, so a change of layout moves
// terminals without making them again.

import type { Axis, Layout } from "../nex/types";

export interface PaneRect {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DividerRect {
  /** The split's path from the root (child indices). */
  path: number[];
  /** The divider sits after child `index`. */
  index: number;
  axis: Axis;
  x: number;
  y: number;
  w: number;
  h: number;
  /** The split's shares, and its length along its axis (gaps excluded). */
  shares: number[];
  length: number;
}

export function computeRects(layout: Layout, x: number, y: number, w: number, h: number, gap: number) {
  const panes: PaneRect[] = [];
  const dividers: DividerRect[] = [];
  walk(layout, [], x, y, w, h);
  return { panes, dividers };

  function walk(l: Layout, path: number[], x: number, y: number, w: number, h: number) {
    if ("Pane" in l) {
      panes.push({ id: l.Pane, x, y, w, h });
      return;
    }
    const { axis, children } = l.Split;
    const n = children.length;
    const total = axis === "Horizontal" ? w : h;
    const length = Math.max(0, total - gap * (n - 1));
    const shares = children.map(([s]) => s);
    let offset = 0;
    children.forEach(([share, child], i) => {
      const size = i === n - 1 ? length - offset : Math.round(length * share);
      if (axis === "Horizontal") walk(child, [...path, i], x + offset + gap * i, y, size, h);
      else walk(child, [...path, i], x, y + offset + gap * i, w, size);
      offset += size;
      if (i < n - 1) {
        const pos = offset + gap * i;
        // The divider's hit area spans the gap, at least 6 pt.
        const hit = Math.max(gap, 6);
        if (axis === "Horizontal") dividers.push({ path, index: i, axis, x: x + pos + gap / 2 - hit / 2, y, w: hit, h, shares, length });
        else dividers.push({ path, index: i, axis, x, y: y + pos + gap / 2 - hit / 2, w, h: hit, shares, length });
      }
    });
  }
}

/** `layout` with the split at `path` given `shares`. */
export function withShares(layout: Layout, path: number[], shares: number[]): Layout {
  if (path.length === 0) {
    if ("Pane" in layout) return layout;
    return { Split: { axis: layout.Split.axis, children: layout.Split.children.map(([, c], i) => [shares[i], c]) } };
  }
  if ("Pane" in layout) return layout;
  const [head, ...rest] = path;
  return {
    Split: {
      axis: layout.Split.axis,
      children: layout.Split.children.map(([s, c], i) => [s, i === head ? withShares(c, rest, shares) : c]),
    },
  };
}

/** Moves the divider after `index` by `delta` points, keeping each side at
 * least `min` points. */
export function dragShares(shares: number[], index: number, delta: number, length: number, min: number): number[] {
  const out = [...shares];
  const sizeA = shares[index] * length;
  const sizeB = shares[index + 1] * length;
  const clamped = Math.max(min - sizeA, Math.min(sizeB - min, delta));
  out[index] = (sizeA + clamped) / length;
  out[index + 1] = (sizeB - clamped) / length;
  return out;
}
