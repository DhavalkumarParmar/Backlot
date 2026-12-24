import { h, put, btn, seg, head, num, full, stat, pc, mult, empty, table, date, ago, note, plural, icon, toast } from '../core.js';
import { state } from '../api.js';
import { get, set } from '../store.js';
import { audit, findings } from '../lib/analytics.js';
import { uploadsChart, bars, heat } from '../charts.js';
import { kept, job, searchForm, videoCard, promptBtn, prompts, exporter, VIDEO_COLS, go, remember, saveTitle } from '../cards.js';

const S = kept.audit ||= { q: '', data: null, format: 'long' };
const TONE = { good: 'var(--key)', bad: 'var(--bad)', warn: 'var(--s4)', info: 'var(--line2)' };

export function watchBtn(ch) {
  const on = () => get('watch', []).some(w => w.id === ch.id);
  const b = btn(on() ? 'On your watchlist' : 'Add to watchlist', () => {
    if (on()) { set('watch', get('watch', []).filter(w => w.id !== ch.id)); toast('Removed from your watchlist'); } else { set('watch', [...get('watch', []), { id: ch.id, title: ch.title, handle: ch.handle, thumb: ch.thumb }]); toast('Added to your watchlist', 'Open', () => go('watchlist')); }
    b.lastChild.textContent = on() ? 'On your watchlist' : 'Add to watchlist';
  }, { icon: 'flag' });
  return b;
}
export const channelLine = (ch, ...right) => h('div.row', { style: { gap: '14px' } }, ch.thumb && h('img', { src: ch.thumb, alt: '', width: 60, height: 60, referrerPolicy: 'no-referrer', style: { borderRadius: '50%', width: '60px', height: '60px' } }), h('div.grow', { style: { flexBasis: '220px' } }, h('h2', ch.title), h('p.mute', [ch.handle, ch.subs != null && `${num(ch.subs)} subscribers`, ch.views && `${num(ch.views)} views in total`].filter(Boolean).join(', '))), right);

export default function (root, { q }) {
  if (q && q !== S.q) { S.q = q; S.data = null; }
  const box = h('div'), res = h('div');
  const load = v => { S.q = v; put(res); job(box, 'channel', { channel: v, limit: 150 }, r => { S.data = r; S.format = r.videos.filter(x => x.format === 'long').length >= 5 || !r.videos.some(x => x.format === 'short') ? 'long' : 'short'; remember('audit', r.channel.id, r.channel.title); show(); }); };
  const show = () => {
    const { channel: ch, videos, approx } = S.data, a = audit(videos, S.format), f = findings(a, { approx }), cnt = k => videos.filter(v => v.format === k).length;
    const switcher = seg([['long', `Long videos (${cnt('long')})`], ['short', `Shorts (${cnt('short')})`]], S.format, v => { S.format = v; show(); }, 'Format');
    if (a.settled.length < 5) return put(res, h('div.stack', channelLine(ch, watchBtn(ch)), switcher, empty(`Not enough ${S.format === 'short' ? 'Shorts' : 'long videos'} to judge`, 'An audit needs at least 5 uploads that are more than a week old.')));
    const reach = ch.subs ? a.medianViews / ch.subs * 100 : null;
    const enough = a.durations.filter(d => d.n >= 2), traits = a.traits.filter(t => t.n >= 3 && t.nWithout >= 3).sort((x, y) => y.lift - x.lift);
    put(res, h('div.stack.l', h('div.stack', channelLine(ch, watchBtn(ch), promptBtn(() => prompts.audit(ch, a, f))), h('div.row', switcher, h('span.mute.small', `Last ${plural(a.n, 'upload')}, back to ${date(a.videos.at(-1)?.published)}`)),
      approx && note('info', 'Without an API key, view counts are rounded and older dates are approximate, so upload timing is left out. ', h('a.link', { href: '#/settings' }, 'Add a free key'), ' for exact numbers.')),
      h('div.stats', stat('Usual views', num(a.medianViews), 'middle of the last 30'), stat('Hit rate', pc(a.hitRate * 100), `${a.hits} of ${a.settled.length} got 2× or more`), a.trend != null && stat('Direction', `${a.trend >= 0 ? '+' : '−'}${Math.abs(Math.round(a.trend * 100))}%`, 'last 15 against the 15 before'), stat('Uploads', a.perWeek >= 1 ? `${a.perWeek.toFixed(1)} a week` : `${(a.perWeek * 4.35).toFixed(1)} a month`, `last one ${ago(a.videos[0]?.published)}`), reach != null && stat('Reach', pc(reach, reach < 10 ? 1 : 0), 'usual views ÷ subscribers'), a.engagement != null && stat('Likes', pc(a.engagement, 1), 'of viewers, typically')),
      f.length > 0 && h('section.stack', h('h2', 'What stands out'), h('div.finds', f.map(x => h('div', { style: { '--c': TONE[x.tone] } }, h('h3', x.title), h('p', x.text), x.term && btn('Get title ideas', () => go('titles', { topic: x.term }), { class: 'link small' }))))),
      h('section.stack', h('h2', 'Every upload'), h('p.mute.small', 'Green dots got at least twice the usual views. Each gridline is about three times the one below. Select a dot to X-ray it.'), uploadsChart([{ points: a.videos, median: a.medianViews }], { byOrder: approx, onpick: v => go('video', { q: v.id }) })),
      h('section.stack', h('h2', 'Best performers'), h('div.vids', a.best.map(v => videoCard(v, { channel: false })))),
      h('div.cols', { style: { '--min': '380px', '--gap': '44px' } },
        enough.length > 1 && h('section.stack', h('h2', 'Length'), h('p.mute.small', 'Typical result for each length. The dashed line is the channel\'s usual.'), bars(enough.map(d => ({ label: d.label, value: d.x, text: mult(d.x), low: d.n < 4, tip: `${plural(d.n, 'video')}, typically ${mult(d.x)} the usual${d.n < 4 ? '. Too few to be sure' : ''}` })), { ref: 1 }), h('p.mute.small', enough.some(d => d.n < 4) ? 'Grey bars have fewer than 4 videos.' : '')),
        !approx && Object.keys(a.slots).length > 2 && h('section.stack', h('h2', 'Upload time'), h('p.mute.small', 'Typical result by day and hour, in your time zone. Faded squares are a single upload. Treat this as a habit, not a rule.'), heat(a.slots)),
        traits.length > 0 && h('section.stack', h('h2', 'Titles'), h('div.tbl', h('table', h('thead', h('tr', h('th', 'Titles that…'), h('th.n', 'Videos'), h('th.n', 'With it'), h('th.n', 'Without'))), h('tbody', traits.map(t => h('tr', h('td', t.label), h('td.n', t.n), h('td.n', { class: t.lift > 0.15 ? 'good strong' : t.lift < -0.15 ? 'bad strong' : '' }, mult(t.x)), h('td.n', mult(t.without)))))))),
        a.topics.length > 0 && h('section.stack', h('h2', 'Words in titles'), h('p.mute.small', 'Used in 3 or more videos.'), bars(a.topics.slice(0, 9).map(t => ({ label: `${t.term} (${t.n})`, value: t.x, text: mult(t.x), low: t.x < 1, tip: t.videos.slice(0, 4).map(v => h('div', v.title)) })), { ref: 1 }))),
      h('section.stack', h('div.row', h('h2.grow', 'All videos'), exporter(`${ch.title} audit`, VIDEO_COLS, () => a.videos)), table(a.videos, [{ k: 'title', label: 'Title', cell: v => h('div.t', h('img', { src: v.thumb, alt: '', loading: 'lazy' }), h('a', { href: `#/video?q=${v.id}` }, v.title)) }, { k: 'outlier', label: 'Score', n: true, cell: v => mult(v.outlier) }, { k: 'views', label: 'Views', n: true, cell: v => num(v.views) }, { k: 'published', label: 'Published', n: true, cell: v => date(v.published) }], { sort: 'published', limit: 25 })),
      h('p.small.mute', { style: { maxWidth: '80ch' } }, 'These patterns come from a small number of videos on one channel. They show what went along with more views, not what caused them. Test one change at a time.')));
  };
  root.append(head('Channel audit', 'What works on any channel: topics, lengths, titles and timing. Use it on yours, then on one you admire.'), h('div.ask', searchForm({ value: S.data?.channel.handle || (/^UC/.test(S.q) ? '' : S.q), placeholder: 'Channel link or @handle', button: 'Audit channel', onsubmit: load })), box, res);
  if (S.data) show(); else if (S.q || state.sample) load(S.q || '@smalltelescope');
}
