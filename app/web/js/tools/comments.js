import { h, put, btn, seg, head, num, empty, dur, url, plural, select, note, icon, stat, pc } from '../core.js';
import { state } from '../api.js';
import { mine, KINDS, parsePasted, ideaFrom } from '../lib/comments.js';
import { kept, job, searchForm, needKey, promptBtn, prompts, exporter, saveTitle } from '../cards.js';

const S = kept.comments ||= { q: '', data: null, kind: 'request', limit: 300, order: 'relevance', word: '', paste: false };
export default function (root, { q }) {
  if (q && q !== S.q) { S.q = q; S.data = null; }
  const box = h('div'), res = h('div'), ask = h('div.ask');
  const use = (video, list) => { S.data = { video, m: mine(list) }; S.word = ''; S.kind = KINDS.map(k => k.id).sort((a, b) => (a === 'praise') - (b === 'praise') || 0).find(k => S.data.m.by[k].length) || 'other'; show(); };
  const load = v => { S.q = v; put(res); job(box, 'comments', { video: v, limit: S.limit, order: S.order }, r => use(r.video, r.comments)); };
  const drawAsk = () => {
    const area = h('textarea', { placeholder: 'Paste comments here, one per line', 'aria-label': 'Comments', rows: 7 });
    put(ask, seg([[false, 'From a video'], [true, 'Paste them in']], S.paste, v => { S.paste = v; drawAsk(); }, 'Source'), S.paste ? [area, h('div', btn('Sort comments', () => { const l = parsePasted(area.value); l.length && use({ title: 'your pasted comments' }, l); }, { class: 'primary' }))] : [!state.hasKey && needKey('Reading comments'), searchForm({ value: S.q, placeholder: 'YouTube video link', button: 'Read comments', onsubmit: load }),
      h('div.opts', h('label', 'Read', select([[100, '100'], [300, '300'], [500, '500'], [1000, '1,000']], S.limit, v => S.limit = +v), 'comments'), h('label', 'Order', select([['relevance', 'top first'], ['time', 'newest first']], S.order, v => S.order = v)), h('span', 'Uses 1 API unit per 100 comments.'))]);
  };
  const show = () => {
    const { video, m } = S.data, n = m.rows.length; if (!n) return put(res, empty('No comments found', 'Try a video with more discussion.'));
    const list = h('div');
    const draw = () => {
      const rows = (S.word ? m.rows.filter(r => r.text.toLowerCase().includes(S.word)) : m.by[S.kind]);
      put(list, S.word && h('div.row', h('span', `${plural(rows.length, 'comment')} with “${S.word}”`), btn('Clear', () => { S.word = ''; draw(); }, { class: 'tiny' })), rows.length ? h('ul.items', rows.slice(0, 80).map(r => h('li', h('div.grow', h('p', r.text), h('div.mute.small', [r.likes ? plural(r.likes, 'like') : '', r.replies ? plural(r.replies, 'reply', 'replies') : ''].filter(Boolean).join(', '))), btn('Save idea', () => saveTitle(ideaFrom(r.text), { notes: `From a comment on “${video.title}”: ${r.text}`, demand: r.likes > 50 ? 5 : r.likes > 10 ? 4 : 3 }), { icon: 'save', class: 'tiny' })))) : h('p.mute', { style: { padding: '20px 0' } }, 'None in this group.'));
    };
    const tabs = seg([...KINDS.map(k => [k.id, `${k.name} (${m.by[k.id].length})`]), ['other', `Other (${m.by.other.length})`]], S.kind, k => { S.kind = k; S.word = ''; draw(); }, 'Kind of comment');
    put(res, h('div.stack.l', video.id && h('div.row', h('img', { src: video.thumb, alt: '', style: { width: '128px', borderRadius: '8px' } }), h('div.grow', h('h2', video.title), h('p.mute', `${video.channel_title}. ${plural(n, 'comment')} read.`))),
      h('div.split', { style: { '--w': '330px' } }, h('div.stack', h('div.row', h('div.grow', tabs)), h('div.row', h('span.mute.small.grow', 'Most liked and replied to first. Sorted by word rules, so expect a few in the wrong group.'), promptBtn(() => prompts.comments(video.title, m)), exporter(`${video.title} comments`, [['kind', 'Group'], ['text', 'Comment'], ['likes', 'Likes'], ['replies', 'Replies'], ['published', 'Published']], () => m.rows)), list),
        h('div.stack.l', m.phrases.length > 0 && h('section.stack', h('h2', 'Said most'), h('div.row', { style: { gap: '6px' } }, m.phrases.map(p => btn(`${p.term} (${p.n})`, () => { S.word = p.term.split(' ')[0]; draw(); }, { class: 'chip' })))),
          m.moments.length > 0 && h('section.stack', h('h2', 'Moments people mention'), h('ul.items', m.moments.map(x => h('li', video.id && !video.thumb?.startsWith('data:') ? h('a.strong.tnum', { href: `${url({ id: video.id })}&t=${x.at}s`, target: '_blank', rel: 'noopener' }, dur(x.at)) : h('span.strong.tnum', dur(x.at)), h('div.grow.small', x.text.slice(0, 120), h('div.mute', plural(x.n, 'mention')))))), h('p.small.mute', 'Good places to cut a Short from.'))))));
    draw();
  };
  root.append(head('Comment miner', 'Sorts a video\'s comments into requests, questions and struggles, so viewers write your next idea.'), ask, box, res); drawAsk();
  if (S.data) show(); else if ((S.q && !S.paste) || state.sample) load(S.q || 's1v00sample');
}
