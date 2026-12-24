import { h, put, btn, seg, head, field, checks, icon, toast, copy } from '../core.js';
import { get, set } from '../store.js';
import { checkTitle, FORMULAS, fill, len } from '../lib/titles.js';
import { feed, neighbours, VIEWS } from '../mock.js';
import { saveTitle, promptBtn, prompts, kept } from '../cards.js';

const V = kept.titleView ||= { sel: 0, view: 'home', dark: false, g: 'Curiosity' };
export default async function (root, { topic }) {
  const S = get('titles', { topic: '', keyword: '', list: [''] });
  if (topic) { S.topic = topic; S.keyword = topic; }
  const save = () => set('titles', { ...S }), near = await neighbours();
  const rows = h('div.stack.s'), side = h('div.stack'), prev = h('div'), forms = h('div.formula');
  const pick = i => { V.sel = i; drawRows(); drawSide(); };
  const drawRows = () => { V.sel = Math.min(V.sel, S.list.length - 1); put(rows, S.list.map((t, i) => { const n = h('span.small.tnum', { style: { textAlign: 'right' } }), upd = () => { const l = len(input.value), c = checkTitle(input.value || ' ', S.keyword); n.textContent = l ? `${l} chars` : ''; n.className = `small tnum ${l > 70 ? 'bad' : l > 60 ? 'warn' : 'mute'}`; pass.textContent = l ? `${c.passed}/${c.total}` : '–'; pass.className = `chip ${!l ? '' : c.passed === c.total ? 'good' : c.passed >= c.total - 1 ? 'warn' : 'bad'}`; };
    const input = h('input', { value: t, placeholder: i ? 'Another version' : 'Your title', 'aria-label': `Title ${i + 1}`, style: { fontWeight: 600, fontSize: '16.5px', minHeight: '46px', borderColor: i === V.sel ? 'var(--key-text)' : '' }, onfocus: () => { if (V.sel !== i) { V.sel = i;[...rows.children].forEach((r, j) => r.querySelector('input').style.borderColor = j === i ? 'var(--key-text)' : ''); drawSide(); } }, oninput: () => { S.list[i] = input.value; upd(); drawSide(); save(); }, onkeydown: e => { if (e.key === 'Enter') addTitle(''); } }), pass = h('span.chip');
    const r = h('div.trow', pass, h('div', input), n, btn('', () => { saveTitle(input.value || 'Untitled'); }, { icon: 'save', class: 'ghost icon', 'aria-label': 'Save to planner', title: 'Save to planner' }), btn('', () => { S.list.splice(i, 1); if (!S.list.length) S.list.push(''); save(); pick(Math.max(0, V.sel - (i <= V.sel ? 1 : 0))); }, { icon: 'bin', class: 'ghost icon', 'aria-label': `Delete title ${i + 1}` })); upd(); return r; })); };
  const addTitle = t => { if (S.list.length >= 12) return toast('Twelve versions is plenty. Delete one first.'); const blank = S.list.findIndex(x => !x.trim()); if (t && blank >= 0) { S.list[blank] = t; V.sel = blank; } else { S.list.push(t); V.sel = S.list.length - 1; } save(); drawRows(); drawSide(); rows.children[V.sel].querySelector('input').focus(); };
  const drawSide = () => { const t = S.list[V.sel] || ''; put(side, h('h2', 'Checks'), t.trim() ? checks(checkTitle(t, S.keyword).checks) : h('p.mute', 'Type a title to check it.'), h('p.small.mute', 'These are rules of thumb, not a click prediction. To find out what your viewers click, run Test & compare in YouTube Studio.')); drawPrev(); };
  const drawPrev = () => put(prev, feed(V.view, [{ title: S.list[V.sel] || 'Your title', thumb: get('thumbs', [])[0]?.src || BLANK }], near, { dark: V.dark }));
  const drawForms = () => put(forms, FORMULAS.filter(f => f.g === V.g).map(f => { const t = fill(f.f, S.topic); return h('button', { type: 'button', onclick: () => addTitle(t) }, h('span', t.split(/(\[[^\]]+\])/).map(p => p[0] === '[' ? h('em', p) : p)), icon('plus')); }));
  root.append(head('Title lab', 'Write several versions, check each one, and see it where viewers will.', promptBtn(() => prompts.titles(S.list.filter(Boolean).length ? S.list.filter(Boolean) : [S.topic], S.keyword)), btn('Copy all', () => copy(S.list.filter(Boolean).join('\n')), { icon: 'copy' })),
    h('div.split', h('div.stack.l', h('section.stack', rows, h('div', btn('Add a version', () => addTitle(''), { icon: 'plus' }))),
      h('section.stack', h('div.row', h('h2.grow', 'In the feed'), seg(VIEWS, V.view, v => { V.view = v; drawPrev(); }, 'Place'), seg([[false, 'Light'], [true, 'Dark']], V.dark, v => { V.dark = v; drawPrev(); }, 'Theme')), h('div', { style: { overflowX: 'auto' } }, prev)),
      h('section.stack', h('h2', 'Title patterns'), h('div.cols', { style: { '--min': '220px', '--gap': '14px' } }, field('Topic', h('input', { value: S.topic, placeholder: 'stargazing', oninput: e => { S.topic = e.target.value; save(); drawForms(); } }), 'Works best with an activity, like “stargazing”'), field('Search keyword (optional)', h('input', { value: S.keyword, placeholder: 'telescope for beginners', oninput: e => { S.keyword = e.target.value; save(); drawRows(); drawSide(); } }))), seg([...new Set(FORMULAS.map(f => f.g))].map(g => [g, g]), V.g, g => { V.g = g; drawForms(); }, 'Pattern'), forms, h('p.small.mute', 'Select one to add it above, then replace the parts in [brackets].'))),
      h('div.panel', { style: { position: 'sticky', top: '20px' } }, side)));
  drawRows(); drawSide(); drawForms();
  if (topic) save();
}
export const BLANK = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><rect width="640" height="360" fill="#00c853"/><path d="M60 130V60h90M490 60h90v70M580 230v70h-90M150 300H60v-70" fill="none" stroke="#04140b" stroke-width="12"/><text x="320" y="200" font-family="Arial,sans-serif" font-weight="700" font-size="44" text-anchor="middle" fill="#04140b">Your thumbnail</text></svg>');
