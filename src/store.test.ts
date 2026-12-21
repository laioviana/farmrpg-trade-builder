import { describe, expect, it } from 'vitest';
import { addNames, cleanState, isPresetName, MAX_NAMES, SEPS } from './store';

describe('cleanState', () => {
  it('drops a "__proto__" preset from an imported file and keeps the others', () => {
    const file = JSON.parse('{"presets":{"__proto__":[{"item":"Iron"}],"Daily":[{"item":"Wood","kind":"WTB"}]}}');
    const { presets } = cleanState(file);
    expect(Object.keys(presets)).toEqual(['Daily']);
    expect(Object.getPrototypeOf(presets)).toBe(Object.prototype);
    expect(presets.Daily[0]).toMatchObject({ kind: 'WTB', item: 'Wood' });
  });

  it('keeps a known separator and replaces any other with the default', () => {
    for (const sep of SEPS) expect(cleanState({ sep }).sep).toBe(sep);
    expect(cleanState({ sep: 'x'.repeat(5000) }).sep).toBe(' | ');
    expect(cleanState({ sep: 7 }).sep).toBe(' | ');
  });

  it('caps imported names, drops blanks and duplicates', () => {
    const many = Array.from({ length: MAX_NAMES + 50 }, (_, i) => `Name ${i}`);
    const { names } = cleanState({ names: ['', '  ', 3, ...many, 'Name 0'] });
    expect(names).toHaveLength(MAX_NAMES);
    expect(names.at(-1)).toBe('Name 0');
    expect(new Set(names).size).toBe(names.length);
  });
});

describe('addNames', () => {
  it('appends new names, moves repeats to the end and drops the oldest past the cap', () => {
    expect(addNames(['A', 'B'], ['C', 'A'])).toEqual(['B', 'C', 'A']);
    const full = Array.from({ length: MAX_NAMES }, (_, i) => `N${i}`);
    const next = addNames(full, ['New']);
    expect(next).toHaveLength(MAX_NAMES);
    expect(next[0]).toBe('N1');
    expect(next.at(-1)).toBe('New');
  });
});

describe('isPresetName', () => {
  it('accepts normal names and rejects empty or "__proto__"', () => {
    expect(isPresetName('Daily sells')).toBe(true);
    expect(isPresetName('constructor')).toBe(true);
    expect(isPresetName('  ')).toBe(false);
    expect(isPresetName('__proto__')).toBe(false);
  });
});
