import { h, put, btn, seg, select, head, field, checks, say, dur, toast, download, safeName, uid, icon, stat, full, debounce, plural, confirmBox, modal, copy } from '../core.js';
import { state } from '../api.js';
import { get, set } from '../store.js';
import { parseScript, reviewScript, stripCues, TEMPLATES } from '../lib/script.js';
import { kept, promptBtn, prompts, go } from '../cards.js';

const K = kept.script ||= { id: null };
export default function (root, { id, title }) {
  if (id) K.id = id;
  if (title) { const had = get('scripts', []).find(s => s.title === title); K.id = had ? had.id : create(title, 'explainer').id; }
  let S = get('scripts', []).find(s => s.id === K.id) || get('scripts', [])[0]; if (S) K.id = S.id;
  const save = debounce(() => { S.updated = Date.now(); set('scripts', [S, ...get('scripts', []).filter(x => x.id !== S.id)]); }, 300);
  function create(t, tpl) { const T = TEMPLATES[tpl], s = { id: uid(), title: t || 'Untitled script', text: T.text, format: T.format, wpm: T.format === 'short' ? 165 : 150, updated: Date.now() }; set('scripts', [s, ...get('scripts', [])]); return s; }
  const again = () => { put(root); return draw(); };
  const openNew = () => { const t = h('input', { placeholder: 'Working title' }); const d = modal('New script', h('div.stack', field('Title', t), h('b.small', 'Start from'), h('div.cols', { style: { '--min': '150px', '--gap': '8px' } }, Object.entries(TEMPLATES).map(([k, T]) => btn(T.name, () => { S = create(t.value.trim(), k); K.id = S.id; d.close(); again(); }))))); };
  const draw = () => {
    if (!S) { root.append(head('Script studio', 'Write it, time it, fix the slow parts, then read it from the teleprompter.'), h('div.cols', { style: { '--min': '230px' } }, Object.entries(TEMPLATES).map(([k, T]) => h('button', { type: 'button', style: { display: 'grid', justifyItems: 'start', textAlign: 'left', padding: '18px', whiteSpace: 'normal', gap: '6px' }, onclick: () => { S = create('', k); K.id = S.id; again(); } }, h('h3', T.name), h('span.mute.small', { style: { fontWeight: 400 } }, parseScript(T.text).map(s => s.name).join(', ')))))); return; }
    const ta = h('textarea.paper', { value: S.text, spellcheck: true, 'aria-label': 'Script', oninput: () => { S.text = ta.value; save(); later(); } }), side = h('div.stack'), beats = h('div.beats'), line = h('span.mute.small');
    const review = () => {
      const r = reviewScript(S.text, S.wpm, S.format); line.textContent = `${full(r.words)} words, ${say(r.secs)} at ${S.wpm} words a minute`;
      const mx = Math.max(...r.sections.map(s => s.secs), 1);
      put(beats, r.sections.map(s => h('button', { type: 'button', title: `${s.name}: ${say(s.secs)}, starts at ${dur(s.at)}`, style: { flexGrow: Math.max(s.secs, mx * 0.06), background: `color-mix(in oklab,var(--key) ${15 + 45 * s.secs / mx | 0}%,var(--panel))` }, onclick: () => { ta.focus(); ta.setSelectionRange(s.start, s.start); const at = S.text.slice(0, s.start).split('\n').length, tot = S.text.split('\n').length; ta.scrollTop = ta.scrollHeight * at / tot - 60; } }, s.name)));
      put(side, h('div.row', { style: { gap: '26px' } }, stat('Runtime', dur(r.secs)), stat('Checks passed', `${r.checks.filter(c => c.ok).length}/${r.checks.length || 6}`)), r.checks.length ? checks(r.checks) : h('p.mute', 'Start writing to see checks.'), h('details', h('summary.strong', 'Section times'), h('ul.items', { style: { marginTop: '6px' } }, r.sections.map(s => h('li', { style: { padding: '6px 0' } }, h('span.tnum.mute', { style: { width: '42px' } }, dur(s.at)), h('span.grow', s.name), h('span.tnum', say(s.secs))))), btn('Copy as chapters', () => copy(r.sections.map((s, i) => `${dur(i ? s.at : 0)} ${s.name}`).join('\n'), 'Chapters copied. Check the times against your final edit.'), { class: 'tiny', icon: 'copy' })));
    }, later = debounce(review, 220);
    const insert = t => { ta.setRangeText(t, ta.selectionStart, ta.selectionEnd, 'end'); ta.focus(); ta.dispatchEvent(new Event('input')); };
    root.append(head('Script studio', 'Write it, time it, fix the slow parts, then read it from the teleprompter.', btn('New script', openNew, { icon: 'plus' }), btn('Teleprompter', () => prompter(S), { icon: 'play', class: 'primary' })),
      h('div.split', { style: { '--w': '350px' } }, h('div.stack', h('div.row', get('scripts', []).length > 1 && select(get('scripts', []).map(s => [s.id, s.title.slice(0, 60)]), S.id, v => { S = get('scripts', []).find(s => s.id === v); K.id = v; again(); }, { 'aria-label': 'Open script', style: { maxWidth: '260px' } }), h('div.grow', { style: { flexBasis: '240px' } }, h('input', { value: S.title, 'aria-label': 'Title', style: { fontWeight: 650, fontSize: '17px' }, oninput: e => { S.title = e.target.value; save(); } }))),
        beats, h('div.row', btn('Section', () => insert('\n\n# New section\n'), { icon: 'plus', class: 'tiny' }), btn('Visual cue', () => insert('\n[what we see]\n'), { icon: 'eye', class: 'tiny' }), h('a.btn.tiny', { href: '#/hooks' }, icon('bolt'), 'Hooks'), h('span.grow'), line), ta,
        h('div.row', h('label.c.small', 'Pace', h('input', { type: 'range', min: 110, max: 200, step: 5, value: S.wpm, style: { width: '120px' }, oninput: e => { S.wpm = +e.target.value; save(); review(); } })), seg([['long', 'Long video'], ['short', 'Short']], S.format, v => { S.format = v; save(); review(); }, 'Format'), h('span.grow'), promptBtn(() => prompts.script(S.title, S.text)), btn('Save text', () => download(safeName(S.title, 'txt'), S.text), { icon: 'down', class: 'tiny' }), btn('Shot list', () => shots(S), { icon: 'list', class: 'tiny' }), btn('', async () => { if (await confirmBox('Delete this script?', `“${S.title}” will be gone for good.`)) { set('scripts', get('scripts', []).filter(x => x.id !== S.id)); S = get('scripts', [])[0]; K.id = S?.id; again(); } }, { icon: 'bin', class: 'ghost icon tiny', 'aria-label': 'Delete script' }))),
        h('div.panel', { style: { position: 'sticky', top: '20px' } }, side)));
    review();
  };
  draw();
}
/** What to film: every visual cue with the words said over it. */
function shots(S) {
  const rows = []; for (const s of parseScript(S.text, S.wpm)) { let said = ''; for (const p of s.raw.split(/(\[[^\]]+\])/)) { if (/^\[/.test(p)) { rows.push([s.name, p.slice(1, -1), said.trim()]); said = ''; } else said = p.replace(/\s+/g, ' '); } }
  if (!rows.length) return toast('Add [visual cues] in brackets first');
  modal(`Shot list: ${plural(rows.length, 'shot')}`, h('div.stack', h('div.tbl', h('table', h('thead', h('tr', h('th', 'Section'), h('th', 'Shot'), h('th', 'Words before it'))), h('tbody', rows.map(r => h('tr', h('td.nowrap', r[0]), h('td.strong', r[1]), h('td.small.mute', r[2].slice(-110))))))), h('div', btn('Save as CSV', () => download(safeName(S.title + ' shots', 'csv'), '\uFEFF' + [['Section', 'Shot', 'Words before it', 'Done'], ...rows.map(r => [...r, ''])].map(r => r.map(c => `"${c.replace(/"/g, '""')}"`).join(',')).join('\r\n'), 'text/csv'), { icon: 'down' }))));
}
function prompter(S) {
  const P = kept.prompter ||= { size: Math.min(64, Math.max(34, innerWidth / 18 | 0)), speed: S.wpm, flip: false, cues: true }; let on = false, last, pos = 0, raf;
  const body = () => S.text.split('\n').map(l => /^#{1,3}\s/.test(l) ? h('h2', l.replace(/^#+\s*/, '')) : [l.split(/(\[[^\]]+\])/).map(p => /^\[/.test(p) ? (P.cues ? h('i', p) : '') : p), '\n']);
  const box = h('div.txt', { style: { '--fs': P.size + 'px' } }), left = h('span.tnum');
  const words = () => (stripCues(S.text).match(/\S+/g) || []).length, rate = () => (box.scrollHeight - innerHeight * 1.22) / Math.max(5, words() / P.speed * 60);
  const play = btn('Start', () => toggle(), { class: 'primary' });
  const toggle = () => { on = !on; play.lastChild.textContent = on ? 'Pause' : 'Start'; last = performance.now(); pos = box.scrollTop; if (on) raf = requestAnimationFrame(step); };
  const step = t => { if (!on) return; pos += rate() * (t - last) / 1000; last = t; box.scrollTop = pos; left.textContent = dur(Math.max(0, (box.scrollHeight - innerHeight * 1.22 - pos) / rate())) + ' left'; if (pos >= box.scrollHeight - innerHeight) return toggle(); raf = requestAnimationFrame(step); };
  const R = (label, k, a, b, fn) => h('label', label, h('input', { type: 'range', min: a, max: b, value: P[k], oninput: e => { P[k] = +e.target.value; fn?.(); } }));
  const el = h('div.prompter', { role: 'dialog', 'aria-label': 'Teleprompter', class: P.flip ? 'flip' : '' }, box, h('div.eye'), h('div.ctl', play, left, R('Speed', 'speed', 70, 240), R('Size', 'size', 24, 120, () => box.style.setProperty('--fs', P.size + 'px')), btn('Mirror', () => { P.flip = !P.flip; el.classList.toggle('flip', P.flip); }), btn('Cues', () => { P.cues = !P.cues; put(box, body()); }), btn('Restart', () => { box.scrollTop = pos = 0; }), btn('Close', () => close())));
  const key = e => { if (e.key === 'Escape') close(); else if (e.key === ' ') { e.preventDefault(); toggle(); } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); P.speed = Math.max(70, Math.min(240, P.speed + (e.key === 'ArrowUp' ? 5 : -5))); el.querySelector('input').value = P.speed; } };
  const close = () => { on = false; cancelAnimationFrame(raf); removeEventListener('keydown', key, true); removeEventListener('hashchange', close); el.remove(); document.exitFullscreen?.().catch(() => { }); lock?.release?.(); }; let lock;
  box.addEventListener('wheel', () => { pos = box.scrollTop; }, { passive: true }); box.addEventListener('touchmove', () => { pos = box.scrollTop; }, { passive: true });
  put(box, body()); document.body.append(el); addEventListener('keydown', key, true); addEventListener('hashchange', close); el.requestFullscreen?.().catch(() => { }); navigator.wakeLock?.request('screen').then(l => lock = l).catch(() => { }); play.focus();
}
