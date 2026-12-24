import { h, put, btn, select, head, num, full, table, empty, plural, toast, copy, field, seg, busy, note } from '../core.js';
import { state, REGIONS, LANGS } from '../api.js';
import { kept, job, needKey, exporter, searchForm, saveTitle, go, videoCard, remember } from '../cards.js';

const S = kept.keywords ||= { q: '', ideas: null, scored: {}, pick: new Set(), show: 'all', filter: '' };
const QUESTION = /^(how|why|what|when|where|which|who|is|are|can|does|do|should|kya|kaise|kyu)\b|\bvs\b/i;
const scoreChip = (n, flip) => { const g = flip ? 100 - n : n; return h('span.chip.tnum', { class: g >= 60 ? 'good' : g >= 40 ? 'warn' : 'bad' }, n); };

export default function (root, { q }) {
  if (q && q !== S.q) { S.q = q; S.ideas = null; S.scored = {}; S.pick.clear(); }
  if (state.sample) S.q ||= 'telescope';
  const box = h('div'), jobBox = h('div'), res = h('div'), more = h('div');
  const search = v => { S.q = v; S.ideas = null; S.scored = {}; S.pick.clear(); put(res); put(more);
    job(box, 'ideas', { seed: v, region: S.region, language: S.lang }, r => { S.ideas = r.ideas; if (state.sample) for (const k of r.ideas.slice(0, 8)) S.pick.add(k.keyword); show(); if (state.sample) scoreIt(); }); };
  const scoreIt = () => {
    const list = [...S.pick].slice(0, 10); if (!list.length) return;
    const take = r => { for (const a of r.analyses || []) S.scored[a.keyword] = a; };
    job(jobBox, 'analyze', { keywords: list, region: S.region, language: S.lang }, r => { take(r); S.pick.clear(); S.sort = 'opportunity'; show(); }, { partial: take });
  };
  const show = () => {
    if (!S.ideas.length) return put(res, empty('No suggestions for that', 'Try a shorter or more common phrase, or another region or language.'));
    const row = i => ({ ...i, ...(S.scored[i.keyword] || {}), keyword: i.keyword });
    const rows = S.ideas.map(row).filter(r => (S.show === 'all' || (S.show === 'q' ? QUESTION.test(r.keyword) : r.words >= 4)) && r.keyword.includes(S.filter.toLowerCase()));
    const go_ = btn(`Score ${S.pick.size ? plural(S.pick.size, 'keyword') : 'keywords'}`, scoreIt, { class: 'primary', disabled: !S.pick.size || !(state.hasKey || state.sample) });
    const upd = () => { go_.lastChild.textContent = `Score ${S.pick.size ? plural(S.pick.size, 'keyword') : 'keywords'}`; go_.disabled = !S.pick.size || !(state.hasKey || state.sample); };
    const t = table(rows, [
      { label: '', cell: r => h('input', { type: 'checkbox', checked: S.pick.has(r.keyword), 'aria-label': `Pick ${r.keyword}`, onchange: e => { if (e.target.checked && S.pick.size >= 10) { e.target.checked = false; return toast('You can score up to 10 at a time'); } e.target.checked ? S.pick.add(r.keyword) : S.pick.delete(r.keyword); upd(); } }) },
      { k: 'keyword', label: 'Keyword', cell: r => r.videos ? btn(r.keyword, () => detail(r), { class: 'link' }) : r.keyword },
      { k: 'popularity', label: 'Popularity', n: true, cell: r => h('span.row', { style: { justifyContent: 'end', flexWrap: 'nowrap' } }, h('span', { style: { width: '64px', height: '6px', borderRadius: '4px', background: `linear-gradient(90deg,var(--key) ${r.popularity}%,var(--line) 0)` } }), r.popularity) },
      { k: 'opportunity', label: 'Opportunity', n: true, cell: r => r.opportunity == null ? h('span.mute', '–') : scoreChip(r.opportunity) }, { k: 'demand', label: 'Demand', n: true, cell: r => r.demand == null ? h('span.mute', '–') : scoreChip(r.demand) }, { k: 'competition', label: 'Competition', n: true, cell: r => r.competition == null ? h('span.mute', '–') : scoreChip(r.competition, true) },
      { k: 'vpd', label: 'Views a day', n: true, get: r => r.inputs?.median_views_per_day_top20, cell: r => r.inputs ? num(r.inputs.median_views_per_day_top20) : h('span.mute', '–') },
      { label: '', cell: r => h('span.row', { style: { flexWrap: 'nowrap', justifyContent: 'end' } }, btn('Titles', () => go('titles', { topic: r.keyword }), { class: 'tiny ghost' }), btn('Save', () => saveTitle(r.keyword, { notes: r.opportunity != null ? `Keyword. Opportunity ${r.opportunity}, demand ${r.demand}, competition ${r.competition}.` : 'Keyword idea.' }), { class: 'tiny ghost', icon: 'save' })) },
    ], { sort: S.sort || 'popularity', label: 'Keyword ideas' });
    put(res, h('div.stack', h('div.row', seg([['all', 'All'], ['q', 'Questions'], ['long', '4+ words']], S.show, v => { S.show = v; show(); }), h('input', { type: 'search', placeholder: 'Filter', value: S.filter, 'aria-label': 'Filter keywords', style: { width: '150px' }, onchange: e => { S.filter = e.target.value; show(); } }), h('span.mute', plural(rows.length, 'idea')), h('span.grow'),
      btn('Copy all', () => copy(t.rows.map(r => r.keyword).join('\n')), { icon: 'copy', class: 'tiny' }), exporter(`${S.q} keywords`, [['keyword', 'Keyword'], ['popularity', 'Popularity hint'], ['opportunity', 'Opportunity'], ['demand', 'Demand'], ['competition', 'Competition'], ['vpd', 'Views/day (top 20, middle)', r => r.inputs?.median_views_per_day_top20], ['subs', 'Channel subs (top 20, middle)', r => r.inputs?.median_subs_top20], ['small', 'Small channels with 10K+ views (top 20)', r => r.inputs?.small_channels_with_10k_views_in_top20]], () => t.rows), go_), jobBox, t,
      h('p.small.mute', { style: { maxWidth: '80ch' } }, 'Popularity shows how high and how often YouTube suggests the phrase. YouTube doesn\'t publish search volume, so treat it as a hint. Opportunity weighs the views top results earn each day against how big and busy their channels are. Each score uses 1 of your 100 daily searches.')));
  };
  const detail = r => {
    put(more, h('section.stack', { style: { marginTop: '30px' } }, h('h2', `Who ranks for “${r.keyword}”`), h('p.mute', `The middle top-20 result gets ${num(r.inputs.median_views_per_day_top20)} views a day, from a channel with ${num(r.inputs.median_subs_top20)} subscribers. ${plural(r.inputs.small_channels_with_10k_views_in_top20, 'small channel')} (under 100K) reached 10K+ views.`), h('div.vids', r.videos.slice(0, 8).map(v => videoCard(v, { conf: false })))));
    more.scrollIntoView({ behavior: 'smooth' });
  };
  root.append(head('Keywords', 'What people type into YouTube, and which phrases have more demand than competition.'),
    h('div.ask', searchForm({ value: S.q, placeholder: 'A topic, like “telescope”', button: 'Find ideas', onsubmit: search }), h('div.opts', h('label', 'Region', select(REGIONS, S.region || state.settings.region, v => S.region = v)), h('label', 'Language', select(LANGS, S.lang || state.settings.language, v => S.lang = v)), h('span', 'Ideas are free and need no key.')), !state.hasKey && needKey('Scoring keywords')), box, res, more);
  if (S.ideas) show(); else if (S.q) search(S.q);
}
