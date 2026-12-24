// SVG charts, redrawn to fit their box, each with hover or tap details.
import { h, put, num, full } from './core.js';
let tip;
const showTip = (e, kids) => { if (!tip) document.body.append(tip = h('div.tip')); tip.hidden = false; put(tip, kids); const r = tip.getBoundingClientRect(); tip.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, e.clientX + 14)) + 'px'; tip.style.top = (e.clientY + r.height + 24 > innerHeight ? e.clientY - r.height - 12 : e.clientY + 16) + 'px'; };
export const hideTip = () => { if (tip) tip.hidden = true; };
addEventListener('scroll', hideTip, { passive: true, capture: true });
const hover = (el, kids) => { el.addEventListener('pointermove', e => showTip(e, kids())); el.addEventListener('pointerleave', hideTip); return el; };

function box(height, label, draw) {
  const svg = h('svg', { role: 'img', 'aria-label': label, height }), el = h('div.chart', svg);
  let last = 0;
  new ResizeObserver(() => { const w = Math.round(el.clientWidth); if (w && w !== last) { last = w; svg.setAttribute('viewBox', `0 0 ${w} ${height}`); put(svg, draw(w, height)); } }).observe(el);
  return el;
}
const line = (x1, y1, x2, y2, c = 'grid') => h('line', { x1, y1, x2, y2, class: c });
const text = (x, y, s, o = {}) => h('text', { x, y, ...o }, s);
export function ticks(lo, hi, n = 4) { if (hi <= lo) hi = lo + 1; const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].find(m => m * p >= raw) * p, out = []; for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toPrecision(12)); return out; }
function logTicks(lo, hi) { const out = []; for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) for (const m of [1, 3]) { const v = m * 10 ** e; if (v >= lo && v <= hi) out.push(v); } return out.length > 5 ? out.filter(v => /^1/.test(String(v))) : out; }

// With several channels, each also gets its own shape, so colour is never the only difference.
const SHAPES = ['M0-5a5 5 0 100 10a5 5 0 000-10z', 'M-4.6-4.6h9.2v9.2h-9.2z', 'M0-6L5.8 4.6H-5.8z', 'M0-6.4L6.4 0 0 6.4-6.4 0z', 'M-2-6h4v4h4v4h-4v4h-4v-4h-4v-4h4z'];
export const seriesMark = (i, color) => h('svg', { viewBox: '-7 -7 14 14', width: 14, height: 14, 'aria-hidden': 'true' }, h('path', { d: SHAPES[i], fill: color }));

/** Every upload as a dot: date across, views up on a log scale. byOrder spaces uploads evenly
 *  instead, for listings whose dates are only approximate. */
export function uploadsChart(series, { height = 300, onpick, byOrder = false } = {}) {
  if (byOrder) series = series.map(s => { const p = [...s.points].filter(p => p.published).sort((a, b) => b.published.localeCompare(a.published)); return { ...s, points: p.map((x, i) => ({ ...x, at: -i })) }; });
  const when = p => byOrder ? p.at : Date.parse(p.published);
  const all = series.flatMap(s => s.points.filter(p => p.views > 0 && p.published));
  if (!all.length) return h('p.mute', 'No dated uploads to draw.');
  const t = all.map(when), v = all.map(p => p.views);
  const t0 = Math.min(...t), t1 = Math.max(...t, t0 + (byOrder ? 1 : 86400000)), v0 = Math.min(...v) * 0.7, v1 = Math.max(...v) * 1.3;
  return box(height, `Views for each upload. ${all.length} videos, from ${num(Math.min(...v))} to ${num(Math.max(...v))} views.`, (w, H) => {
    const L = 46, R = series.some(s => s.median) ? 66 : 14, B = 26, y = n => 10 + (1 - Math.log(n / v0) / Math.log(v1 / v0)) * (H - B - 14), x = d => L + (d - t0) / (t1 - t0) * (w - L - R - 8) + 4;
    const out = logTicks(v0, v1).flatMap(n => [line(L, y(n), w - R, y(n)), text(L - 8, y(n) + 4, num(n), { 'text-anchor': 'end' })]);
    if (byOrder) out.push(text(L, H - 6, 'Older uploads'), text(w - R, H - 6, 'Newest', { 'text-anchor': 'end' }));
    else {
      const months = (t1 - t0) / 86400000 / 30, step = Math.ceil(months / (w / 110)) || 1, d = new Date(t0); d.setDate(1); d.setHours(0, 0, 0, 0); d.setMonth(d.getMonth() + 1);
      for (; d <= t1; d.setMonth(d.getMonth() + step)) if (x(+d) < w - R - 20) out.push(text(x(+d), H - 6, d.toLocaleDateString(undefined, months > 14 ? { month: 'short', year: '2-digit' } : { month: 'short' }), { 'text-anchor': 'middle' }));
    }
    if (series.length === 1 && series[0].median) out.push(line(L, y(series[0].median), w - R, y(series[0].median), 'ref'), text(w - R + 6, y(series[0].median) - 2, 'Usual'), text(w - R + 6, y(series[0].median) + 13, num(series[0].median), { class: 'lab' }));
    for (const s of series) for (const p of s.points) {
      if (!(p.views > 0) || !p.published) continue;
      const hot = series.length === 1 && p.outlier >= 2, cx = x(when(p)), cy = y(p.views);
      out.push(h('g', series.length > 1 ? h('path', { d: SHAPES[series.indexOf(s)], transform: `translate(${cx} ${cy})`, fill: s.color, stroke: 'var(--bg)', 'stroke-width': 1 }) : h('circle', { cx, cy, r: hot ? 6.5 : 5, fill: hot ? 'var(--key)' : 'var(--line2)', stroke: 'var(--bg)', 'stroke-width': 1.5 }),
        hover(h('circle.hit', { cx, cy, r: 12, onclick: () => onpick?.(p) }), () => [h('b', p.title), `${full(p.views)} views${p.outlier ? `, ${p.outlier.toFixed(1)}× the usual` : ''}`])));
    }
    return out;
  });
}

/** Two measures per video, split at the channel's usual. */
export function quadrant(points, { height = 380, xl, yl, corners, onpick } = {}) {
  const lim = k => Math.min(1.2, Math.max(0.3, ...points.map(p => Math.abs(p[k])))) * 1.1, X = lim('x'), Y = lim('y');
  return box(height, `${xl} against ${yl} for ${points.length} videos.`, (w, H) => {
    const x = n => w / 2 + Math.max(-X, Math.min(X, n)) / X * (w / 2 - 14), y = n => H / 2 - 8 - Math.max(-Y, Math.min(Y, n)) / Y * (H / 2 - 30);
    const out = [line(8, H / 2 - 8, w - 8, H / 2 - 8, 'ref'), line(w / 2, 20, w / 2, H - 24, 'ref'), text(w - 8, H - 4, xl + ' →', { 'text-anchor': 'end' }), text(8, H - 4, '↑ ' + yl)];
    [[8, 14, 'start'], [w - 8, 14, 'end'], [8, H - 32, 'start'], [w - 8, H - 32, 'end']].forEach(([a, b, c], i) => out.push(text(a, b, corners[i], { 'text-anchor': c, class: 'lab' })));
    for (const p of points) out.push(h('circle', { cx: x(p.x), cy: y(p.y), r: 6.5, fill: p.color, stroke: 'var(--bg)', 'stroke-width': 1.5 }), hover(h('circle.hit', { cx: x(p.x), cy: y(p.y), r: 13, onclick: () => onpick?.(p) }), () => p.tip));
    return out;
  });
}

/** A value over time, with an optional target line. */
export function lineChart(points, { height = 220, target, unit = '' } = {}) {
  if (points.length < 2) return h('p.mute', 'Add a second entry to see the line.');
  const t = points.map(p => p.t), hi = Math.max(...points.map(p => p.v), target && target < Math.max(...points.map(p => p.v)) * 4 ? target : 0), lo = Math.min(...points.map(p => p.v));
  const base = lo > hi * 0.5 ? lo - (hi - lo) * 0.2 : 0;
  return box(height, `From ${full(points[0].v)} to ${full(points.at(-1).v)} ${unit}.`, (w, H) => {
    const L = 50, R = 58, B = 26, x = a => L + (a - t[0]) / (t.at(-1) - t[0] || 1) * (w - L - R), y = v => 12 + (1 - (v - base) / (hi * 1.05 - base)) * (H - B - 16);
    const out = ticks(base, hi * 1.05, 4).flatMap(v => [line(L, y(v), w - R, y(v)), text(L - 8, y(v) + 4, num(v), { 'text-anchor': 'end' })]);
    if (target && target <= hi * 1.05) out.push(line(L, y(target), w - R, y(target), 'ref'), text(w - R + 6, y(target) + 4, 'Target'));
    const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t)} ${y(p.v)}`).join('');
    out.push(h('path', { d: `${path}L${x(t.at(-1))} ${y(base)}L${x(t[0])} ${y(base)}Z`, fill: 'var(--key)', opacity: 0.12 }), h('path', { d: path, fill: 'none', stroke: 'var(--key-text)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    const fmt = a => new Date(a).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    out.push(text(L, H - 6, fmt(t[0])), text(w - R, H - 6, fmt(t.at(-1)), { 'text-anchor': 'end' }), text(x(t.at(-1)) + 9, y(points.at(-1).v) + 4, num(points.at(-1).v), { class: 'lab' }));
    for (const p of points) out.push(h('circle', { cx: x(p.t), cy: y(p.v), r: 4, fill: 'var(--key-text)', stroke: 'var(--bg)', 'stroke-width': 2 }), hover(h('circle.hit', { cx: x(p.t), cy: y(p.v), r: 14 }), () => [h('b', full(p.v) + ' ' + unit), fmt(p.t)]));
    return out;
  });
}

/** Horizontal bars. rows: [{label, value, text, low, tip}], optional reference value. */
export function bars(rows, { ref } = {}) {
  const max = Math.max(...rows.map(r => r.value), ref || 0) || 1;
  return h('div.bars', rows.map(r => [h('div', r.label), hover(h('div.b', { class: r.low ? 'low' : '' }, h('i', { style: { width: `${r.value / max * 100}%` } }), ref && h('u', { style: { left: `${ref / max * 100}%` } })), () => r.tip || `${r.label}: ${r.text}`), h('div.tnum.strong', { style: { textAlign: 'right' } }, r.text)]));
}

/** When uploads do better. Rows are days, columns are four-hour blocks. */
export function heat(slots) {
  const days = [1, 2, 3, 4, 5, 6, 0], names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], hours = ['12–4 am', '4–8 am', '8–12', '12–4 pm', '4–8 pm', '8–12'];
  return h('div.heat', h('div'), hours.map(t => h('div.h', t)), days.map(d => [h('div.d', names[d]), hours.map((t, i) => {
    const s = slots[`${d}:${i}`]; if (!s) return h('div', { style: { background: 'var(--panel)' } });
    const a = Math.max(0.1, Math.min(1, (s.x - 0.5) / 1.5));
    return hover(h('div', { style: { background: `color-mix(in oklab,var(--key) ${Math.round(a * 100)}%,var(--panel))`, color: a > 0.45 ? 'var(--key-ink)' : 'var(--ink)', opacity: s.n < 2 ? 0.55 : 1 } }, s.n >= 2 ? s.x.toFixed(1) + '×' : ''), () => [h('b', `${names[d]}, ${t}`), `${s.x.toFixed(1)}× the usual, from ${s.n} upload${s.n > 1 ? 's' : ''}`]);
  })]));
}
