// Tests for the page's own logic. Run:  node --test tests/lib.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import * as A from '../app/web/js/lib/analytics.js';
import * as T from '../app/web/js/lib/titles.js';
import * as S from '../app/web/js/lib/script.js';
import * as C from '../app/web/js/lib/captions.js';
import * as D from '../app/web/js/lib/describe.js';
import * as M from '../app/web/js/lib/comments.js';
import * as U from '../app/web/js/lib/studio.js';
import * as Y from '../app/web/js/lib/money.js';

const now = Date.parse('2026-12-24T12:00:00Z');
const vid = (i, o = {}) => ({ id: 'v' + i, title: 'Plain title ' + i, format: 'long', views: 1000, duration: 600, published: new Date(now - (i * 5 + 1) * A.DAY).toISOString(), ...o });

test('outlier score uses the same format, skips itself and new videos', () => {
  const vs = [...Array(20)].map((_, i) => vid(i, i === 6 ? { views: 10000 } : i === 0 ? { views: 9e6 } : {}));
  vs.push(vid(30, { format: 'short', views: 5e6 }));
  const s = A.scoreVideos(vs, now);
  assert.equal(s[6].outlier, 10); assert.equal(s[6].confidence, 'high');
  assert.ok(s[0].flags.includes('early')); assert.equal(s.at(-1).confidence, 'low');
});
test('audit and findings survive empty, tiny and undated channels', () => {
  for (const vs of [[], [vid(1)], [vid(1, { published: '' }), vid(2)]]) { const a = A.audit(vs, 'long', now); assert.ok(Array.isArray(A.findings(a))); }
});
test('topics prefers phrases and ignores filler', () => {
  const vs = A.scoreVideos([...Array(16)].map((_, i) => vid(i + 2, i < 4 ? { title: `The black hole number ${i}`, views: 5000 } : {})), now);
  const t = A.topics(vs).map(x => x.term); assert.equal(t[0], 'black hole'); assert.ok(!t.includes('black') && !t.includes('the'));
});
test('titles', () => {
  const by = (t, k) => Object.fromEntries(T.checkTitle(t, k).checks.map(c => [c.id, c.ok]));
  assert.equal(by('Why your telescope looks blurry').hook, true);
  assert.equal(by('My amazing video').specific, false);
  assert.equal(by('THIS IS SO GOOD!!').calm, false);
  assert.equal(by('x'.repeat(80)).length, false);
  assert.equal(by('Guitar for beginners', 'beginners guitar').keyword, true);
  assert.ok(T.FORMULAS.every(f => f.f.includes('{topic}')));
});
test('script timing, sections and checks', () => {
  const s = '# Hook\n' + 'word '.repeat(150) + '\n[cut]\n# End\n' + 'word '.repeat(75);
  const p = S.parseScript(s, 150); assert.deepEqual(p.map(x => [x.name, Math.round(x.secs), Math.round(x.at)]), [['Hook', 60, 0], ['End', 30, 60]]);
  assert.equal(S.countWords('नमस्ते दोस्तों it\'s'), 3);
  const r = S.reviewScript('Hey guys welcome back to my channel. ' + 'This is basically fine. '.repeat(30));
  assert.equal(r.checks[0].ok, false); assert.equal(r.fillers[0][0], 'basically');
  assert.equal(S.reviewScript('').words, 0);
  for (const t of Object.values(S.TEMPLATES)) assert.ok(S.parseScript(t.text).length >= 3);
});
test('captions: read, clean, move and write', () => {
  const srt = '1\r\n00:00:01,000 --> 00:00:02,500\r\n<i>Um, hello</i>\r\n\r\n2\r\n00:01:00,000 --> 00:01:02,000\r\n[music]\r\n';
  const c = C.parseCaptions(srt); assert.equal(c.length, 2); assert.equal(c[0].text, 'Um, hello');
  assert.deepEqual(C.clean(c, { fillers: true }).map(x => x.text), ['hello']);
  assert.match(C.toSRT(C.shift(c, 3600)), /^1\n01:00:01,000 --> 01:00:02,500\n/);
  assert.equal(C.parseCaptions(C.toVTT(c)).length, 2);
  assert.equal(C.parseCaptions('0:00:01.000,0:00:02.000\nhi\n')[0].text, 'hi');
  const roll = 'WEBVTT\n\n00:01.000 --> 00:02.000\none\n\n00:02.000 --> 00:03.000\none\ntwo\n\n00:03.000 --> 00:04.000\ntwo\nthree\n';
  assert.equal(C.toText(C.parseCaptions(roll)), 'one two three');
});
test('chapters, tags, links', () => {
  const bad = t => D.chapterProblems(D.parseChapters(t)).length;
  assert.equal(bad('0:00 A\n0:30 B\n1:02:03 C'), 0);
  assert.ok(bad('0:05 A\n0:30 B\n1:00 C')); assert.ok(bad('0:00 A\n0:30 B')); assert.ok(bad('0:00 A\n0:05 B\n1:00 C')); assert.ok(bad('0:00 A\nB\n1:00 C'));
  assert.equal(D.tagLength(['ab', 'c d']), 2 + 3 + 2 + 1);
  assert.equal(D.tagUrl('https://a.com/?x=1', true), 'https://a.com/?x=1&utm_source=youtube&utm_medium=description');
  assert.equal(D.tagUrl('https://youtu.be/x', true), 'https://youtu.be/x');
  assert.match(D.buildDescription({ intro: 'Hi', hashtags: 'a-b #c' }), /#ab #c$/);
});
test('comments fall into the right groups', () => {
  for (const [t, k] of [['Please make a video on tents', 'request'], ['bhai is par video banao', 'request'], ['How long did it take?', 'question'], ['kaise kare', 'question'], ['I\'m stuck on step 2', 'pain'], ['Best channel ever', 'praise'], ['First', 'other']]) assert.equal(M.kindOf(t), k, t);
  const m = M.mine([{ text: 'at 3:42 wow', likes: 2 }, { text: '3:44 lol', likes: 1 }, { text: 'ratio 16:9' }]); assert.equal(m.moments[0].n, 2);
  assert.equal(M.ideaFrom('Please make a video about what to see each month'), 'What to see each month');
});
test('Studio export: quotes, totals, zip and advice', async () => {
  const head = 'Content,Video title,Video publish time,Duration,Views,Impressions,Impressions click-through rate (%),Average percentage viewed (%)';
  const rows = [...Array(10)].map((_, i) => `id${i},"Title ""${i}"", x","Dec 1, 2026",600,${1000 + i},${10000 + i * 900},${i === 3 ? 1.5 : 5},${i === 6 ? 15 : 45}`);
  const csv = [head, 'Total,,,,99999,,,', ...rows].join('\n');
  const r = U.parseCSV(csv), v = U.toVideos(r, U.guessColumns(r[0])); assert.equal(v.length, 10); assert.equal(v[1].title, 'Title "1", x');
  const d = U.diagnose(v); assert.equal(d.rows[3].kind, 'pack'); assert.ok(d.rows[3].gain > 100); assert.equal(d.rows[6].kind, 'open'); assert.equal(d.rows[8].kind, 'usual');
  assert.equal(U.diagnose(v.slice(0, 3)).rows.length, 0);
  const name = Buffer.from('Table data.csv'), data = deflateRawSync(csv), L = Buffer.alloc(30), Z = Buffer.alloc(46), E = Buffer.alloc(22);
  L.writeUInt32LE(0x04034b50); L.writeUInt16LE(8, 8); L.writeUInt16LE(name.length, 26);
  Z.writeUInt32LE(0x02014b50); Z.writeUInt16LE(8, 10); Z.writeUInt32LE(data.length, 20); Z.writeUInt16LE(name.length, 28);
  E.writeUInt32LE(0x06054b50); E.writeUInt16LE(1, 10); E.writeUInt32LE(30 + name.length + data.length, 16);
  assert.equal(await U.readUpload(new Blob([L, name, data, Z, name, E])), csv);
  assert.equal(U.parseCSV('a;b\n1;"2;3"')[1][1], '2;3');
});
test('A/B, sample size, goals', () => {
  const r = Y.abTest({ imp: 10000, clicks: 500 }, { imp: 10000, clicks: 600 }); assert.ok(r.p < 0.01 && r.lo > 0 && r.bBetter > 0.99);
  assert.ok(Y.abTest({ imp: 1000, clicks: 50 }, { imp: 1000, clicks: 53 }).p > 0.5);
  assert.ok(Math.abs(Y.needed(5, 20) - 8155) < 60);
  const p = Y.project([{ date: '2026-12-01', value: 100 }, { date: '2026-12-11', value: 200 }], 300, Date.parse('2026-12-11')); assert.equal(p.perDay, 10); assert.equal(p.eta.toISOString().slice(0, 10), '2026-12-21');
  assert.equal(Y.project([{ date: '2026-12-01', value: 5 }], 10).eta, null);
});
