import { describe, expect, it } from 'vitest';
import { cleanState, isPresetName } from './store';

describe('cleanState', () => {
  it('drops a "__proto__" preset from an imported file and keeps the others', () => {
    const file = JSON.parse('{"presets":{"__proto__":[{"item":"Iron"}],"Daily":[{"item":"Wood","kind":"WTB"}]}}');
    const { presets } = cleanState(file);
    expect(Object.keys(presets)).toEqual(['Daily']);
    expect(Object.getPrototypeOf(presets)).toBe(Object.prototype);
    expect(presets.Daily[0]).toMatchObject({ kind: 'WTB', item: 'Wood' });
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
