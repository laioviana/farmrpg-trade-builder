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

/** Separators offered in the UI; anything else (an edited export) falls back to the default. */
export const SEPS = [' | ', ', ', ' - ', ' '] as const;

/** Typed item names kept as suggestions; the oldest are dropped past this. */
export const MAX_NAMES = 200;

/** Largest export file accepted on import. A real export is a few kB. */
export const MAX_IMPORT_BYTES = 1_000_000;

/** Add names to the remembered list: no duplicates, oldest first, at most MAX_NAMES. */
export function addNames(names: readonly string[], more: Iterable<string>): string[] {
  const out = [...names];
  for (const n of more) {
    const i = out.indexOf(n);
    if (i >= 0) out.splice(i, 1);
    out.push(n);
  }
  return out.slice(-MAX_NAMES);
}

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
    sep: SEPS.includes(o.sep as never) ? (o.sep as string) : d.sep,
    repeatPrefix: o.repeatPrefix === true,
    maxChars: typeof o.maxChars === 'number' && o.maxChars > 0 ? o.maxChars : 0,
    presets,
    names: Array.isArray(o.names) ? addNames([], o.names.filter((n): n is string => typeof n === 'string' && n.trim() !== '')) : [],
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
