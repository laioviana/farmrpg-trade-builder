/**
 * FarmRPG trade message grammar, shared by the builder (rows -> text)
 * and the parser (text -> rows).
 *
 *   message  := section ( sep section )*
 *   section  := [KIND] entry ( sep entry )*        KIND = WTB | WTS | WTT (brackets optional when parsing)
 *   entry    := [qty] ((Item)) [price]             (WTB / WTS)
 *             | [qty] ((Item)) [for [qty] ((Item))] (WTT)
 *   price    := number unit | "nyp"                unit = g | g/k | ap | ap/k
 *
 * Item names are always wrapped in (( )); that is what makes the in-game icon show.
 */

export const KINDS = ['WTB', 'WTS', 'WTT'] as const;
export type Kind = (typeof KINDS)[number];

export const UNITS = ['g', 'g/k', 'ap', 'ap/k', 'nyp', ''] as const;
export type Unit = (typeof UNITS)[number];

export interface Row {
  kind: Kind;
  qty: string;
  item: string;
  /** WTB/WTS only. Ignored when unit is "nyp". */
  price: string;
  unit: Unit;
  /** WTT only: what you want in return. */
  forQty: string;
  forItem: string;
}

export interface BuildOptions {
  sep: string;
  repeatPrefix: boolean;
  /** 0 = no limit. Otherwise split into several messages of at most this many characters. */
  maxChars: number;
}

export const DEFAULT_OPTIONS: BuildOptions = { sep: ' | ', repeatPrefix: false, maxChars: 0 };

export function emptyRow(kind: Kind = 'WTS', unit: Unit = 'g'): Row {
  return { kind, qty: '', item: '', price: '', unit, forQty: '', forItem: '' };
}

const wrap = (name: string) => `((${name.trim()}))`;
/** The kind is written in brackets, e.g. "[WTS]", so it stands out in chat. */
export const tag = (kind: Kind) => `[${kind}]`;
const withQty = (qty: string, name: string) => (qty.trim() ? `${qty.trim()} ` : '') + wrap(name);

export function formatEntry(r: Row): string {
  let s = withQty(r.qty, r.item);
  if (r.kind === 'WTT') {
    if (r.forItem.trim()) s += ` for ${withQty(r.forQty, r.forItem)}`;
    return s;
  }
  if (r.unit === 'nyp') return `${s} nyp`;
  if (r.price.trim()) s += ` ${r.price.trim()}${r.unit}`;
  return s;
}

/** Build one or more chat messages from rows. Rows are grouped by kind, in order of first appearance. */
export function build(rows: Row[], opts: BuildOptions = DEFAULT_OPTIONS): string[] {
  const valid = rows.filter((r) => r.item.trim());
  if (!valid.length) return [];
  const order: Kind[] = [];
  for (const r of valid) if (!order.includes(r.kind)) order.push(r.kind);
  const entries = order.flatMap((k) => valid.filter((r) => r.kind === k).map((r) => ({ kind: k, text: formatEntry(r) })));

  const join = (list: typeof entries) => {
    const groups: { kind: Kind; items: string[] }[] = [];
    for (const e of list) {
      const g = groups[groups.length - 1];
      if (g && g.kind === e.kind) g.items.push(e.text);
      else groups.push({ kind: e.kind, items: [e.text] });
    }
    return groups
      .map((g) => (opts.repeatPrefix ? g.items.map((t) => `${tag(g.kind)} ${t}`).join(opts.sep) : `${tag(g.kind)} ${g.items.join(opts.sep)}`))
      .join(opts.sep);
  };

  const out: string[] = [];
  let cur: typeof entries = [];
  for (const e of entries) {
    if (opts.maxChars > 0 && cur.length && join([...cur, e]).length > opts.maxChars) {
      out.push(join(cur));
      cur = [];
    }
    cur.push(e);
  }
  out.push(join(cur));
  return out;
}

// ---------------------------------------------------------------- parser

export interface ParseResult {
  rows: Row[];
  warnings: string[];
}

// A name may hold one level of brackets, e.g. "((Pot of Gold (Large)))".
const ITEM_RE = /\(\(\s*((?:[^()]|\([^()]*\))+?)\s*\)\)/g;
const KIND_RE = /\[?\b(WT[BST])\b\]?/gi;
const TOKEN_RE = /\b(nyp|for)\b|(\d[\d.,]*\s*[kKmM]?)(?:\s*(g\/k|gk|g|ap\/k|apk|ap)\b)?(x\b)?/gi;
const SEP_RE = /[|,;]|\s-\s/;

interface Token {
  start: number;
  end: number;
  word?: 'nyp' | 'for';
  num?: string;
  unit?: Unit;
}

function tokenize(text: string, offset: number): Token[] {
  const out: Token[] = [];
  for (const m of text.matchAll(TOKEN_RE)) {
    const start = offset + m.index!;
    const end = start + m[0].length;
    if (m[1]) out.push({ start, end, word: m[1].toLowerCase() as 'nyp' | 'for' });
    else {
      const u = m[3]?.toLowerCase().replace('gk', 'g/k').replace('apk', 'ap/k') as Unit | undefined;
      out.push({ start, end, num: m[2].replace(/\s+/g, ''), unit: u });
    }
  }
  return out;
}

const isQty = (t: Token) => !!t.num && !t.unit;

/** Parse a chat message (possibly several, one per line) into rows. */
export function parse(text: string): ParseResult {
  const warnings: string[] = [];
  const items = [...text.matchAll(ITEM_RE)].map((m) => ({ name: m[1], start: m.index!, end: m.index! + m[0].length }));
  // Mask item names so words inside them (e.g. "((Wt Bait))") are never read as prefixes or numbers.
  let masked = text;
  for (const it of items) masked = masked.slice(0, it.start) + ' '.repeat(it.end - it.start) + masked.slice(it.end);
  const kinds = [...masked.matchAll(KIND_RE)].map((m) => ({ kind: m[1].toUpperCase() as Kind, start: m.index!, end: m.index! + m[0].length }));

  if (!items.length) {
    if (text.trim()) warnings.push('No ((Item)) found. Item names must be wrapped in (( )).');
    return { rows: [], warnings };
  }

  const kindAt = (pos: number): Kind | null => {
    let k: Kind | null = null;
    for (const x of kinds) if (x.start < pos) k = x.kind;
    return k;
  };

  const rows: Row[] = [];
  let prev: Row | null = null; // row the previous item belongs to
  let prevEnd = 0;

  for (let i = 0; i <= items.length; i++) {
    const next = items[i];
    const gapStart = prevEnd;
    const gapEnd = next ? next.start : masked.length;
    const gapText = masked.slice(gapStart, gapEnd);
    const kindsInGap = kinds.filter((k) => k.start >= gapStart && k.end <= gapEnd);
    // A prefix or newline inside the gap is a hard boundary: left side belongs to prev, right side to next.
    const nl = gapText.indexOf('\n');
    const splitAt = kindsInGap.length ? kindsInGap[0].start : nl >= 0 ? gapStart + nl : -1;
    const leftEnd = splitAt >= 0 ? splitAt : gapEnd;
    const rightStart = kindsInGap.length ? kindsInGap[kindsInGap.length - 1].end : splitAt >= 0 ? splitAt : gapStart;

    const all = tokenize(gapText, gapStart);
    let left = all.filter((t) => t.end <= leftEnd);
    let right = splitAt >= 0 ? all.filter((t) => t.start >= rightStart) : [];
    if (splitAt < 0) {
      // Shared gap: the last quantity-looking token right before the next item is that item's qty,
      // unless a separator sits between them (then it was the previous item's price).
      const last = all[all.length - 1];
      if (next && last && isQty(last) && !(prev && SEP_RE.test(masked.slice(last.end, gapEnd)))) {
        right = [last];
        left = all.slice(0, -1);
      }
    }

    // Close out the previous row with whatever is on its side of the gap.
    let forNext = false;
    if (prev) {
      const forIdx = left.findIndex((t) => t.word === 'for');
      if (prev.kind === 'WTT' && forIdx >= 0 && splitAt < 0 && next) {
        forNext = true;
        const q = [...left.slice(forIdx + 1), ...right].find(isQty);
        prev.forQty = q?.num ?? '';
        right = [];
      } else if (prev.kind !== 'WTT') {
        const t = left.find((x) => x.word === 'nyp' || x.num);
        if (t?.word === 'nyp') prev.unit = 'nyp';
        else if (t?.num) {
          prev.price = t.num;
          prev.unit = t.unit ?? '';
        }
      }
    }
    if (!next) break;
    prevEnd = next.end;

    if (forNext && prev) {
      // "A for B": B is the counterpart of the WTT row, not a new row.
      prev.forItem = next.name;
      continue;
    }

    let kind = kindAt(next.start);
    if (!kind) {
      kind = 'WTS';
      if (!warnings.length) warnings.push('Items before any WTB/WTS/WTT were treated as WTS.');
    }
    const row = emptyRow(kind, '');
    row.item = next.name;
    row.qty = right.find(isQty)?.num ?? '';
    rows.push(row);
    prev = row;
  }
  return { rows, warnings };
}
