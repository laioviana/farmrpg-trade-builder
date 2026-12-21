import './style.css';
import catalog from './data/items.json';
import { build, emptyRow, KINDS, parse, UNITS, type Row } from './grammar';
import { addNames, cleanState, isPresetName, load, MAX_IMPORT_BYTES, save, type State } from './store';
import { index, norm, suggest, type Index } from './suggest';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const mailable = new Set((catalog.items as string[]).map(norm));
let state: State = load();

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, cls = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  Object.assign(e, props);
  if (cls) e.className = cls;
  return e;
}

// ------------------------------------------------------------ feedback

let toastTimer = 0;
function say(text: string) {
  const t = $('live');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.classList.remove('show'), 1800);
}

// ------------------------------------------------------------ output

let messages: string[] = [];

function copy(text: string, btn: HTMLButtonElement, label: string, after?: () => void) {
  const done = () => {
    btn.textContent = 'Copied';
    btn.classList.add('done');
    say(`${label} copied`);
    setTimeout(() => {
      btn.classList.remove('done');
      if (after) after();
      else btn.textContent = 'Copy';
    }, 1200);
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

/** Coalesce rebuilds to one per frame: typing fast on a phone otherwise relayouts on every key. */
let refreshFrame = 0;
function scheduleRefresh() {
  if (!refreshFrame) refreshFrame = requestAnimationFrame(refresh);
}

function refresh() {
  cancelAnimationFrame(refreshFrame);
  refreshFrame = 0;
  messages = build(state.rows, { sep: state.sep, repeatPrefix: state.repeatPrefix, maxChars: state.maxChars });
  const msgs = $('msgs');
  msgs.replaceChildren();
  if (!messages.length) msgs.appendChild(el('div', { textContent: 'Add an item to start.' }, 'count'));
  messages.forEach((text, n) => {
    const label = messages.length > 1 ? `Message ${n + 1} of ${messages.length}` : 'Message';
    const ta = el('textarea', { readOnly: true, value: text, rows: 2 }, 'chat');
    ta.setAttribute('aria-label', label);
    const btn = el('button', { type: 'button', textContent: 'Copy' }, 'btn primary');
    if (messages.length > 1) btn.setAttribute('aria-label', `Copy message ${n + 1} of ${messages.length}`);
    btn.addEventListener('click', () => copy(text, btn, label));
    const info = (messages.length > 1 ? `Message ${n + 1} of ${messages.length} · ` : '') + `${text.length} characters`;
    const over = state.maxChars > 0 && text.length > state.maxChars;
    const bar = el('div', {}, 'msg-bar');
    bar.append(el('span', { textContent: info }, over ? 'count over' : 'count'), btn);
    const box = el('div', {}, 'msg');
    box.append(ta, bar);
    msgs.appendChild(box);
    ta.style.height = 'auto';
    ta.style.height = `${ta.scrollHeight}px`;
  });
  persistSoon();
}

/** localStorage writes are synchronous; while typing, write once the user pauses. */
let saveTimer = 0;
function persistSoon() {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(persist, 400);
}
addEventListener('pagehide', () => saveTimer && persist());
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && saveTimer && persist());

function persist() {
  clearTimeout(saveTimer);
  saveTimer = 0;
  const ok = save(state);
  const s = $('status');
  s.textContent = ok ? '· Saved in this browser' : '· Not saved (storage blocked)';
  s.classList.toggle('bad', !ok);
}

// ------------------------------------------------------------ rows

function remember() {
  const typed = state.rows.flatMap((r) => [r.item.trim(), r.forItem.trim()]);
  const fresh = typed.filter((n) => n && !state.names.includes(n) && !mailable.has(norm(n)));
  if (fresh.length) state.names = addNames(state.names, fresh);
  drawNames();
}

let names: Index = index([]);
function drawNames() {
  names = index([...(catalog.items as string[]), ...state.names]);
  const forget = $<HTMLButtonElement>('forget');
  forget.disabled = !state.names.length;
  forget.textContent = state.names.length ? `Forget typed names (${state.names.length})` : 'Forget typed names';
}

// ------------------------------------------------------------ item suggestions

/** One shared listbox, moved under whichever item field is being typed in. */
const list = el('ul', { id: 'suggest', hidden: true }, 'suggest');
list.setAttribute('role', 'listbox');
list.setAttribute('aria-label', 'Item suggestions');
let owner: HTMLInputElement | null = null;
let pick: ((v: string) => void) | null = null;
let shown: string[] = [];
let active = -1;

function closeSuggest() {
  list.hidden = true;
  shown = [];
  active = -1;
  owner?.setAttribute('aria-expanded', 'false');
  owner?.removeAttribute('aria-activedescendant');
}

function openSuggest(input: HTMLInputElement, onPick: (v: string) => void) {
  owner = input;
  pick = onPick;
  const next = suggest(names, input.value);
  if (!next.length) return closeSuggest();
  if (list.parentElement !== input.parentElement) input.after(list);
  if (next.join('\n') !== shown.join('\n')) {
    shown = next;
    active = -1;
    list.replaceChildren(
      ...next.map((n, i) => {
        const li = el('li', { id: `suggest-${i}`, textContent: n });
        li.setAttribute('role', 'option');
        return li;
      }),
    );
  }
  list.hidden = false;
  input.setAttribute('aria-expanded', 'true');
  highlight(active);
}

function highlight(i: number) {
  active = i;
  [...list.children].forEach((li, n) => li.setAttribute('aria-selected', String(n === i)));
  if (i >= 0) {
    owner?.setAttribute('aria-activedescendant', `suggest-${i}`);
    list.children[i]?.scrollIntoView({ block: 'nearest' });
  } else owner?.removeAttribute('aria-activedescendant');
}

function choose(i: number) {
  const v = shown[i];
  if (v === undefined || !owner || !pick) return;
  owner.value = v;
  pick(v);
  closeSuggest();
}

// Keep focus (and the phone keyboard) in the field while a suggestion is tapped.
list.addEventListener('mousedown', (e) => e.preventDefault());
list.addEventListener('click', (e) => {
  const li = (e.target as HTMLElement).closest('li');
  if (li) choose([...list.children].indexOf(li));
});

function suggestKeys(e: KeyboardEvent) {
  if (list.hidden) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const n = shown.length;
    highlight(e.key === 'ArrowDown' ? (active + 1) % n : (active - 1 + n) % n);
  } else if (e.key === 'Enter' && active >= 0) {
    e.preventDefault();
    choose(active);
  } else if (e.key === 'Escape') {
    e.preventDefault();
    closeSuggest();
  }
}

function markUnknown(input: HTMLInputElement) {
  const v = input.value.trim();
  const unknown = mailable.size > 0 && v !== '' && !mailable.has(norm(v));
  input.classList.toggle('unknown', unknown);
  input.title = unknown ? 'Not in the mailable items list. Check the spelling.' : '';
}

/** A labelled field: a small visible caption over the control. */
function field(caption: string, control: HTMLElement, area: string) {
  const l = el('label', {}, `rf rf-${area}`);
  l.append(el('span', { textContent: caption }), control);
  return l;
}

function select<T extends string>(options: readonly T[], value: T, text = (v: T) => v as string) {
  const s = el('select');
  for (const v of options) s.appendChild(el('option', { value: v, textContent: text(v), selected: v === value }));
  return s;
}

function render() {
  closeSuggest();
  const rowsEl = $('rows');
  rowsEl.replaceChildren();
  state.rows.forEach((r, n) => {
    const d = el('div', {}, `row ${r.kind.toLowerCase()}`);
    d.setAttribute('role', 'group');
    d.setAttribute('aria-label', `Item ${n + 1}`);
    const input = (key: keyof Row, placeholder: string, isItem = false) => {
      const e = el('input', { value: r[key], placeholder, autocomplete: 'off' });
      const set = (v: string) => {
        (r[key] as string) = v;
        if (isItem) markUnknown(e);
        scheduleRefresh();
      };
      e.addEventListener('input', () => {
        set(e.value);
        if (isItem) openSuggest(e, set);
      });
      if (isItem) {
        e.className = 'item';
        Object.assign(e, { autocapitalize: 'words', spellcheck: false });
        e.setAttribute('autocorrect', 'off');
        e.setAttribute('role', 'combobox');
        e.setAttribute('aria-autocomplete', 'list');
        e.setAttribute('aria-controls', 'suggest');
        e.setAttribute('aria-expanded', 'false');
        e.addEventListener('keydown', suggestKeys);
        e.addEventListener('blur', () => owner === e && closeSuggest());
        e.addEventListener('change', remember);
        markUnknown(e);
      }
      return e;
    };

    const kind = select(KINDS, r.kind);
    kind.className = 'kind';
    kind.addEventListener('change', () => {
      r.kind = kind.value as Row['kind'];
      render();
      refresh();
      rowsEl.children[n]?.querySelector<HTMLSelectElement>('.kind')?.focus();
    });
    const del = el('button', { type: 'button', textContent: '×' }, 'btn quiet x');
    del.setAttribute('aria-label', `Remove item ${n + 1}`);
    del.addEventListener('click', () => {
      state.rows.splice(n, 1);
      if (!state.rows.length) state.rows.push(emptyRow());
      render();
      refresh();
      const rows = rowsEl.querySelectorAll<HTMLButtonElement>('.x');
      (rows[Math.min(n, rows.length - 1)] ?? $('add')).focus();
    });

    const parts = [field('Type', kind, 't'), field('Qty', input('qty', '5k'), 'q'), field('Item', input('item', 'Item name', true), 'i')];
    if (r.kind === 'WTT') {
      parts.push(field('For qty', input('forQty', '1'), 'fq'), field('For item', input('forItem', 'Item wanted', true), 'fi'));
    } else {
      const price = input('price', r.unit === 'nyp' ? '—' : '35');
      price.disabled = r.unit === 'nyp';
      price.inputMode = 'decimal';
      const unit = select(UNITS, r.unit, (v) => v || 'none');
      unit.addEventListener('change', () => {
        r.unit = unit.value as Row['unit'];
        price.disabled = r.unit === 'nyp';
        price.placeholder = r.unit === 'nyp' ? '—' : '35';
        refresh();
      });
      parts.push(field('Price', price, 'p'), field('Unit', unit, 'u'));
    }
    d.append(...parts, del);
    rowsEl.appendChild(d);
  });
}

// ------------------------------------------------------------ presets & files

function drawPresets(selected?: string) {
  const keys = Object.keys(state.presets).sort();
  const sel = $<HTMLSelectElement>('plist');
  sel.replaceChildren(...(keys.length ? keys.map((k) => el('option', { value: k, textContent: k })) : [el('option', { value: '', textContent: 'No presets yet' })]));
  sel.disabled = !keys.length;
  $<HTMLButtonElement>('pload').disabled = !keys.length;
  $<HTMLButtonElement>('pdel').disabled = !keys.length;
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
  $('rows').lastElementChild?.querySelector<HTMLInputElement>('.item')?.focus();
});
$('clear').addEventListener('click', () => {
  state.rows = [emptyRow()];
  render();
  refresh();
  say('List cleared');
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
  const loaded = `Loaded ${rows.length} item${rows.length > 1 ? 's' : ''}.`;
  $('pasteWarn').textContent = [loaded, ...warnings].join(' ');
  say(loaded);
}
$('pasteReplace').addEventListener('click', () => importPaste('replace'));
$('pasteAppend').addEventListener('click', () => importPaste('append'));

$('psave').addEventListener('click', () => {
  const nameEl = $<HTMLInputElement>('pname');
  const name = nameEl.value.trim();
  if (!name) return nameEl.focus();
  if (!isPresetName(name)) {
    say('Pick a different preset name');
    return nameEl.focus();
  }
  remember();
  state.presets[name] = clone(state.rows);
  nameEl.value = '';
  drawPresets(name);
  persist();
  say(`Preset "${name}" saved`);
});
$('pload').addEventListener('click', () => {
  const k = $<HTMLSelectElement>('plist').value;
  if (!k || !state.presets[k]) return;
  state.rows = clone(state.presets[k]);
  render();
  refresh();
  say(`Preset "${k}" loaded`);
});
$('pdel').addEventListener('click', () => {
  const k = $<HTMLSelectElement>('plist').value;
  if (!k || !confirm(`Delete preset "${k}"?`)) return;
  delete state.presets[k];
  drawPresets();
  persist();
  say(`Preset "${k}" deleted`);
});

$('forget').addEventListener('click', () => {
  if (!confirm('Forget the item names you typed? They will no longer be suggested.')) return;
  state.names = [];
  drawNames();
  persist();
  say('Typed names forgotten');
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
  if (file.size > MAX_IMPORT_BYTES) {
    alert('That file is too large to be an export from this tool.');
    return;
  }
  try {
    const incoming = cleanState(JSON.parse(await file.text()));
    if (!confirm('Replace your list and settings with this file? Presets are merged.')) return;
    state = { ...incoming, presets: { ...state.presets, ...incoming.presets }, names: addNames(state.names, incoming.names) };
    redrawAll();
    say('File imported');
  } catch {
    alert('That file is not a valid export.');
  }
});

$('catalog').textContent = catalog.lastUpdated
  ? `Mailable items list: ${catalog.items.length} items, updated ${catalog.lastUpdated}.`
  : 'Mailable items list not loaded yet: any item name is accepted.';

remember();
redrawAll();
