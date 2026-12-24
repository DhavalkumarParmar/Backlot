// Copies of the places viewers meet a video, to preview titles and thumbnails among neighbours.
import { h, num, ago, dur } from './core.js';
import { kept } from './cards.js';
export const VIEWS = [['home', 'Home'], ['phone', 'Phone'], ['search', 'Search'], ['side', 'Suggested'], ['tv', 'TV']];
let sample;
/** Real results from your last Outliers search when there are any, otherwise invented videos. */
export async function neighbours() {
  if (kept.outliers?.rows?.length >= 5) return kept.outliers.rows.filter(v => v.format === 'long').slice(0, 12);
  sample ||= (await import('./demo.js')).run('outliers', { duration: 'long' }).videos;
  return [0, 47, 70, 27, 92, 5, 75, 51, 12, 96].map(i => sample[i % sample.length]);
}
export function feed(view, mine, others, { dark = false, filter = '' } = {}) {
  const spots = { home: [1, 4], phone: [1], search: [1], side: [2], tv: [1] }[view], size = { home: 6, phone: 3, search: 4, side: 6, tv: 4 }[view], items = []; let o = 0, m = 0;
  for (let i = 0; i < Math.max(size, mine.length + 1) && items.length < size; i++) items.push((mine.length > 1 && view !== 'tv' ? i % 2 === 1 : spots.includes(i)) && m < mine.length ? { ...mine[m++], you: true } : others[o++ % others.length]);
  const pic = v => h('div.mp', { 'data-len': dur(v.duration ?? 624), style: { filter } }, h('img', { src: v.thumb, alt: '' })), meta = v => `${num(v.views ?? 0)} views • ${v.published ? ago(v.published) : '2 hours ago'}`, chan = v => v.channel_title || 'Your channel';
  const it = v => view === 'search' || view === 'side' ? h('div.it', { class: v.you ? 'you' : '' }, pic(v), h('div', h('div.mt', v.title), view === 'search' ? [h('div.mm', { style: { margin: '4px 0 10px' } }, v.you ? '1.2K views • 2 hours ago' : meta(v)), h('div.mm', chan(v))] : [h('div.mm', chan(v)), h('div.mm', v.you ? '1.2K views • 2 hours ago' : meta(v))]))
    : view === 'tv' ? h('div.it', { class: v.you ? 'you' : '' }, pic(v), h('div.mt', v.title), h('div.mm', chan(v)))
    : h('div.it', { class: v.you ? 'you' : '' }, pic(v), h('div.bt', h('div.av'), h('div', h('div.mt', v.title), h('div.mm', view === 'phone' ? `${chan(v)} • ${v.you ? '1.2K views • 2 hours ago' : meta(v)}` : [h('div', chan(v)), h('div', v.you ? '1.2K views • 2 hours ago' : meta(v))]))));
  return h('div.mock', { class: `m-${view} ${dark || view === 'tv' ? 'dk' : ''}` }, items.map(it));
}
