import { emptyRow, KINDS, UNITS, type Row } from './grammar';

export interface State {
  version: 1;
  rows: Row[];
  sep: string;
  repeatPrefix: boolean;
  maxChars: number;
  presets: Record<string, Row[]>;
  /** Item names the user typed, remembered as extra suggestions. */
  names: string[];
}

const KEY = 'farmrpg-trade-builder:v1';

export function defaultState(): State {
  return {
    version: 1,
    rows: [
      { ...emptyRow('WTS', 'g'), qty: '5k', item: 'Orange Juice', price: '35' },
      { ...emptyRow('WTB', 'g/k'), qty: '10k', item: 'Green Dye', price: '25' },
    ],
    sep: ' | ',
    repeatPrefix: false,
    maxChars: 0,
    presets: {},
    names: [],
  };
}

const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** "__proto__" can't be a preset key: assigning it would change the object's prototype instead of adding a preset. */
export const isPresetName = (name: string) => name.trim() !== '' && name !== '__proto__';

/** Coerce anything (old saves, imported files) into valid rows. */
export function cleanRows(input: unknown): Row[] {
  if (!Array.isArray(input)) return [];
  return input.map((r) => {
    const o = (r ?? {}) as Record<string, unknown>;
    const kind = KINDS.includes(o.kind as never) ? (o.kind as Row['kind']) : 'WTS';
    const unit = UNITS.includes(o.unit as never) ? (o.unit as Row['unit']) : 'g';
    return { kind, unit, qty: str(o.qty), item: str(o.item), price: str(o.price), forQty: str(o.forQty), forItem: str(o.forItem) };
  });
}

export function cleanState(input: unknown): State {
  const d = defaultState();
  if (!input || typeof input !== 'object') return d;
  const o = input as Record<string, unknown>;
  const rows = cleanRows(o.rows);
  const presets: Record<string, Row[]> = {};
  if (o.presets && typeof o.presets === 'object') {
    for (const [k, v] of Object.entries(o.presets)) if (isPresetName(k)) presets[k] = cleanRows(v);
  }
  return {
    version: 1,
    rows: rows.length ? rows : d.rows,
    sep: typeof o.sep === 'string' ? o.sep : d.sep,
    repeatPrefix: o.repeatPrefix === true,
    maxChars: typeof o.maxChars === 'number' && o.maxChars > 0 ? o.maxChars : 0,
    presets,
    names: Array.isArray(o.names) ? o.names.filter((n): n is string => typeof n === 'string') : [],
  };
}

export function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? cleanState(JSON.parse(raw)) : defaultState();
  } catch {
    return defaultState();
  }
}

export function save(state: State): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
