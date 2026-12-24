import { h, put, icon, btn, mult, num, date, fromKey, dayKey, ago, plural } from '../core.js';
import { state, run, setSample } from '../api.js';
import { get, STAGES } from '../store.js';
import { go, kindOf, videoCard } from '../cards.js';
import { TOOLS, GROUPS } from '../registry.js';

export default function (root) {
  const input = h('input', { type: 'text', id: 'go', placeholder: 'A topic, channel or video link', 'aria-label': 'Topic, channel or video link', autocomplete: 'off', spellcheck: false });
  const start = e => { e.preventDefault(); const q = input.value.trim(); if (!q) return input.focus(); const k = kindOf(q); go(k === 'video' ? 'video' : k === 'channel' ? 'audit' : state.sample || state.hasKey ? 'outliers' : 'keywords', { q }); };
  const ideas = get('ideas', []), watch = get('watch', []), today = dayKey();
  const hits = watch.flatMap(w => w.hits || []).sort((a, b) => b.outlier - a.outlier), strip = h('div'), frame = h('div');
  const next = ideas.filter(i => i.due && i.stage !== 'done').sort((a, b) => a.due.localeCompare(b.due)).slice(0, 5);

  const showHits = vs => {
    const top = vs[0];
    put(frame, top && h('a.frame', { href: `#/video?q=${top.id}` }, h('img', { src: top.thumb, alt: '' }), h('div.cap', h('b', mult(top.outlier)), h('span', `${top.title}. ${num(top.views)} views where ${top.channel_title} usually gets ${num(top.baseline_median)}.`))));
    if (vs.length > 1) put(strip, h('section.stack', h('div.row', h('h2.grow', 'Breaking out now'), h('a.btn.tiny', { href: '#/watchlist' }, 'Open watchlist')), h('div.vids', vs.slice(1, 5).map(v => videoCard(v)))));
  };
  const nokey = !state.sample && !state.hasKey;
  root.append(h('div.stack.l', { style: { gap: '40px' } },
    h('section.screen', h('div', h('h1', 'What are you making next?'), h('form', { onsubmit: start }, input, h('button', { type: 'submit' }, 'Look it up')),
      h('p', nokey ? ['Channel links and keyword ideas work right away. For topic searches, ', h('a.link', { href: '#/settings' }, 'add a free API key'), ' or ', btn('try sample data', () => setSample(true), { class: 'link' }), '.'] : 'Paste a link to study it, or type a topic to see what\'s working.')), frame),
    strip,
    next.length > 0 && h('section.stack', h('div.row', h('h2.grow', 'Coming up'), h('a.btn.tiny', { href: '#/planner' }, 'Open planner')), h('div.tbl', h('table', h('tbody', next.map(i => { const d = Math.round((fromKey(i.due) - fromKey(today)) / 86400000); return h('tr', h('td', h('a.strong', { href: `#/planner?id=${i.id}`, style: { textDecoration: 'none' } }, i.title)), h('td', h('span.chip', STAGES.find(s => s[0] === i.stage)[1])), h('td.n', { class: d < 0 ? 'bad' : d <= 2 ? 'warn' : '' }, d < 0 ? `${plural(-d, 'day')} late` : d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `In ${d} days`)); }))))),
    h('section.map', GROUPS.map(g => h('div', h('h3', g.name), TOOLS.filter(t => t.group === g.id).map(t => h('a', { href: '#/' + t.id }, icon(t.icon), h('b', t.name), h('span', t.text))))))));
  if (hits.length) showHits(hits);
  else if (state.sample) import('./watchlist.js').then(m => m.refresh(watch).then(r => showHits(r.hits)));
  else put(frame, h('div.frame', h('div.cap', { style: { margin: 0, borderRadius: '4px', padding: '26px 22px', fontSize: '16px' } }, h('span', watch.length ? 'Nothing is breaking out on your watchlist yet. Refresh it to check again.' : 'Add channels to your watchlist and their breakout videos show up here.'))));
}
