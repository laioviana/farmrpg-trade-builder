/** Item-name suggestions for the item fields (replaces a native <datalist>, which is slow and erratic on mobile). */

export const norm = (n: string) => n.trim().toLowerCase().replace(/[‘’]/g, "'");

export interface Index {
  names: string[];
  keys: string[];
}

/** Precompute normalized keys once, so each keystroke only scans strings. */
export function index(names: Iterable<string>): Index {
  const list = [...new Set(names)].sort((a, b) => a.localeCompare(b));
  return { names: list, keys: list.map(norm) };
}

/**
 * Up to `limit` names matching `query`, best first:
 * names starting with the query, then names with a word starting with it, then any other substring match.
 * An empty query, or one that is already an exact name with nothing longer to offer, gives no suggestions.
 */
export function suggest(idx: Index, query: string, limit = 8): string[] {
  const q = norm(query);
  if (!q) return [];
  const tiers: string[][] = [[], [], []];
  for (let i = 0; i < idx.keys.length; i++) {
    const k = idx.keys[i];
    const at = k.indexOf(q);
    if (at < 0) continue;
    const tier = at === 0 ? 0 : /[\s(\-'/]/.test(k[at - 1]) ? 1 : 2;
    tiers[tier].push(idx.names[i]);
    if (tiers[0].length >= limit) break;
  }
  const out = tiers.flat().slice(0, limit);
  if (out.length === 1 && norm(out[0]) === q) return [];
  return out;
}
