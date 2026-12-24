import { h, put, btn, seg, head, num, pc, mult, empty, toast, icon, plural } from '../core.js';
import { state } from '../api.js';
import { audit } from '../lib/analytics.js';
import { uploadsChart } from '../charts.js';
import { kept, job, searchForm, go, exporter } from '../cards.js';

const S = kept.compare ||= { list: [], format: 'long' };
const COLORS = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)'];
export default function (root, { q }) {
  const box = h('div'), res = h('div');
  const addCh = v => S.list.length >= 5 ? toast('Five channels at most. Remove one first.') : job(box, 'channel', { channel: v, limit: 100 }, r => {
    if (S.list.some(x => x.channel.id === r.channel.id)) return toast('That channel is already here');
    r.color = COLORS.find(c => !S.list.some(x => x.color === c)); S.list.push(r); form.input.value = ''; show();
  });
  const form = searchForm({ placeholder: 'Channel link or @handle', button: 'Add channel', onsubmit: addCh });
  const show = () => {
    if (!S.list.length) return put(res, empty('Add your channel first', 'Then add up to four others. You\'ll see who gets more from each upload, how often they post, and which topics they win with that you haven\'t tried.'));
    const cols = S.list.map(d => ({ d, a: audit(d.videos, S.format) })), ok = cols.filter(c => c.a.settled.length);
    const best = (get, low) => { const v = ok.map(c => get(c.a, c.d)).filter(x => x != null); return v.length > 1 ? (low ? Math.min(...v) : Math.max(...v)) : null; };
    const line = (label, get, fmt, top = true) => { const b = top && best(get); return h('tr', h('td', label), cols.map(c => { const v = c.a.settled.length ? get(c.a, c.d) : null; return h('td.n', { class: b != null && v === b ? 'strong good' : '' }, v == null ? '–' : fmt(v)); })); };
    const me = cols[0], mine = new Set(me.a.topics.map(t => t.term)), myText = me.d.videos.map(v => v.title.toLowerCase()).join(' | ');
    const gaps = cols.slice(1).flatMap(c => c.a.settled.filter(v => v.outlier >= 1.8).map(v => ({ ...v, color: c.d.color }))).filter(v => { const w = (v.title.toLowerCase().match(/\p{L}{5,}/gu) || []).filter(x => !/^(about|there|their|which|would|could|should|really|every|things?|these|those)$/.test(x)); return w.length && w.filter(x => myText.includes(x)).length / w.length < 0.34; }).sort((a, b) => b.outlier - a.outlier).slice(0, 8);
    put(res, h('div.stack.l', h('div.row', seg([['long', 'Long videos'], ['short', 'Shorts']], S.format, v => { S.format = v; show(); }, 'Format'), S.list.some(d => d.approx) && h('span.mute.small', 'Rounded views and approximate dates without an API key.')),
      h('section.stack', h('div.tbl', h('table', h('thead', h('tr', h('th', ''), cols.map(c => h('th.n', h('span.row', { style: { justifyContent: 'end', flexWrap: 'nowrap' } }, h('i', { style: { width: '11px', height: '11px', borderRadius: '50%', background: c.d.color } }), h('a', { href: `#/audit?q=${c.d.channel.id}`, style: { color: 'var(--ink)' } }, c.d.channel.title), btn('', () => { S.list = S.list.filter(x => x !== c.d); show(); }, { icon: 'no', class: 'ghost icon tiny', 'aria-label': `Remove ${c.d.channel.title}` })))))),
        h('tbody', line('Subscribers', (a, d) => d.channel.subs, num, false), line('Usual views', a => a.medianViews, num), line('Usual views ÷ subscribers', (a, d) => d.channel.subs ? a.medianViews / d.channel.subs * 100 : null, v => pc(v, 1)), line('Uploads a week', a => a.perWeek, v => v.toFixed(1), false), line('Views a week (usual × uploads)', a => a.perWeek ? a.medianViews * a.perWeek : null, num), line('Videos at 2× or more', a => a.hitRate * 100, v => pc(v)), line('Direction (last 15 uploads)', a => a.trend == null ? null : a.trend * 100, v => `${v >= 0 ? '+' : '−'}${Math.abs(Math.round(v))}%`), line('Likes per 100 views', a => a.engagement, v => v.toFixed(1)), line('Comments per 1,000 views', a => a.commentRate, v => v.toFixed(1)), h('tr', h('td', 'Best video'), cols.map(c => h('td.n', { style: { whiteSpace: 'normal', minWidth: '150px' } }, c.a.best[0] ? h('a', { href: `#/video?q=${c.a.best[0].id}` }, `${mult(c.a.best[0].outlier)} ${c.a.best[0].title}`) : '–'))))))),
      ok.length > 0 && h('section.stack', h('h2', 'Every upload'), cols.length > 1 && h('div.legend', cols.map(c => h('span', { style: { '--c': c.d.color } }, h('i'), c.d.channel.title))), uploadsChart(cols.map(c => ({ points: c.a.videos, color: c.d.color })), { height: 340, onpick: v => go('video', { q: v.id }) })),
      cols.length > 1 && h('section.stack', h('h2', `Worked for others, not on ${me.d.channel.title} yet`), h('p.mute', 'Their videos at 1.8× or more whose main words don\'t appear in the first channel\'s titles.'), gaps.length ? h('ul.items', gaps.map(v => h('li', h('span.x', { class: 'hot', style: { position: 'static', flex: 'none' } }, mult(v.outlier)), h('div.grow', h('a.strong', { href: `#/video?q=${v.id}` }, v.title), h('div.mute.small', `${v.channel_title}, ${num(v.views)} views`)), btn('Save idea', () => import('../cards.js').then(m => m.saveFromVideo(v)), { icon: 'save', class: 'tiny' })))) : h('p.mute', 'Nothing clear yet. Add another channel.'))));
  };
  root.append(head('Compare channels', 'Put your channel first, then the ones you compete with.'), h('div.ask', form), box, res);
  show();
  if (q) addCh(q); else if (state.sample && !S.list.length) (async () => { for (const c of ['@smalltelescope', '@deepfielddaily', '@orbitnotes']) await addCh(c); })();
}
