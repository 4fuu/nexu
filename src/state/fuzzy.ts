// Finding things by name or by abbreviation, as Rex's lists do: "splr"
// finds "Split Right", "nt" finds "New Tab". A match returns the matched
// character indices, which the row lights up, and a score for ordering.

export interface FuzzyMatch {
  score: number;
  indices: number[];
}

const isBoundary = (text: string, i: number) => {
  if (i === 0) return true;
  const prev = text[i - 1];
  const c = text[i];
  return /[\s\-_/.:@~]/.test(prev) || (prev === prev.toLowerCase() && c !== c.toLowerCase());
};

/** Matches `query` against `text`: `null` when it does not. */
export function fuzzy(query: string, text: string): FuzzyMatch | null {
  const q = query.trim().toLowerCase();
  if (!q) return { score: 0, indices: [] };
  const t = text.toLowerCase();

  // A plain substring is best, at a word start better still.
  const at = t.indexOf(q);
  if (at >= 0) {
    const indices = Array.from({ length: q.length }, (_, k) => at + k);
    return { score: 1000 - at + (isBoundary(text, at) ? 200 : 0) - text.length * 0.1, indices };
  }

  // Otherwise each query character in order, preferring word starts.
  const indices: number[] = [];
  let score = 0;
  let ti = 0;
  let prevMatch = -2;
  for (const qc of q) {
    if (qc === " ") continue;
    // Prefer the next word start that holds the character.
    let found = -1;
    for (let k = ti; k < t.length; k++) {
      if (t[k] === qc && isBoundary(text, k)) {
        found = k;
        break;
      }
    }
    // A run continuing the previous match is as good.
    if (prevMatch >= 0 && t[prevMatch + 1] === qc && (found < 0 || found > prevMatch + 1)) found = prevMatch + 1;
    if (found < 0) found = t.indexOf(qc, ti);
    if (found < 0) return null;
    score += isBoundary(text, found) ? 30 : found === prevMatch + 1 ? 20 : 2;
    indices.push(found);
    prevMatch = found;
    ti = found + 1;
  }
  return { score: score - text.length * 0.2, indices };
}

/** `items` that match `query`, best first (input order when `query` is empty). */
export function fuzzyFilter<T>(query: string, items: T[], key: (t: T) => string): { item: T; match: FuzzyMatch }[] {
  if (!query.trim()) return items.map((item) => ({ item, match: { score: 0, indices: [] } }));
  const out: { item: T; match: FuzzyMatch; i: number }[] = [];
  items.forEach((item, i) => {
    const m = fuzzy(query, key(item));
    if (m) out.push({ item, match: m, i });
  });
  out.sort((a, b) => b.match.score - a.match.score || a.i - b.i);
  return out.map(({ item, match }) => ({ item, match }));
}
