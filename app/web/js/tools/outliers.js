import { h, put, btn, seg, select, head, num, empty, plural, copy, url } from '../core.js';
import { state, REGIONS, LANGS } from '../api.js';
import { scoreVideos, scoreOne, ageDays, topics } from '../lib/analytics.js';
import { kept, job, videoCard, needKey, exporter, VIDEO_COLS, searchForm, promptBtn, prompts, remember, kindOf, saveFromVideo } from '../cards.js';

const S = kept.outliers ||= { mode: 'topic', q: '', ch: '', win: 90, format: 'any', order: 'viewCount', pages: 1, min: 2, subs: 0, fmt: '', solid: false, sort: 'outlier', rows: null };
export default function (root, { q, mode }) {
  if (q) { if (kindOf(q) === 'channel' || mode === 'channel') { S.mode = 'channel'; S.ch = q; } else { S.mode = 'topic'; S.q = q; } S.rows = null; }
  const box = h('div'), res = h('div'), ask = h('div.ask');
  const drawAsk = () => {
    const topic = S.mode === 'topic';
    put(ask, seg([['topic', 'By topic'], ['channel', 'In one channel']], S.mode, m => { S.mode = m; drawAsk(); }, 'Search type'),
      topic && needKey('Searching by topic'),
      searchForm({ value: topic ? S.q : S.ch, placeholder: topic ? 'A topic, like “beginner telescope”' : 'Channel link or @handle', button: 'Find outliers', onsubmit: v => { topic ? S.q = v : S.ch = v; search(); } }),
      topic && h('div.opts', h('label', 'Uploaded', select([[7, 'in the last 7 days'], [30, 'in the last 30 days'], [90, 'in the last 90 days'], [365, 'in the last year'], [0, 'any time']], S.win, v => S.win = +v)),
        h('label', 'Format', select([['any', 'All'], ['long', 'Long videos'], ['short', 'Shorts']], S.format, v => S.format = v)), h('label', 'Look through', select([['viewCount', 'most viewed'], ['relevance', 'most relevant'], ['date', 'newest']], S.order, v => S.order = v)),
        h('label', 'Results', select([[1, '50 (1 search)'], [2, '100 (2 searches)'], [3, '150 (3 searches)']], S.pages, v => S.pages = +v)),
        h('label', 'Region', select(REGIONS, S.region || state.settings.region, v => S.region = v)), h('label', 'Language', select(LANGS, S.lang || state.settings.language, v => S.lang = v))));
  };
  const search = () => {
    put(res);
    const topic = S.mode === 'topic';
    job(box, topic ? 'outliers' : 'channel', topic ? { query: S.q, window_days: S.win, duration: S.format, order: S.order, pages: S.pages, region: S.region, language: S.lang } : { channel: S.ch }, r => {
      const pool = {}; for (const v of r.pool || []) if (ageDays(v.published) >= 7) (pool[v.channel_id + v.format] ||= []).push(v);
      S.rows = topic ? (r.pool ? r.videos.map(v => scoreOne(v, pool[v.channel_id + v.format] || [])) : r.videos) : scoreVideos(r.videos).map(v => ({ ...v, channel_subs: r.channel.subs }));
      S.approx = r.approx; S.label = topic ? r.query : r.channel.title;
      if (!topic) remember('audit', r.channel.id, r.channel.title);
      show();
    });
  };
  const show = () => {
    const grid = h('div'), line = h('span.mute'), pat = h('div');
    let view = [];
    const draw = () => {
      view = S.rows.filter(v => v.outlier != null && v.outlier >= S.min && (!S.subs || (v.channel_subs ?? 1e12) < S.subs) && (!S.fmt || v.format === S.fmt) && (!S.solid || v.confidence !== 'low'))
        .sort((a, b) => S.sort === 'new' ? b.published.localeCompare(a.published) : (b[S.sort] || 0) - (a[S.sort] || 0));
      line.textContent = `${view.length} of ${plural(S.rows.length, 'video')}`;
      put(grid, view.length ? h('div.vids', view.slice(0, 150).map(v => videoCard(v, { channel: S.mode === 'topic' }))) : empty('Nothing beats that bar', 'Lower the minimum score, or widen the dates and search again.', S.min > 1 && btn('Show everything', () => { S.min = 0; show(); })));
      const t = topics(S.rows.filter(v => v.outlier != null), 3).filter(t => t.x >= 1.5).slice(0, 7);
      put(pat, t.length > 1 && h('div.row', h('span.strong', 'Words that keep winning:'), t.map(t => h('span.chip', { title: `Typically ${t.x.toFixed(1)}× the usual` }, `${t.term} (${t.n})`))));
    };
    put(res, h('div.stack', S.approx && h('p.small.mute', 'View counts here are rounded and dates are approximate. Add an API key for exact numbers.'), pat,
      h('div.row', h('label.c.small', 'At least', select([[0, 'any score'], [1.5, '1.5×'], [2, '2×'], [3, '3×'], [5, '5×'], [10, '10×']], S.min, v => { S.min = +v; draw(); })),
        S.mode === 'topic' && h('label.c.small', 'Channel size', select([[0, 'any'], [10000, 'under 10K'], [100000, 'under 100K'], [1000000, 'under 1M']], S.subs, v => { S.subs = +v; draw(); })),
        select([['', 'All formats'], ['long', 'Long videos'], ['short', 'Shorts']], S.fmt, v => { S.fmt = v; draw(); }, { 'aria-label': 'Format' }),
        select([['outlier', 'Highest score'], ['views', 'Most views'], ['vph', 'Fastest per hour'], ['new', 'Newest']], S.sort, v => { S.sort = v; draw(); }, { 'aria-label': 'Sort' }),
        h('label.c.small', h('input', { type: 'checkbox', checked: S.solid, onchange: e => { S.solid = e.target.checked; draw(); } }), 'Hide shaky scores'), line,
        h('span.grow'), promptBtn(() => prompts.outliers(S.label, view)), btn('Links', () => copy(view.map(url).join('\n'), `${plural(view.length, 'link')} copied`), { icon: 'copy', class: 'tiny' }), exporter(`${S.label} outliers`, VIDEO_COLS, () => view)), grid,
      h('details', h('summary.strong', 'How the score works'), h('p.mute', { style: { marginTop: '8px', maxWidth: '75ch' } }, 'Score = the video\'s views ÷ the middle view count of that channel\'s last 30 uploads in the same format. Uploads under 7 days old don\'t count towards the usual. A 5× video got five times what the channel normally gets, so its idea or packaging did the work, not the channel\'s size. Shorts are videos of 3 minutes or less.'))));
    draw();
  };
  root.append(head('Outliers', 'Videos that did far better than their channel usually does. They show which ideas work, even on small channels.'), ask, box, res);
  drawAsk();
  if (S.rows) show(); else if (q || state.sample) { if (S.mode === 'topic' && !S.q) S.q = 'beginner telescope'; drawAsk(); search(); }
}
