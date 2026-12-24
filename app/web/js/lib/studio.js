// Reads the CSV (or ZIP) that YouTube Studio exports, and finds what to fix first.
import { median } from './analytics.js';

export function parseCSV(text) {
  const rows = []; let row = [], cell = '', q = false;
  const s = text.replace(/^\uFEFF/, '');
  const head = s.slice(0, s.indexOf('\n') + 1 || undefined);
  const sep = (head.match(/;/g) || []).length > (head.match(/,/g) || []).length ? ';' : head.includes('\t') && !head.includes(',') ? '\t' : ',';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}

export const FIELDS = [
  ['id', 'Content (video ID)', /^(content|video|inhalt|contenido|contenu)$/i],
  ['title', 'Video title', /title/i],
  ['published', 'Publish date', /publish/i],
  ['duration', 'Duration', /^duration/i],
  ['views', 'Views', /^views$/i],
  ['impressions', 'Impressions', /^(thumbnail )?impressions$/i],
  ['ctr', 'Click-through rate (%)', /click-through rate/i],
  ['avp', 'Average percentage viewed (%)', /average percentage viewed|avg\.? % viewed/i],
  ['avd', 'Average view duration', /average view duration/i],
  ['watch', 'Watch time (hours)', /^watch time/i],
  ['subs', 'Subscribers', /^subscribers( gained)?$/i],
  ['revenue', 'Estimated revenue', /^(your )?estimated revenue/i],
];
export function guessColumns(header) {
  const map = {};
  for (const [k, , re] of FIELDS) { const i = header.findIndex(h => re.test(h.trim())); if (i >= 0) map[k] = i; }
  return map;
}
const num = s => { if (s == null) return null; const t = String(s).replace(/[,%$€£₹\s]/g, ''); return t === '' || Number.isNaN(+t) ? null : +t; };
const dur = s => { if (!s) return null; const t = String(s).trim(); return /^\d+(\.\d+)?$/.test(t) ? +t : /^\d+(:\d+)+$/.test(t) ? t.split(':').reduce((a, b) => a * 60 + +b, 0) : null; };

export function toVideos(rows, map) {
  return rows.slice(1).map(r => {
    const g = k => map[k] == null ? null : r[map[k]];
    const v = { id: (g('id') || '').trim(), title: (g('title') || '').trim(), published: (g('published') || '').trim(), duration: dur(g('duration')), avd: dur(g('avd')) };
    for (const k of ['views', 'impressions', 'ctr', 'avp', 'watch', 'subs', 'revenue']) v[k] = num(g(k));
    if (v.avd == null && v.watch != null && v.views) v.avd = v.watch * 3600 / v.views;
    if (v.avp == null && v.avd != null && v.duration) v.avp = Math.min(200, v.avd / v.duration * 100);
    return v;
  }).filter(v => v.title && !/^total$/i.test(v.id) && v.views != null);
}

/** Click-through falls as impressions grow, so each video is compared with what this channel
 *  usually gets at its size (a straight line through CTR against log impressions). Retention
 *  falls with length, so that is compared the same way against log duration. */
export function diagnose(videos, minImp = 500) {
  const use = videos.filter(v => v.impressions >= minImp && v.ctr != null && v.avp != null && (v.duration == null || v.duration > 180));
  if (use.length < 6) return { rows: [], used: use.length, skipped: videos.length - use.length };
  const c = line(use.map(v => [Math.log10(v.impressions), v.ctr]));
  const withDur = use.filter(v => v.duration);
  const r = withDur.length >= 6 ? line(withDur.map(v => [Math.log10(v.duration), v.avp])) : null;
  const mid = median(use.map(v => v.avp)), midC = median(use.map(v => v.ctr));
  const rows = use.map(v => {
    const expCtr = Math.max(c(Math.log10(v.impressions)), midC * 0.4), expAvp = r && v.duration ? Math.max(r(Math.log10(v.duration)), mid * 0.4) : mid;
    const dc = v.ctr / expCtr - 1, dr = v.avp / expAvp - 1;
    const T = 0.08, kind = dc < -T ? (dr < -T ? 'rest' : 'pack') : dr < -T ? 'open' : Math.max(dc, dr) > T ? 'more' : 'usual'; // within 8% counts as usual
    // extra clicks if CTR rose to this channel's usual at the same impressions
    return { ...v, expCtr, expAvp, dc, dr, kind, gain: kind === 'pack' ? Math.round(v.impressions * (expCtr - v.ctr) / 100) : 0,
      subRate: v.subs != null && v.views ? v.subs / v.views * 1000 : null, rpm: v.revenue != null && v.views ? v.revenue / v.views * 1000 : null };
  });
  return { rows, used: use.length, skipped: videos.length - use.length };
}
function line(p) {
  const n = p.length, mx = p.reduce((a, [x]) => a + x, 0) / n, my = p.reduce((a, [, y]) => a + y, 0) / n;
  const sxx = p.reduce((a, [x]) => a + (x - mx) ** 2, 0), b = sxx ? p.reduce((a, [x, y]) => a + (x - mx) * (y - my), 0) / sxx : 0;
  return x => my + Math.min(b, 0) * (x - mx);
}

/** Studio downloads arrive as a ZIP. Returns the text of the best CSV inside. */
export async function readUpload(file) {
  const buf = new Uint8Array(await file.arrayBuffer()), dv = new DataView(buf.buffer);
  if (!(buf[0] === 0x50 && buf[1] === 0x4b)) return new TextDecoder().decode(buf);
  let e = buf.length - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('That ZIP file is damaged.');
  let p = dv.getUint32(e + 16, true); const n = dv.getUint16(e + 10, true), found = [];
  for (let i = 0; i < n; i++) {
    const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), at = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nl));
    if (/\.csv$/i.test(name)) found.push({ name, method, size, at });
    p += 46 + nl + xl + cl;
  }
  const f = found.find(x => /table/i.test(x.name)) || found[0];
  if (!f) throw new Error('No CSV file inside that ZIP.');
  const start = f.at + 30 + dv.getUint16(f.at + 26, true) + dv.getUint16(f.at + 28, true), data = buf.subarray(start, start + f.size);
  if (f.method === 0) return new TextDecoder().decode(data);
  return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
}
