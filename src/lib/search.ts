// Typeahead ranking for the header search. Lower score = closer match; null = no match.

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

/**
 * How closely `text` matches `query`. Every query word must match somewhere in the text.
 * Per word: 0 = the whole text equals it, 1 = text starts with it, 2 = a word starts with it,
 * 3 = it appears inside a word. The total is the score.
 */
export function matchScore(text: string, query: string): number | null {
  const t = fold(text);
  const q = fold(query);
  if (!q) return null;
  if (t === q) return 0;
  const words = t.split(/[^a-z0-9]+/).filter(Boolean);
  let score = 0;
  for (const token of q.split(/\s+/)) {
    if (t.startsWith(token)) score += 1;
    else if (words.some((w) => w.startsWith(token))) score += 2;
    else if (t.includes(token)) score += 3;
    else return null;
  }
  return score;
}

/** Items that match, closest first (ties keep their original order), at most `limit`. */
export function rankMatches<T>(items: readonly T[], query: string, text: (item: T) => string, limit: number): T[] {
  return items
    .map((item, i) => ({ item, i, s: matchScore(text(item), query) }))
    .filter((r): r is { item: T; i: number; s: number } => r.s !== null)
    .sort((a, b) => a.s - b.s || a.i - b.i)
    .slice(0, limit)
    .map((r) => r.item);
}
