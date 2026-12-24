import { h, put, btn, seg, head, field, copy, icon } from '../core.js';
import { get, set } from '../store.js';
import { HOOKS_LIB, fill } from '../lib/titles.js';
import { kept, saveTitle, promptBtn } from '../cards.js';
const V = kept.hooks ||= { g: 'All', topic: '' };
export default function (root) {
  V.topic ||= get('titles', {}).topic || ''; const out = h('div');
  const rows = () => HOOKS_LIB.filter(x => V.g === 'All' || x.g === V.g);
  const draw = () => put(out, h('div.cols', { style: { '--min': '330px', '--gap': '0 40px' } }, rows().map(x => { const t = fill(x.t, V.topic || 'your topic'); return h('div', { style: { borderTop: '1px solid var(--line)', padding: '18px 0', display: 'grid', gap: '8px' } }, h('p', { style: { fontSize: '19px', lineHeight: 1.35, fontWeight: 600 } }, t.split(/(\[[^\]]+\])/).map(p => p[0] === '[' ? h('em', { style: { fontStyle: 'normal', color: 'var(--key-text)' } }, p) : p)), h('p.mute.small', x.why), h('div.row', btn('Copy', () => copy(t), { icon: 'copy', class: 'tiny' }), btn('Save idea', () => saveTitle(`${V.topic || 'New video'}: hook idea`, { notes: `Opening line: ${t}` }), { icon: 'save', class: 'tiny ghost' }), h('span.mute.small', x.g))); })));
  root.append(head('Hook library', 'The first lines decide who stays. Each one here says why it works, so you can write your own.', promptBtn(() => `Write 10 opening lines for a YouTube video about ${V.topic || '[topic]'}. Each must be under 20 words, sound spoken, and open a question the video then answers. Use a different approach for each: a question, starting mid-action, showing the result first, challenging a belief, naming the viewer, raising the stakes. After each line say in one sentence what the next 10 seconds must show so the viewer doesn't feel tricked.`)),
    h('div.ask', field('Your topic', h('input', { value: V.topic, placeholder: 'learning guitar', oninput: e => { V.topic = e.target.value; draw(); } })), seg(['All', ...new Set(HOOKS_LIB.map(x => x.g))].map(g => [g, g]), V.g, g => { V.g = g; draw(); }, 'Kind')), out,
    h('div.finds', { style: { marginTop: '34px' } }, [['Match the title', 'The viewer clicked for one thing. Show it, or prove it\'s coming, before anything else.'], ['Cut the greeting', 'Your name, the channel and “welcome back” can wait. So can asking for a subscribe.'], ['Say it out loud', 'If you run out of breath or trip on a word, it\'s too long.'], ['Open one question at a time', 'Answer it before you open a bigger one. Too many at once feels like stalling.']].map(([t, p]) => h('div', { style: { '--c': 'var(--key)' } }, h('h3', t), h('p', p)))));
  draw();
}
