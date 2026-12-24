// Pieces the research tools share: video cards, the run-a-job panel, saving ideas, AI prompts.
import { h, put, btn, icon, num, mult, dur, ago, plural, url, toast, copy, busy, note, ext, seg, select, download, safeName, full, modal, confirmBox, field, dayKey } from './core.js';
import { state, run, post, setSample } from './api.js';
import { saveIdea, get, set } from './store.js';

export const kept = {};  // last inputs and results of each tool, so going back shows them again
export const go = (path, q) => { location.hash = '#/' + path + (q ? '?' + new URLSearchParams(q) : ''); };
export const remember = (kind, q, title) => set('recent', [{ kind, q, title, at: Date.now() }, ...get('recent', []).filter(r => !(r.kind === kind && r.q === q))].slice(0, 8));

export function saveFromVideo(v) {
  saveIdea({ title: `My take on: ${v.title}`, format: v.format || 'long', ref: { id: v.id, title: v.title, thumb: v.thumb?.startsWith('data:') ? v.thumb : `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`, channel: v.channel_title, outlier: v.outlier, format: v.format } });
  toast('Saved to your planner', 'Open planner', () => go('planner'));
}
export const saveTitle = (title, extra) => { saveIdea({ title, ...extra }); toast('Saved to your planner', 'Open planner', () => go('planner')); };

const CONF = { high: ['good', 'Solid'], medium: ['warn', 'Still early'], low: ['bad', 'Shaky'] };
const WHY = { early: 'under 7 days old, still collecting views', thin_baseline: 'fewer than 8 similar uploads to compare with', tiny_baseline: 'the channel usually gets under 500 views, so multiples swing a lot' };
export const confidence = v => { const [k, l] = CONF[v.confidence] || CONF.low; return h('span.chip', { class: k, title: v.flags?.length ? v.flags.map(f => WHY[f]).join('; ') : `Compared with ${v.baseline_n} similar uploads` }, l); };

export function videoCard(v, { channel = true, conf = true } = {}) {
  return h('article.vid',
    h('a.pic', { href: `#/video?q=${v.id}`, 'aria-label': `X-ray: ${v.title}` }, h('img', { src: v.thumb, alt: '', loading: 'lazy', width: 320, height: 180 }),
      v.outlier != null && h('span.x', { class: v.outlier >= 2 ? 'hot' : '', title: `${full(v.views)} views against a usual ${full(v.baseline_median)}` }, mult(v.outlier)), v.duration != null && h('span.len', dur(v.duration))),
    h('div', h('a.t', { href: url(v), target: '_blank', rel: 'noopener' }, v.title),
      h('div.m', channel && h('div', h('a', { href: `#/audit?q=${v.channel_id}` }, v.channel_title), v.channel_subs != null && `, ${num(v.channel_subs)} subs`), h('div', `${num(v.views)} views, ${ago(v.published)}`), v.baseline_median != null && h('div', `Usual here: ${num(v.baseline_median)}`))),
    h('div.acts', btn('Save idea', () => saveFromVideo(v), { icon: 'save', class: 'tiny' }), conf && v.confidence && v.confidence !== 'high' && confidence(v)));
}
export const thumbCell = v => h('div.t', h('img', { src: v.thumb, alt: '', loading: 'lazy' }), h('a', { href: url(v), target: '_blank', rel: 'noopener' }, v.title));

export const needKey = what => state.sample || state.hasKey ? null : note('warn', h('b', `${what} needs a free YouTube API key.`), ' It takes about two minutes and no card. ', h('a.link', { href: '#/settings' }, 'Add a key'), ' or ', btn('try it with sample data', () => setSample(true), { class: 'link' }), '.');

/** Runs a job inside `box`: progress first, then draw(result), or an error with a way forward. */
export async function job(box, kind, params, draw, { partial } = {}) {
  box.job?.abort(); const ctl = box.job = new AbortController(), b = busy();
  put(box, b);
  try {
    const r = await run(kind, params, { signal: ctl.signal, onprogress: (m, d, t, res) => { b.update(m, d, t); if (partial && res) partial(res); } });
    if (ctl.signal.aborted) return;
    put(box); draw(r); return r;
  } catch (e) {
    if (e.name === 'AbortError' || ctl.signal.aborted) return;
    const key = ['noKey', 'keyInvalid', 'accessNotConfigured', 'SERVICE_DISABLED'].includes(e.reason);
    put(box, note('bad', h('b', e.message), ' ', key ? h('a.link', { href: '#/settings' }, 'Open Settings') : btn('Try again', () => job(box, kind, params, draw, { partial }), { class: 'link' })));
  }
}

/** CSV and Excel buttons for any table. getRows is called on click, so filters and order apply. */
export function exporter(name, columns, getRows) {
  const go = async fmt => {
    const rows = getRows(); if (!rows.length) return toast('Nothing to export yet');
    const flat = rows.map(r => Object.fromEntries(columns.map(([k, , f]) => [k, f ? f(r) : r[k]]))), cols = columns.map(([k, l]) => [k, l]);
    if (state.server) {
      const r = await post('/api/export', { name, format: fmt, columns: cols, rows: flat }).catch(() => null);
      if (r?.ok) return download(safeName(name, fmt), await r.blob());
      if (fmt === 'xlsx') return toast('Couldn\'t make the Excel file. Try CSV.');
    }
    download(safeName(name, 'csv'), '\uFEFF' + [cols.map(c => c[1]), ...flat.map(r => cols.map(c => r[c[0]]))].map(r => r.map(x => { const s = x == null ? '' : String(x); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\r\n'), 'text/csv');
  };
  return [btn('CSV', () => go('csv'), { icon: 'down', class: 'tiny' }), state.server && btn('Excel', () => go('xlsx'), { icon: 'down', class: 'tiny' })];
}
export const VIDEO_COLS = [['outlier', 'Outlier ×', v => v.outlier == null ? null : +v.outlier.toFixed(2)], ['confidence', 'Confidence'], ['title', 'Title'], ['url', 'URL', url], ['format', 'Format'], ['channel_title', 'Channel'], ['channel_subs', 'Channel subs'], ['views', 'Views'], ['baseline_median', 'Channel usual views', v => v.baseline_median == null ? null : Math.round(v.baseline_median)], ['vph', 'Views/hour', v => v.vph == null ? null : Math.round(v.vph)], ['published', 'Published', v => (v.published || '').slice(0, 10)], ['duration', 'Duration (s)'], ['likes', 'Likes'], ['comments', 'Comments'], ['tags', 'Tags', v => (v.tags || []).join(', ')], ['id', 'Video ID']];

export const searchForm = ({ placeholder, value = '', label, button, onsubmit, id = 'q' }) => {
  const input = h('input', { id, type: 'text', placeholder, value, autocomplete: 'off', spellcheck: false, 'aria-label': label || placeholder });
  const f = h('form', { onsubmit: e => { e.preventDefault(); const v = input.value.trim(); if (v) onsubmit(v); else input.focus(); } }, input, h('button.primary', { type: 'submit' }, button));
  f.input = input; return f;
};
/** Which channel or video a pasted text points at. */
export const kindOf = t => /(?:v=|youtu\.be\/|\/shorts\/|\/live\/|\/embed\/)[\w-]{11}/.test(t) ? 'video' : /^@[\w.\-·]+$|youtube\.com\/(@|channel\/|c\/|user\/)|^UC[\w-]{22}$/.test(t.trim()) ? 'channel' : 'topic';

export const promptBtn = (text, label = 'Copy as AI prompt') => btn(label, () => copy(typeof text === 'function' ? text() : text, 'Prompt copied. Paste it into any AI chat.'), { icon: 'spark' });
const list = a => a.map(x => `- ${x}`).join('\n');
export const prompts = {
  outliers: (q, vs) => `You are helping a YouTube creator find video ideas. These videos on "${q}" did far better than their channels usually do:\n\n${list(vs.slice(0, 15).map(v => `"${v.title}" by ${v.channel_title}: ${full(v.views)} views, ${v.outlier.toFixed(1)}x that channel's usual`))}\n\n1. What do the topics, angles and titles have in common? Quote the titles you mean.\n2. Suggest 10 new ideas built on those patterns. For each give a title under 60 characters, the angle, and which video above it learns from. Don't copy any title.\n3. Say which 3 a small channel should make first, and why.`,
  titles: (t, kw) => `Write 15 YouTube titles for this video: ${t.join(' / ')}\n${kw ? `Work in "${kw}" where it reads naturally.\n` : ''}Rules: under 60 characters, plain words, one idea each, and nothing the video can't deliver. Mix questions, contrasts, personal tests and clear promises. Then pick the best 3 and describe a thumbnail for each that adds something the title doesn't say, with at most 3 words of text.`,
  comments: (v, m) => `These are real viewer comments on "${v}".\n\nRequests:\n${list(m.by.request.slice(0, 15).map(c => c.text))}\n\nQuestions:\n${list(m.by.question.slice(0, 20).map(c => c.text))}\n\nStruggles:\n${list(m.by.pain.slice(0, 15).map(c => c.text))}\n\nGroup them into themes. For each theme give how many comments mention it, one video idea that answers it, a title under 60 characters, and an opening line that uses the viewers' own words.`,
  script: (title, text) => `Here is my YouTube script${title ? ` for "${title}"` : ''}. Review it as a retention editor. Point to exact lines.\n1. Where would a viewer leave, and why?\n2. Which lines can be cut with nothing lost?\n3. Where does a question open, and how long until it's answered?\n4. Rewrite only the first 15 seconds, twice.\nKeep my voice and simple words.\n\n${text}`,
  audit: (ch, a, f) => `I'm studying the YouTube channel ${ch.title}. Facts from its last ${a.n} uploads:\n${list([`Usual views: ${full(a.medianViews)}`, `Uploads per week: ${a.perWeek?.toFixed(1)}`, ...f.map(x => `${x.title}. ${x.text}`), `Best videos: ${a.best.map(v => `"${v.title}" (${v.outlier.toFixed(1)}x)`).join(', ')}`, `Weakest: ${a.worst.map(v => `"${v.title}" (${v.outlier.toFixed(1)}x)`).join(', ')}`])}\n\nExplain what is working, what isn't, and give 8 specific video ideas that fit the pattern of the best ones. Say how confident you are in each point given the small sample.`,
  studio: rows => `These are my own YouTube videos with click-through rate (CTR) and average % viewed (APV), each compared with my channel's usual:\n${list(rows.slice(0, 25).map(r => `"${r.title}": CTR ${r.ctr}% (${r.dc >= 0 ? '+' : ''}${Math.round(r.dc * 100)}% vs usual), APV ${Math.round(r.avp)}% (${r.dr >= 0 ? '+' : ''}${Math.round(r.dr * 100)}%)`))}\n\nFor videos people watch but don't click, write 3 new titles and a thumbnail idea each. For videos people click but leave, say what the opening probably got wrong. Finish with what I should make more of.`,
};
