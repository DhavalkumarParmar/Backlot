// Sorts comments into what a creator can act on. Word rules, English plus common Hinglish.
import { words } from './analytics.js';
const R = {
  request: /\b(please|pls|plz|kindly)\b.{0,40}\b(make|do|cover|explain|upload|try|review|show|talk|banao|banaiye)\b|\b(can|could|would|will) you\b.{0,30}\b(make|do|cover|explain|try|show|review|talk|compare)\b|\b(make|do) (a|another|more|the next) (video|part|one|episode|series|tutorial)\b|\bpart (2|two|3|three)\b|\b(next|another) video (on|about)\b|\b(would|i'd) love to see\b|\bi want to see\b|\bvideo (banao|banaiye|bana do|chahiye)\b|\bwaiting for\b/i,
  pain: /\b(doesn'?t|don'?t|didn'?t|not|isn'?t|won'?t|never) (work|working|understand|get it|make sense|know how)\b|\b(confus(ed|ing)|stuck|struggl(e|ed|ing)|difficult|frustrat(ed|ing)|too fast|too long|problem|issue|error|failed?|can'?t (find|figure|get|see|hear)|hard to (follow|understand|hear|read)|samajh nahi)\b/i,
  question: /\?|^(how|what|why|where|when|which|who|is it|does|do you|can i|should i|kya|kaise|kyu|kab|kahan|konsa)\b/i,
  praise: /\b(love|loved|amazing|awesome|best|great|thank(s| you)|excellent|brilliant|underrated|beautiful|perfect|helpful|life ?sav(er|ing)|subscribed|mast|zabardast|shandar|bahut (accha|badhiya))\b/i,
};
export const KINDS = [
  { id: 'request', name: 'Requests', hint: 'Videos people asked for by name' },
  { id: 'question', name: 'Questions', hint: 'What the video left open' },
  { id: 'pain', name: 'Struggles', hint: 'Where viewers get stuck' },
  { id: 'praise', name: 'Praise', hint: 'What to keep doing' },
];
export const kindOf = t => ['request', 'pain', 'question', 'praise'].find(k => R[k].test(t)) || 'other';

export function mine(comments) {
  const rows = comments.map(c => ({ ...c, kind: kindOf(c.text), weight: 1 + Math.log2(1 + (c.likes || 0)) + (c.replies || 0) * 0.3 }))
    .sort((a, b) => b.weight - a.weight);
  const by = Object.fromEntries([...KINDS.map(k => k.id), 'other'].map(k => [k, rows.filter(r => r.kind === k)]));
  // moments viewers point at: "3:42" in comments, grouped within 5 seconds
  const moments = [];
  for (const r of rows) for (const m of r.text.matchAll(/(?<![\d:])(\d{1,2}:)?([0-5]?\d):([0-5]\d)(?![\d:])/g)) {
    const at = m[0].split(':').reduce((a, b) => a * 60 + +b, 0), near = moments.find(x => Math.abs(x.at - at) <= 5);
    if (near) { near.n++; near.likes += r.likes || 0; } else moments.push({ at, n: 1, likes: r.likes || 0, text: r.text });
  }
  const count = new Map();
  for (const r of rows) {
    const w = words(r.text), seen = new Set();
    for (let i = 0; i < w.length; i++) { seen.add(w[i]); if (w[i + 1]) seen.add(w[i] + ' ' + w[i + 1]); }
    for (const k of seen) count.set(k, (count.get(k) || 0) + 1);
  }
  const PR = new Set('love loved amazing awesome best great thank thanks excellent good nice bro sir please really like watch watching explained know think people time much also because them some going back being only even other every mine see can use need one lot way got try tried still could would does'.split(' '));
  const phrases = [...count].filter(([k, n]) => n >= 3 && !k.split(' ').every(w => PR.has(w))).sort((a, b) => b[1] * (b[0].includes(' ') ? 1.8 : 1) - a[1] * (a[0].includes(' ') ? 1.8 : 1));
  const keep = [];
  for (const [k, n] of phrases) if (keep.length < 24 && !keep.some(p => p.term.includes(k) && p.n >= n * 0.6)) keep.push({ term: k, n });
  return { rows, by, moments: moments.sort((a, b) => b.n - a.n || b.likes - a.likes).slice(0, 8), phrases: keep };
}
/** Pasted comments: one per line, or blocks split by blank lines when any block has several lines. */
export function parsePasted(text) {
  const blocks = text.split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);
  const list = blocks.length > 2 ? blocks : text.split('\n').map(s => s.trim()).filter(Boolean);
  return list.filter(t => !/^(\d+[KM]?|reply|\d+ replies|read more|show less)$/i.test(t)).map((t, i) => ({ id: 'p' + i, text: t.replace(/\n/g, ' '), likes: 0, replies: 0 }));
}
/** A working title from a request or question. */
export const ideaFrom = t => {
  const s = t.replace(/\s+/g, ' ').replace(/^(hi|hey|hello|sir|bro|great video|love (this|it))[,.! ]+/i, '')
    .replace(/^.*?\b(?:make|do) (?:a|another) (?:video|tutorial|part|episode) (?:on|about|for)\s+/i, '').split(/(?<=[.!?])\s/)[0];
  return (s[0]?.toUpperCase() + s.slice(1)).slice(0, 100);
};
