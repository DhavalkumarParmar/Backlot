import { h, put, btn, head, num, full, stat, pc, mult, dur, date, ago, copy, checks, ext, icon, url, plural, toast, note } from '../core.js';
import { state } from '../api.js';
import { scoreOne, ageDays, median } from '../lib/analytics.js';
import { checkTitle } from '../lib/titles.js';
import { parseChapters, tagLength } from '../lib/describe.js';
import { uploadsChart } from '../charts.js';
import { kept, job, searchForm, confidence, saveFromVideo, go, remember } from '../cards.js';

const S = kept.video ||= { q: '', data: null };
export default function (root, { q }) {
  if (q && q !== S.q) { S.q = q; S.data = null; }
  const box = h('div'), res = h('div');
  const load = v => { S.q = v; put(res); job(box, 'video', { video: v }, r => { S.data = r; remember('video', r.video.id, r.video.title); show(); }); };
  const show = () => {
    const { video, videos, channel, approx } = S.data;
    const pool = videos.filter(v => v.format === video.format && ageDays(v.published) >= 7).sort((a, b) => b.published.localeCompare(a.published));
    const v = scoreOne(video, pool), rate = (x, k) => median(pool.filter(p => p[k] != null && p.views).map(p => p[k] / p.views * x));
    const lr = v.likes != null && v.views ? v.likes / v.views * 100 : null, cr = v.comments != null && v.views ? v.comments / v.views * 1000 : null, ulr = rate(100, 'likes'), ucr = rate(1000, 'comments');
    const rank = pool.filter(p => p.id !== v.id && p.views > v.views).length + 1, t = checkTitle(v.title);
    const ch = parseChapters((v.description || '').split('\n').filter(l => /^\W?\d{1,2}(:\d{2}){1,2}\b/.test(l.trim())).join('\n')).filter(c => c.at != null), links = [...new Set((v.description || '').match(/https?:\/\/[^\s<>"')]+/g) || [])];
    const thumbs = v.thumb?.startsWith('data:') ? null : `https://i.ytimg.com/vi/${v.id}/maxresdefault.jpg`;
    const big = h('img', { src: thumbs || v.thumb, alt: 'Thumbnail', style: { width: '100%', aspectRatio: '16/9', objectFit: 'cover', borderRadius: '14px' }, onload: e => { if (e.target.naturalWidth <= 120 && thumbs) e.target.src = `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`; }, onerror: e => { e.target.onerror = null; e.target.src = v.thumb; } });
    const vs = v.outlier;
    put(res, h('div.stack.l', h('div.cols', { style: { '--min': '360px', '--gap': '32px' } }, h('a', { href: url(v), target: '_blank', rel: 'noopener' }, big),
      h('div.stack', h('h2', { style: { fontSize: '26px' } }, v.title), h('p.mute', h('a', { href: `#/audit?q=${v.channel_id}` }, v.channel_title), `, ${date(v.published)}, ${dur(v.duration)}`),
        vs != null && h('p', { style: { fontSize: '17px' } }, h('b', `${mult(vs)} the channel's usual. `), `${num(v.views)} views, against ${num(v.baseline_median)} for a typical ${v.format === 'short' ? 'Short' : 'video'} here. `, rank === 1 ? `It beats every other ${v.format === 'short' ? 'Short' : 'video'} in the last ${pool.length}.` : `Number ${rank} of the last ${pool.length}.`), vs != null && v.confidence !== 'high' && h('div', confidence(v)),
        h('div.row', btn('Save idea', () => saveFromVideo(v), { icon: 'save', class: 'primary' }), btn('Mine comments', () => go('comments', { q: v.id }), { icon: 'chat' }), btn('Preview against yours', () => { kept.rival = v; go('thumbnails'); }, { icon: 'image' })))),
      h('div.stats', stat('Views', num(v.views), `${full(v.vph)} an hour since upload`), lr != null && stat('Likes', pc(lr, 1), ulr ? `usual here: ${pc(ulr, 1)}` : `${num(v.likes)} likes`), cr != null && stat('Comments per 1,000 views', cr.toFixed(1), ucr ? `usual here: ${ucr.toFixed(1)}` : `${num(v.comments)} comments`), stat('Age', ago(v.published).replace(' ago', '')), channel?.subs != null && stat('Views ÷ subscribers', pc(v.views / channel.subs * 100, 0), `${num(channel.subs)} subscribers`)),
      pool.length > 3 && h('section.stack', h('h2', 'Where it sits on the channel'), uploadsChart([{ points: pool.map(p => ({ ...p, outlier: p.id === v.id ? 9 : 0 })).concat(pool.some(p => p.id === v.id) ? [] : [{ ...v, outlier: 9 }]), median: v.baseline_median }], { height: 230, byOrder: approx, onpick: p => p.id !== v.id && go('video', { q: p.id }) }), h('p.small.mute', 'This video is the green dot.')),
      h('div.cols', { style: { '--min': '320px', '--gap': '44px' } }, h('section.stack', h('h2', 'Title'), checks(t.checks)),
        h('div.stack.l', h('section.stack', h('div.row', h('h2.grow', 'Tags'), v.tags?.length > 0 && btn('Copy', () => copy(v.tags.join(', ')), { icon: 'copy', class: 'tiny' })), v.tags?.length ? h('div.row', { style: { gap: '6px' } }, v.tags.map(x => h('span.chip', { style: { whiteSpace: 'normal' } }, x))) : h('p.mute', 'No tags. YouTube says they matter little, except for words people often misspell.'),
          thumbs && [h('h3', { style: { marginTop: '10px' } }, 'Thumbnail files'), h('div.row', [['1280 px', 'maxresdefault'], ['640 px', 'sddefault'], ['480 px', 'hqdefault']].map(([l, f]) => h('a.btn.tiny', { href: `https://i.ytimg.com/vi/${v.id}/${f}.jpg`, target: '_blank', rel: 'noopener' }, l)))]),
        h('section.stack', h('h2', 'Description'), ch.length > 0 && h('div', h('h3', `${ch.length} chapters`), h('ul.items', ch.map(c => h('li', { style: { padding: '5px 0' } }, h('span.tnum.strong', { style: { minWidth: '48px' } }, c.time), c.name)))), links.length > 0 && h('p.mute', `${plural(links.length, 'link')}`), v.description ? h('details', { open: !ch.length }, h('summary.strong', 'Full text'), h('div.out', { style: { marginTop: '8px', maxHeight: '300px' } }, v.description)) : h('p.mute', 'Empty.')))),
      approx && h('p.small.mute', 'Compared with rounded view counts. Add an API key for exact numbers.')));
  };
  root.append(head('Video X-ray', 'How one video did against its own channel, and how it was packaged.'), h('div.ask', searchForm({ value: S.q, placeholder: 'YouTube video or Shorts link', button: 'X-ray video', onsubmit: load })), box, res);
  if (S.data) show(); else if (S.q || state.sample) load(S.q || 's1v00sample');
}
