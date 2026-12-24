import { h, put, btn, head, num, ago, empty, plural, toast, busy, note, mult, select, icon } from '../core.js';
import { state, run } from '../api.js';
import { get, set } from '../store.js';
import { scoreVideos, audit, ageDays } from '../lib/analytics.js';
import { videoCard, searchForm, go, exporter, VIDEO_COLS } from '../cards.js';

const DAYS = 30;
/** Re-reads every watched channel. Saves only what the page shows, and drops it after 30 days. */
export async function refresh(watch, onstep) {
  const errors = [], out = [];
  for (const [i, w] of watch.entries()) {
    onstep?.(w.title, i, watch.length);
    try {
      const r = await run('channel', { channel: w.id || w.handle, limit: 60 }), scored = scoreVideos(r.videos).filter(v => v.outlier != null), l = audit(r.videos, scored.filter(v => v.format === 'long').length >= 5 ? 'long' : 'short');
      const recent = scored.filter(v => v.age_days <= DAYS).map(v => ({ ...v, channel_subs: r.channel.subs, tags: undefined }));
      out.push({ ...w, id: r.channel.id, title: r.channel.title, handle: r.channel.handle, thumb: r.channel.thumb || w.thumb, subs: r.channel.subs, usual: l.medianViews, perWeek: l.perWeek, trend: l.trend, recent: recent.length, last: r.videos.map(v => v.published).sort().at(-1), hits: recent.filter(v => v.outlier >= 1.5).sort((a, b) => b.outlier - a.outlier).slice(0, 8), at: Date.now() });
    } catch (e) { errors.push(`${w.title}: ${e.message}`); out.push(w); }
  }
  set('watch', out);
  return { hits: out.flatMap(w => w.hits || []).sort((a, b) => b.outlier - a.outlier), errors };
}
export default function (root) {
  const box = h('div'), res = h('div');
  // stored statistics older than 30 days are dropped, as YouTube's developer policies ask
  const old = get('watch', []); if (old.some(w => w.at && Date.now() - w.at > 30 * 86400000)) set('watch', old.map(w => w.at && Date.now() - w.at > 30 * 86400000 ? { id: w.id, title: w.title, handle: w.handle, thumb: w.thumb } : w));
  const update = async (only) => { const b = busy(); put(box, b); const w = get('watch', []); const r = await refresh(w, (t, i, n) => b.update(`Checking ${t}…`, i, n)); put(box, r.errors.length > 0 && note('warn', r.errors.map(e => h('div', e)))); if (root.isConnected) show(); };
  const addCh = async v => { const b = busy(); put(box, b); b.update('Finding the channel…'); try { const r = await run('channel', { channel: v, limit: 60 }), c = r.channel, w = get('watch', []); if (w.some(x => x.id === c.id)) { put(box); return toast('Already on your watchlist'); } set('watch', [...w, { id: c.id, title: c.title, handle: c.handle, thumb: c.thumb }]); form.input.value = ''; await update(); } catch (e) { put(box, note('bad', e.message)); } };
  const form = searchForm({ placeholder: 'Channel link or @handle', button: 'Watch channel', onsubmit: addCh });
  const show = () => {
    const w = get('watch', []); if (!w.length) return put(res, empty('No channels yet', 'Add 5 to 15 channels your viewers also watch. Each refresh finds their uploads that are beating the channel\'s usual right now.'));
    const at = Math.min(...w.map(x => x.at || 0)), hits = w.flatMap(x => x.hits || []).filter(v => ageDays(v.published) <= DAYS).sort((a, b) => b.outlier - a.outlier);
    put(res, h('div.stack.l', h('section.stack', h('div.row', h('h2.grow', 'Beating their usual, last 30 days'), h('span.mute.small', at ? `Checked ${ago(new Date(at).toISOString())}` : ''), btn('Refresh', () => update(), { class: 'primary' }), hits.length > 0 && exporter('watchlist', VIDEO_COLS, () => hits)), hits.length ? h('div.vids', hits.map(v => videoCard(v))) : h('p.mute', at ? 'Nothing at 1.5× or more in the last 30 days.' : 'Press Refresh to read these channels.')),
      h('section.stack', h('h2', 'Channels'), h('div.tbl', h('table', h('thead', h('tr', h('th', 'Channel'), h('th.n', 'Subscribers'), h('th.n', 'Usual views'), h('th.n', 'Uploads a week'), h('th.n', 'Direction'), h('th.n', 'Last upload'), h('th', ''))), h('tbody', w.map(c => h('tr', h('td', h('div.row', { style: { flexWrap: 'nowrap' } }, c.thumb && h('img', { src: c.thumb, alt: '', referrerPolicy: 'no-referrer', style: { width: '34px', height: '34px', borderRadius: '50%' } }), h('a.strong', { href: `#/audit?q=${c.id}`, style: { textDecoration: 'none' } }, c.title))), h('td.n', num(c.subs)), h('td.n', num(c.usual)), h('td.n', c.perWeek ? c.perWeek.toFixed(1) : '–'), h('td.n', { class: c.trend > 0.1 ? 'good' : c.trend < -0.1 ? 'bad' : '' }, c.trend == null ? '–' : `${c.trend >= 0 ? '+' : '−'}${Math.abs(Math.round(c.trend * 100))}%`), h('td.n', ago(c.last)), h('td.n', btn('', () => { const was = get('watch', []); set('watch', was.filter(x => x.id !== c.id)); show(); toast(`Removed ${c.title}`, 'Undo', () => { set('watch', was); show(); }); }, { icon: 'bin', class: 'ghost icon tiny', 'aria-label': `Remove ${c.title}` }))))))))));
  };
  root.append(head('Watchlist', 'Follow channels your viewers also watch, and catch what\'s working while it\'s fresh.'), h('div.ask', form), box, res); show();
  const w = get('watch', []); if (state.sample && w.length && !w[0].at) update();
}
