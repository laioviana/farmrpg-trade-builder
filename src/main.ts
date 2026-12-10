import './style.css';
import catalog from './data/items.json';
import { build, emptyRow, KINDS, parse, UNITS, type Row } from './grammar';
import { cleanState, load, save, type State } from './store';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const norm = (n: string) => n.trim().toLowerCase().replace(/[\u2018\u2019]/g, "'");
const mailable = new Set((catalog.items as string[]).map(norm));
let state: State = load();

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, cls = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  Object.assign(e, props);
  if (cls) e.className = cls;
  return e;
}

// ------------------------------------------------------------ output

function copy(text: string, btn: HTMLButtonElement) {
  const done = () => {
    const old = btn.textContent;
    btn.textContent = 'Copied';
    setTimeout(() => (btn.textContent = old), 1400);
  };
  const fallback = () => {
    const ta = el('textarea', { value: text });
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      done();
    } finally {
      ta.remove();
    }
  };
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, fallback);
  else fallback();
}

function refresh() {
  const list = build(state.rows, { sep: state.sep, repeatPrefix: state.repeatPrefix, maxChars: state.maxChars });
  const msgs = $('msgs');
  msgs.replaceChildren();
  if (!list.length) msgs.appendChild(el('div', { textContent: 'Add an item to start.' }, 'count'));
  list.forEach((text, n) => {
    const ta = el('textarea', { readOnly: true, value: text, rows: 2 });
    ta.setAttribute('aria-label', `Message ${n + 1}`);
    const btn = el('button', { textContent: 'Copy' }, 'primary');
    btn.addEventListener('click', () => copy(text, btn));
    const info = (list.length > 1 ? `Message ${n + 1} of ${list.length} · ` : '') + `${text.length} characters`;
    const bar = el('div', {}, 'bar');
    bar.append(el('span', { textContent: info }, 'count'), btn);
    const box = el('div', {}, 'msg');
    box.append(ta, bar);
    msgs.appendChild(box);
    ta.style.height = 'auto';
    ta.style.height = `${ta.scrollHeight}px`;
  });
  persist();
}

function persist() {
  $('status').textContent = save(state) ? '· Saved in this browser' : '· Not saved (storage blocked)';
}

// ------------------------------------------------------------ rows

function remember() {
  for (const r of state.rows) {
    for (const n of [r.item.trim(), r.forItem.trim()]) {
      if (n && !state.names.includes(n) && !mailable.has(norm(n))) state.names.push(n);
    }
  }
  state.names.sort();
  drawNames();
}

function drawNames() {
  const all = [...new Set([...(catalog.items as string[]), ...state.names])].sort();
  $('names').replaceChildren(...all.map((n) => el('option', { value: n })));
}

function markUnknown(input: HTMLInputElement) {
  const v = input.value.trim();
  const unknown = mailable.size > 0 && v !== '' && !mailable.has(norm(v));
  input.classList.toggle('unknown', unknown);
  input.title = unknown ? 'Not in the mailable items list. Check the spelling.' : '';
}

function select<T extends string>(options: readonly T[], value: T, label: string, cls: string, text = (v: T) => v as string) {
  const s = el('select', {}, cls);
  s.setAttribute('aria-label', label);
  for (const v of options) s.appendChild(el('option', { value: v, textContent: text(v), selected: v === value }));
  return s;
}

function render() {
  const rowsEl = $('rows');
  rowsEl.replaceChildren();
  state.rows.forEach((r, n) => {
    const d = el('div', {}, r.kind === 'WTT' ? 'row wtt' : 'row');
    const input = (key: keyof Row, placeholder: string, label: string, cls: string, isItem = false) => {
      const e = el('input', { value: r[key], placeholder }, cls);
      e.setAttribute('aria-label', label);
      e.addEventListener('input', () => {
        (r[key] as string) = e.value;
        if (isItem) markUnknown(e);
        refresh();
      });
      if (isItem) {
        e.setAttribute('list', 'names');
        e.autocomplete = 'off';
        e.addEventListener('change', remember);
        markUnknown(e);
      }
      return e;
    };

    const kind = select(KINDS, r.kind, 'Type', 'a-t');
    kind.addEventListener('change', () => {
      r.kind = kind.value as Row['kind'];
      render();
      refresh();
    });
    const del = el('button', { textContent: '×' }, 'x');
    del.setAttribute('aria-label', 'Remove item');
    del.addEventListener('click', () => {
      state.rows.splice(n, 1);
      if (!state.rows.length) state.rows.push(emptyRow());
      render();
      refresh();
    });

    const qty = input('qty', '5k', 'Quantity', 'a-q');
    const item = input('item', 'Item name', 'Item', 'a-i', true);
    if (r.kind === 'WTT') {
      d.append(kind, qty, item, input('forQty', 'for qty', 'Quantity wanted', 'a-fq'), input('forItem', 'For item', 'Item wanted', 'a-fi', true), del);
    } else {
      const price = input('price', r.unit === 'nyp' ? '—' : '35', 'Price', 'a-p');
      price.disabled = r.unit === 'nyp';
      const unit = select(UNITS, r.unit, 'Unit', 'a-u', (v) => v || 'none');
      unit.addEventListener('change', () => {
        r.unit = unit.value as Row['unit'];
        price.disabled = r.unit === 'nyp';
        price.placeholder = r.unit === 'nyp' ? '—' : '35';
        refresh();
      });
      d.append(kind, qty, item, price, unit, del);
    }
    rowsEl.appendChild(d);
  });
}

// ------------------------------------------------------------ presets & files

function drawPresets(selected?: string) {
  const keys = Object.keys(state.presets).sort();
  const sel = $<HTMLSelectElement>('plist');
  sel.replaceChildren(...(keys.length ? keys.map((k) => el('option', { value: k, textContent: k })) : [el('option', { value: '', textContent: 'No presets yet' })]));
  if (selected) sel.value = selected;
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

function applyOptionsUI() {
  $<HTMLSelectElement>('sep').value = state.sep;
  $<HTMLInputElement>('rep').checked = state.repeatPrefix;
  $<HTMLInputElement>('max').value = state.maxChars ? String(state.maxChars) : '';
}

function redrawAll() {
  applyOptionsUI();
  drawPresets();
  drawNames();
  render();
  refresh();
}

// ------------------------------------------------------------ wiring

$<HTMLSelectElement>('sep').addEventListener('change', (e) => {
  state.sep = (e.target as HTMLSelectElement).value;
  refresh();
});
$<HTMLInputElement>('rep').addEventListener('change', (e) => {
  state.repeatPrefix = (e.target as HTMLInputElement).checked;
  refresh();
});
$<HTMLInputElement>('max').addEventListener('input', (e) => {
  state.maxChars = Math.max(0, Number((e.target as HTMLInputElement).value) || 0);
  refresh();
});

$('add').addEventListener('click', () => {
  remember();
  const last = state.rows[state.rows.length - 1];
  state.rows.push(emptyRow(last?.kind ?? 'WTS', last && last.unit !== 'nyp' ? last.unit : 'g'));
  render();
  refresh();
  $('rows').lastElementChild?.querySelector<HTMLInputElement>('.a-i')?.focus();
});
$('clear').addEventListener('click', () => {
  state.rows = [emptyRow()];
  render();
  refresh();
});

function importPaste(mode: 'replace' | 'append') {
  const { rows, warnings } = parse($<HTMLTextAreaElement>('paste').value);
  $('pasteWarn').textContent = warnings.join(' ');
  if (!rows.length) return;
  const filled = rows.map((r) => ({ ...r, unit: r.kind !== 'WTT' && !r.unit && r.price ? ('g' as const) : r.unit }));
  const keep = state.rows.filter((r) => r.item.trim());
  state.rows = mode === 'replace' ? filled : [...keep, ...filled];
  remember();
  render();
  refresh();
  $('pasteWarn').textContent = [`Loaded ${rows.length} item${rows.length > 1 ? 's' : ''}.`, ...warnings].join(' ');
}
$('pasteReplace').addEventListener('click', () => importPaste('replace'));
$('pasteAppend').addEventListener('click', () => importPaste('append'));

$('psave').addEventListener('click', () => {
  const nameEl = $<HTMLInputElement>('pname');
  const name = nameEl.value.trim();
  if (!name) return nameEl.focus();
  remember();
  state.presets[name] = clone(state.rows);
  nameEl.value = '';
  drawPresets(name);
  persist();
});
$('pload').addEventListener('click', () => {
  const k = $<HTMLSelectElement>('plist').value;
  if (!k || !state.presets[k]) return;
  state.rows = clone(state.presets[k]);
  render();
  refresh();
});
$('pdel').addEventListener('click', () => {
  const k = $<HTMLSelectElement>('plist').value;
  if (!k || !confirm(`Delete preset "${k}"?`)) return;
  delete state.presets[k];
  drawPresets();
  persist();
});

$('export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = el('a', { href: URL.createObjectURL(blob), download: `farmrpg-trades-${new Date().toISOString().slice(0, 10)}.json` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
$<HTMLInputElement>('import').addEventListener('change', async (e) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    const incoming = cleanState(JSON.parse(await file.text()));
    if (!confirm('Replace your list and settings with this file? Presets are merged.')) return;
    state = { ...incoming, presets: { ...state.presets, ...incoming.presets }, names: [...new Set([...state.names, ...incoming.names])] };
    redrawAll();
  } catch {
    alert('That file is not a valid export.');
  }
});

$('catalog').textContent = catalog.lastUpdated
  ? `Mailable items list: ${catalog.items.length} items, updated ${catalog.lastUpdated}.`
  : 'Mailable items list not loaded yet: any item name is accepted.';

remember();
redrawAll();
