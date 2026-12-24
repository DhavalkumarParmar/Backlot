// Small building blocks: DOM, icons, formatting, dialogs, toasts, exports.
const SVG = new Set(['svg', 'path', 'g', 'circle', 'rect', 'line', 'text', 'polyline', 'polygon', 'title']);

/** h('div.a.b#id', {onclick, value}, ...children). Strings are always text, never markup. */
export function h(spec, props, ...kids) {
  if (props != null && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) { kids.unshift(props); props = null; }
  const [, tag = 'div', rest] = spec.match(/^([\w-]*)(.*)$/);
  const name = tag || 'div', svg = SVG.has(name);
  const el = svg ? document.createElementNS('http://www.w3.org/2000/svg', name) : document.createElement(name);
  for (const m of rest.matchAll(/([.#])([\w-]+)/g)) m[1] === '.' ? el.classList.add(m[2]) : (el.id = m[2]);
  add(el, kids);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') v.split(' ').filter(Boolean).forEach(c => el.classList.add(c));
    else if (k === 'style' && typeof v === 'object') for (const [p, x] of Object.entries(v)) p.startsWith('--') ? el.style.setProperty(p, x) : (el.style[p] = x);
    else if (k === 'data') Object.assign(el.dataset, v);
    else if ((k === 'href' || k === 'src') && /^\s*(javascript|vbscript):/i.test(v)) continue;
    else if (!svg && k in el && !['list', 'form', 'href', 'role', 'width', 'height', 'type'].includes(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  return el;
}
export function add(el, kids) {
  for (const k of kids.flat(Infinity)) if (k != null && k !== false && k !== true) el.append(k instanceof Node ? k : String(k));
  return el;
}
export const put = (el, ...kids) => { el.replaceChildren(); return add(el, kids); };
export const $ = (s, r = document) => r.querySelector(s);

const I = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', rocket: 'M4 18l5-6 4 4 7-10M20 6h-5M20 6v5', key: 'M10.5 17a6.5 6.5 0 100-13 6.5 6.5 0 000 13zM20 20l-4.8-4.8', pulse: 'M3 12h4l3-8 4 16 3-8h4', columns: 'M5 20V10M12 20V4M19 20v-7',
  play: 'M8 5v14l11-7z', chat: 'M4 5h16v11H9l-5 4z', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z', list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  type: 'M5 7V5h14v2M12 5v14M9 19h6', image: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.5 9.5h.01', pen: 'M4 20l1-5L16 4l4 4L9 19z', bolt: 'M13 3L5 14h6l-1 7 8-11h-6z', text: 'M5 6h14M5 10h14M5 14h9M5 18h6', cc: 'M3 6h18v12H3zM10 10.5a2 2 0 100 3M17 10.5a2 2 0 100 3',
  board: 'M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v12h-4z', cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', chart: 'M4 4v16h16M8 15l4-4 3 2 5-6', ab: 'M12 3v18M4 7h4v10H4zM16 7h4v10h-4z', money: 'M3 7h18v10H3zM12 14.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z', flag: 'M5 21V4M5 4h13l-3 4 3 4H5',
  gear: 'M12 15a3 3 0 100-6 3 3 0 000 6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1', search: 'M10.5 17a6.5 6.5 0 100-13 6.5 6.5 0 000 13zM20 20l-4.8-4.8', plus: 'M12 5v14M5 12h14', check: 'M5 13l4 4L19 7', warn: 'M12 4l9 16H3zM12 10v4M12 17h.01', no: 'M6 6l12 12M18 6L6 18',
  menu: 'M4 7h16M4 12h16M4 17h16', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', down: 'M12 4v11M7 11l5 5 5-5M5 20h14', bin: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', sun: 'M12 16a4 4 0 100-8 4 4 0 000 8zM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4', out: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6', spark: 'M12 4l1.8 6.2L20 12l-6.2 1.8L12 20l-1.8-6.2L4 12l6.2-1.8z', info: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v5M12 8h.01', up: 'M6 14l6-6 6 6', dn: 'M6 10l6 6 6-6', save: 'M6 4h12v16l-6-4-6 4z',
};
export const icon = n => h('svg.i', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('path', { d: I[n] || I.info }));

// ---------- formatting ----------
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
export const num = n => n == null || Number.isNaN(n) ? '–' : Math.abs(n) >= 10000 ? compact.format(n) : Math.round(n).toLocaleString('en');
export const full = n => n == null ? '–' : Math.round(n).toLocaleString('en');
export const mult = x => x == null ? '–' : (x >= 100 ? Math.round(x) : x >= 10 ? x.toFixed(0) : x.toFixed(1)) + '×';
export const pc = (n, d = 0) => n == null ? '–' : `${n.toFixed(d)}%`;
export const dur = s => { if (s == null) return ''; s = Math.round(s); const H = Math.floor(s / 3600), M = Math.floor(s / 60) % 60, S = String(s % 60).padStart(2, '0'); return H ? `${H}:${String(M).padStart(2, '0')}:${S}` : `${M}:${S}`; };
export const say = s => s < 60 ? `${Math.round(s)} sec` : `${Math.floor(s / 60)} min ${Math.round(s % 60) ? Math.round(s % 60) + ' sec' : ''}`.trim();
export const date = iso => iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const fromKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const ago = iso => { if (!iso) return ''; const d = (Date.now() - Date.parse(iso)) / 86400000; if (d < 1) return d < 1 / 12 ? 'just now' : `${Math.round(d * 24)} h ago`; if (d < 14) return plural(Math.round(d), 'day') + ' ago'; if (d < 60) return `${Math.round(d / 7)} weeks ago`; if (d < 700) return `${Math.round(d / 30.4)} months ago`; return `${(d / 365).toFixed(1).replace('.0', '')} years ago`; };
export const plural = (n, w, many = w + 's') => `${full(n)} ${n === 1 ? w : many}`;
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const url = v => v.format === 'short' ? `https://www.youtube.com/shorts/${v.id}` : `https://www.youtube.com/watch?v=${v.id}`;
export const debounce = (f, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };

// ---------- controls ----------
export const btn = (label, onclick, { icon: ic, ...o } = {}) => h('button', { type: 'button', ...o, onclick }, ic && icon(ic), label);
export const field = (label, input, hint) => h('label.f', label, input, hint && h('span.hint', hint));
export const select = (options, value, onchange, props = {}) => h('select', { ...props, onchange: e => onchange?.(e.target.value) },
  options.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return h('option', { value: String(v), selected: String(v) === String(value) }, l); }));
export function seg(options, value, onpick, label = 'View') {
  const el = h('div.seg', { role: 'group', 'aria-label': label }, options.map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(v === value), onclick: e => { for (const b of el.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); onpick(v); } }, l)));
  return el;
}
export const note = (kind, ...kids) => h('div.note', { class: kind, role: kind === 'bad' ? 'alert' : null }, icon({ warn: 'warn', bad: 'warn', good: 'check' }[kind] || 'info'), h('div', kids));
export const stat = (k, v, d) => h('div.stat', h('div.k', k), h('div.v.tnum', v), d && h('div.d', d));
export const empty = (title, text, ...acts) => h('div.empty', h('h3', title), text && h('p', text), acts.length && h('div.row', acts));
export const head = (title, text, ...acts) => h('div.head', h('div', h('h1', title), text && h('p', text)), acts.length > 0 && h('div.row', acts));
export const checks = list => h('ul.checks', list.map(c => { const k = c.ok ? 'good' : c.warn ? 'warn' : 'bad'; const i = icon(c.ok ? 'check' : c.warn ? 'warn' : 'no'); i.classList.add(k); return h('li', i, h('div', h('b', c.label), h('p', c.why))); }));
export const ext = (href, ...kids) => h('a', { href, target: '_blank', rel: 'noopener' }, kids);

// ---------- feedback ----------
export function toast(msg, action, fn) {
  let box = $('.toasts'); if (!box) document.body.append(box = h('div.toasts', { role: 'status', 'aria-live': 'polite' }));
  const t = h('div', msg, action && btn(action, () => { t.remove(); fn(); }, { class: 'link' }));
  box.append(t); setTimeout(() => t.remove(), action ? 6000 : 2600);
}
export async function copy(text, msg = 'Copied') {
  try { await navigator.clipboard.writeText(text); } catch {
    const t = h('textarea', { value: text, style: { position: 'fixed', opacity: 0 } }); (document.querySelector('dialog[open]') || document.body).append(t); t.select(); document.execCommand('copy'); t.remove();
  }
  toast(msg);
}
export function modal(title, body, foot, o = {}) {
  const d = h('dialog', { 'aria-label': title, class: o.class || '' }, h('div.in', h('h2', { style: { paddingRight: '40px' } }, title), body, foot && h('div.row.end', foot)), btn('', () => d.close(), { icon: 'no', class: 'ghost icon x-close', 'aria-label': 'Close' }));
  d.addEventListener('close', () => { d.remove(); o.onclose?.(); });
  d.addEventListener('mousedown', e => { if (e.target === d) d.close(); });
  document.body.append(d); d.showModal(); return d;
}
export const confirmBox = (title, text, yes = 'Delete') => new Promise(res => {
  let ok = false; const d = modal(title, h('p', text), [btn('Cancel', () => d.close()), btn(yes, () => { ok = true; d.close(); }, { class: 'primary' })], { onclose: () => res(ok) });
});
export function download(name, data, type = 'text/plain') {
  const a = h('a', { href: URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })), download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
export const safeName = (s, ext) => `${(s || 'export').replace(/[^\p{L}\p{M}\p{N}_-]+/gu, '_').slice(0, 50).replace(/^_+|_+$/g, '') || 'export'}.${ext}`;
export const busy = () => { const b = h('div.bar.un', h('i')), l = h('div', 'Starting…'); const el = h('div.busy', { role: 'status' }, l, b);
  el.update = (msg, done, total) => { if (msg) l.textContent = msg; const det = total > 0; b.classList.toggle('un', !det); b.firstChild.style.width = det ? `${Math.max(3, 100 * done / total)}%` : ''; }; return el; };

/** Sortable table. cols: [{k, label, n:numeric, get:row=>sortable, cell:row=>node|text}] */
export function table(rows, cols, { sort, desc = true, limit = 100, label } = {}) {
  const wrap = h('div.stack'), st = { k: sort, desc, limit };
  const draw = () => {
    const c = cols.find(c => c.k === st.k), get = c && (c.get || (r => r[c.k]));
    const list = c ? [...rows].sort((a, b) => { const x = get(a), y = get(b); if (x == null || x === '') return 1; if (y == null || y === '') return -1; return (typeof x === 'string' ? x.localeCompare(y) : x - y) * (st.desc ? -1 : 1); }) : rows;
    wrap.rows = list;
    put(wrap, h('div.tbl', { tabindex: '0', role: 'region', 'aria-label': label || 'Results' }, h('table', h('thead', h('tr', cols.map(c => h('th', { class: c.n ? 'n' : '', 'aria-sort': c.k === st.k ? (st.desc ? 'descending' : 'ascending') : null },
      c.k && c.label ? h('button', { type: 'button', onclick: () => { st.desc = c.k === st.k ? !st.desc : !!c.n; st.k = c.k; draw(); } }, c.label) : c.label)))),
      h('tbody', list.slice(0, st.limit).map(r => h('tr', cols.map(c => h('td', { class: c.n ? 'n' : '' }, c.cell ? c.cell(r) : r[c.k] ?? '–'))))))),
      list.length > st.limit && h('div', btn(`Show ${Math.min(200, list.length - st.limit)} more of ${full(list.length)}`, () => { st.limit += 200; draw(); })));
  };
  draw(); return wrap;
}
