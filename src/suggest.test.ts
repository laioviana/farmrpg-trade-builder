import { describe, expect, it } from 'vitest';
import catalog from './data/items.json';
import { index, suggest } from './suggest';

const idx = index(['Apple', 'Apple Cider', 'Pineapple', 'Green Apple Pie', 'Iron', 'Iron Ring', "Captain's Hat", 'Wood']);

describe('suggest', () => {
  it('gives nothing for an empty query', () => {
    expect(suggest(idx, '')).toEqual([]);
    expect(suggest(idx, '   ')).toEqual([]);
  });

  it('ranks prefix, then word start, then substring', () => {
    expect(suggest(idx, 'app')).toEqual(['Apple', 'Apple Cider', 'Green Apple Pie', 'Pineapple']);
  });

  it('ignores case and curly apostrophes', () => {
    expect(suggest(idx, 'CAPTAIN’S')).toEqual(["Captain's Hat"]);
  });

  it('respects the limit', () => {
    expect(suggest(idx, 'p', 2)).toHaveLength(2);
  });

  it('hides the list once the name is complete and nothing longer matches', () => {
    expect(suggest(idx, 'wood')).toEqual([]);
    expect(suggest(idx, 'iron')).toEqual(['Iron', 'Iron Ring']);
  });

  it('dedupes and sorts names', () => {
    expect(index(['b', 'a', 'b']).names).toEqual(['a', 'b']);
  });

  it('is fast enough per keystroke on the real catalog', () => {
    const big = index(catalog.items as string[]);
    const t = performance.now();
    for (let i = 0; i < 200; i++) suggest(big, 'e');
    expect((performance.now() - t) / 200).toBeLessThan(2);
  });
});
