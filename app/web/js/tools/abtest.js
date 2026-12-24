import { h, put, btn, head, field, pc, full, stat, note, seg } from '../core.js';
import { abTest, needed } from '../lib/money.js';
import { kept } from '../cards.js';
const S = kept.ab ||= { a: { imp: 24800, ctr: 4.6 }, b: { imp: 25600, ctr: 5.3 }, base: 5, lift: 15 };
export default function (root) {
  const out = h('div'), plan = h('div');
  const n = (o, k, step = 1) => h('input', { type: 'number', min: 0, step, value: o[k], oninput: e => { o[k] = +e.target.value; draw(); } });
  const draw = () => {
    const A = { imp: S.a.imp, clicks: S.a.imp * S.a.ctr / 100 }, B = { imp: S.b.imp, clicks: S.b.imp * S.b.ctr / 100 };
    if (!(A.imp >= 100 && B.imp >= 100 && A.clicks > 0 && B.clicks > 0 && S.a.ctr <= 100 && S.b.ctr <= 100)) put(out, note('info', 'Enter at least 100 impressions and a click-through rate for both.'));
    else { const r = abTest(A, B), sure = r.p < 0.05, win = r.diff > 0 ? 'B' : 'A', p = Math.max(r.bBetter, 1 - r.bBetter) * 100, lim = Math.max(Math.abs(r.lo), Math.abs(r.hi)) * 1.15, x = v => 50 + v / lim * 50;
      put(out, h('div.stack', h('h2', { style: { fontSize: '30px' } }, sure ? `Version ${win} is better` : 'Too close to call'), h('p', { style: { fontSize: '16.5px', maxWidth: '62ch' } }, sure ? `${win} gets ${pc(Math.abs(r.diff) / Math.min(r.pa, r.pb) * 100)} more clicks from the same impressions. A gap this big would be rare if both were equal.` : `${win} is ahead, but a gap this small often happens by luck. Let it run longer, or test a bolder change.`),
        h('div.stats', stat(`Chance ${win} is really better`, p > 99.9 ? 'Over 99.9%' : pc(p, p > 99 ? 1 : 0)), stat('Extra clicks per 10,000 shown', full(Math.abs(r.diff) * 10000), `for ${win}`)),
        h('div', h('p.small.mute', { style: { marginBottom: '8px' } }, 'Likely range of the difference (B minus A), in percentage points'), h('div', { style: { position: 'relative', height: '46px' } }, h('div', { style: { position: 'absolute', left: 0, right: 0, top: '14px', height: '1px', background: 'var(--line2)' } }), h('div', { style: { position: 'absolute', left: '50%', top: '2px', height: '24px', borderLeft: '1.5px dashed var(--mute)' } }), h('div', { style: { position: 'absolute', left: x(r.lo) + '%', width: x(r.hi) - x(r.lo) + '%', top: '8px', height: '13px', borderRadius: '4px', background: sure ? 'var(--key)' : 'var(--line2)' } }), h('span.small.tnum', { style: { position: 'absolute', left: x(r.lo) + '%', top: '26px', transform: 'translateX(-50%)' } }, '+'.repeat(r.lo > 0) + (r.lo * 100).toFixed(2)), h('span.small.tnum', { style: { position: 'absolute', left: x(r.hi) + '%', top: '26px', transform: 'translateX(-50%)' } }, '+'.repeat(r.hi > 0) + (r.hi * 100).toFixed(2)))))); }
    const N = S.base > 0 && S.lift > 0 ? needed(S.base, S.lift) : null; put(plan, N && h('p', { style: { fontSize: '16.5px' } }, 'Each version needs about ', h('b', `${full(N)} impressions`), ` to show a ${S.lift}% improvement reliably.`));
  };
  const box = (k, l) => h('fieldset.panel', { style: { border: 0, margin: 0, display: 'grid', gap: '12px' } }, h('legend', { style: { float: 'left', font: '700 18px var(--head)', padding: 0 } }, l), field('Impressions', n(S[k], 'imp')), field('Click-through rate (%)', n(S[k], 'ctr', 0.1)));
  root.append(head('A/B calculator', 'Swapped a title or thumbnail? Check whether the change is real or luck.'), h('div.split', { style: { '--w': '380px' } }, h('div.stack.l', h('div.cols', { style: { '--min': '210px', '--gap': '14px' } }, box('a', 'Version A'), box('b', 'Version B')), out),
    h('div.stack', h('div.panel.stack', h('h3', 'Plan a test'), h('div.cols', { style: { '--min': '130px', '--gap': '12px' } }, field('Click-through now (%)', n(S, 'base', 0.1)), field('Improvement to spot (%)', n(S, 'lift'))), plan), note('info', h('b', 'Test & compare is better when you have it. '), 'YouTube Studio shows versions to viewers at the same time and picks by watch time. If you swap by hand, the two periods had different viewers, so compare similar days and treat a small win with care.'))));
  draw();
}
