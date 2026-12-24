import { h, put, btn, seg, select, head, num, full, date, dur, empty, plural, copy, toast, busy, note, table, download, safeName } from '../core.js';
import { state, post, run, loadQuota } from '../api.js';
import { kept, searchForm, exporter, thumbCell, go } from '../cards.js';
import { channelLine } from './audit.js';

const S = kept.extract ||= { q: '', tabs: ['videos'], limit: 1000, details: true, rows: null, filter: '', type: '' };
const COLS = [['channel_title', 'Channel Title'], ['channel_url', 'Channel URL'], ['channel_id', 'Channel ID'], ['position', 'Position'], ['type', 'Type'], ['title', 'Video Title'], ['url', 'Video URL'], ['id', 'Video ID'], ['publish_date', 'Publish Date'], ['date_exact', 'Date Exact', r => r.date_exact ? 'yes' : 'approx.'], ['duration', 'Duration'], ['duration_seconds', 'Duration (s)'], ['views', 'Views'], ['likes', 'Likes'], ['comments', 'Comment Count'], ['category', 'Category'], ['tags', 'Tags'], ['description', 'Description'], ['thumbnail', 'Thumbnail URL'], ['availability', 'Availability Status'], ['live_status', 'Live Status']];
export default function (root, { q }) {
  if (q && q !== S.q) { S.q = q; S.rows = null; }
  const box = h('div'), res = h('div'); let id = null, gone = false;
  const load = async v => {
    S.q = v; S.rows = null; put(res); const b = busy(); put(box, h('div.stack.s', b, h('div', btn('Stop', () => id && post(`/api/channel/${id}/cancel`, {}), { class: 'tiny' }))));
    if (state.sample) { const r = await run('channel', { channel: v }); S.channel = r.channel; S.rows = r.videos.map((x, i) => ({ channel_title: r.channel.title, channel_url: '', channel_id: r.channel.id, position: i + 1, type: x.format === 'short' ? 'Short' : 'Video', title: x.title, url: `https://www.youtube.com/watch?v=${x.id}`, id: x.id, publish_date: x.published.slice(0, 10), date_exact: true, duration: dur(x.duration), duration_seconds: x.duration, views: x.views, likes: x.likes, comments: x.comments, tags: x.tags.join(', '), thumbnail: x.thumb })); put(box); return show(); }
    try {
      const r = await post('/api/channel', { channel: v, tabs: S.tabs, limit: S.limit, details: S.details }), d = await r.json(); if (!r.ok) throw new Error(d.error); id = d.id;
      for (;;) {
        await new Promise(r => setTimeout(r, 700)); if (gone) return;
        const j = await (await fetch(`/api/channel/${id}`)).json();
        if (j.stage === 'error') throw new Error(j.error);
        b.update(j.stage === 'details' ? `Reading details: ${full(j.done)} of ${full(j.total)}` : j.log?.at(-1) || 'Listing videos…', j.done, j.total);
        if (['done', 'cancelled'].includes(j.stage)) { const f = await (await fetch(`/api/channel/${id}?rows=1`)).json(); S.channel = f.channel; S.rows = f.rows || []; put(box, j.failed > 0 && note('warn', `${plural(j.failed, 'video')} could not be read. They are private, removed or for members only.`), j.stage === 'cancelled' && note('info', 'Stopped early. This is what was read so far.')); loadQuota(); return S.rows.length ? show() : put(res, empty('No videos found')); }
      }
    } catch (e) { put(box, note('bad', h('b', e.message))); }
  };
  const show = () => {
    const out = h('div'); let t;
    const draw = () => {
      const f = S.filter.toLowerCase(), rows = S.rows.filter(r => (!S.type || r.type === S.type) && (!f || `${r.title} ${r.tags}`.toLowerCase().includes(f)));
      const about = r => r.date_exact ? '' : '~';
      t = table(rows, [{ k: 'title', label: 'Title', cell: r => thumbCell({ ...r, thumb: r.thumbnail, format: r.type === 'Short' ? 'short' : 'long' }) }, { k: 'type', label: 'Type' }, { k: 'publish_date', label: 'Published', n: true, cell: r => r.publish_date ? about(r) + date(r.publish_date + 'T12:00') : '–' }, { k: 'duration_seconds', label: 'Length', n: true, cell: r => r.duration }, { k: 'views', label: 'Views', n: true, cell: r => r.views == null ? '–' : about(r) + full(r.views) }, { k: 'likes', label: 'Likes', n: true, cell: r => num(r.likes) }, { k: 'comments', label: 'Comments', n: true, cell: r => num(r.comments) }], { sort: 'publish_date', label: 'Channel videos' });
      cnt.textContent = `${plural(rows.length, 'video')}, ${num(rows.reduce((a, r) => a + (r.views || 0), 0))} views`; put(out, t);
    };
    const cnt = h('span.mute');
    put(res, h('div.stack', S.channel && channelLine({ ...S.channel, subs: S.channel.subscribers ?? S.channel.subs, thumb: S.channel.avatar || S.channel.thumb }, btn('Audit this channel', () => go('audit', { q: S.channel.id }), { icon: 'pulse' })), h('div.row', h('input', { type: 'search', placeholder: 'Filter by title or tag', value: S.filter, style: { width: '220px' }, 'aria-label': 'Filter', oninput: e => { S.filter = e.target.value; draw(); } }), select([['', 'All types'], 'Video', 'Short', 'Live'], S.type, v => { S.type = v; draw(); }, { 'aria-label': 'Type' }), cnt, h('span.grow'),
      btn('Links', () => copy(t.rows.map(r => r.url).join('\n'), `${plural(t.rows.length, 'link')} copied`), { icon: 'copy', class: 'tiny' }), exporter(`${S.channel?.title || 'channel'} videos`, COLS, () => t.rows), btn('JSON', () => download(safeName(`${S.channel?.title} videos`, 'json'), JSON.stringify({ channel: S.channel, videos: t.rows }, null, 2), 'application/json'), { icon: 'down', class: 'tiny' })), out)); draw();
  };
  const tab = (v, l) => h('label', h('input', { type: 'checkbox', checked: S.tabs.includes(v), onchange: e => { S.tabs = e.target.checked ? [...S.tabs, v] : S.tabs.filter(x => x !== v); } }), l);
  root.append(head('Channel videos', 'Every upload of a channel in one table, with dates, views, tags and descriptions. Works without an API key.'),
    h('div.ask', searchForm({ value: S.q, placeholder: 'Channel link or @handle', button: 'Get videos', onsubmit: v => S.tabs.length ? load(v) : toast('Tick at least one type') }), h('div.opts', tab('videos', 'Videos'), tab('shorts', 'Shorts'), tab('streams', 'Live'), h('label', 'Up to', h('input', { type: 'number', min: 0, max: 20000, value: S.limit, style: { width: '92px' }, onchange: e => S.limit = +e.target.value }), 'of each (0 = all)'), h('label', h('input', { type: 'checkbox', checked: S.details, onchange: e => S.details = e.target.checked }), 'Exact details')), h('p.hint', state.hasKey ? 'Exact details use 1 API unit per 50 videos.' : 'Exact details take about 1 second per video. Without them you get approximate dates and rounded views in seconds, marked with ~.')), box, res);
  if (S.rows) show(); else if (S.q || state.sample) load(S.q || '@smalltelescope');
  return () => { gone = true; };
}
