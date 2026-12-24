// Read, fix and convert caption files (SRT, WebVTT, SBV).
const toSec = s => { const p = s.trim().replace(',', '.').split(':').map(Number); return p.reduce((a, b) => a * 60 + b, 0); };
export const stamp = (sec, sep = ',') => {
  const ms = Math.max(0, Math.round(sec * 1000)), p = (n, l = 2) => String(n).padStart(l, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}${sep}${p(ms % 1000, 3)}`;
};
export const clock = sec => { const s = Math.max(0, Math.floor(sec)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, r = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`; };

export function parseCaptions(text) {
  const src = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const T = '(\\d{1,2}:)?\\d{1,2}:\\d{2}[.,]\\d{1,3}';
  const cues = [];
  for (const block of src.split(/\n{2,}/)) {
    const lines = block.split('\n');
    let i = lines.findIndex(l => new RegExp(`^\\s*${T}\\s*-->\\s*${T}`).test(l)), start, end;
    if (i >= 0) [start, end] = lines[i].split('-->').map(s => toSec(s.trim().split(/\s/)[0]));
    else {
      i = lines.findIndex(l => new RegExp(`^\\s*${T},${T}\\s*$`).test(l)); // SBV
      if (i < 0) continue;
      const m = lines[i].trim().match(/^([\d:]+\.\d+),([\d:]+\.\d+)$/);
      if (!m) continue;
      start = toSec(m[1]); end = toSec(m[2]);
    }
    const t = lines.slice(i + 1).map(l => l.replace(/<[^>]+>/g, '').trim()).filter(Boolean).join('\n');
    if (t) cues.push({ start, end, text: t });
  }
  // YouTube's automatic captions repeat the previous line in every cue: drop the repeats
  const out = [];
  for (const c of cues) {
    const prev = out.at(-1);
    if (prev) {
      const pl = prev.text.split('\n'), cl = c.text.split('\n');
      if (cl.length > 1 && cl[0] === pl.at(-1) && c.start <= prev.end + 0.1) c.text = cl.slice(1).join('\n');
      else if (c.text === prev.text && c.start <= prev.end + 0.1) { prev.end = c.end; continue; }
    }
    out.push({ ...c });
  }
  return out;
}

export const shift = (cues, by, speed = 1) => cues.map(c => ({ ...c, start: Math.max(0, c.start / speed + by), end: Math.max(0.1, c.end / speed + by) }));
export function clean(cues, { noise = true, fillers = false } = {}) {
  return cues.map(c => {
    let t = c.text;
    if (noise) t = t.replace(/[[(（][^\])）]{0,40}[\])）]|♪/g, ' ').replace(/^\s*>>\s*/gm, '');
    if (fillers) t = t.replace(/\b(u+m+|u+h+|e+r+m*|hmm+)\b[,.]?\s*/gi, '');
    return { ...c, text: t.replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').trim() };
  }).filter(c => c.text);
}
export const toSRT = cues => cues.map((c, i) => `${i + 1}\n${stamp(c.start)} --> ${stamp(c.end)}\n${c.text}\n`).join('\n');
export const toVTT = cues => 'WEBVTT\n\n' + cues.map(c => `${stamp(c.start, '.')} --> ${stamp(c.end, '.')}\n${c.text}\n`).join('\n');
/** Plain reading text: new paragraph after a pause of 2+ seconds, or a sentence end past 60 words. */
export function toText(cues) {
  let out = '', n = 0, end = null;
  for (const c of cues) {
    const t = c.text.replace(/\n/g, ' ');
    const brk = end != null && (c.start - end >= 2 || (n > 60 && /[.!?।]$/.test(out)));
    out += brk ? '\n\n' + t : (out ? ' ' : '') + t;
    n = brk ? t.split(' ').length : n + t.split(' ').length;
    end = c.end;
  }
  return out;
}
export function problems(cues) {
  const out = [];
  cues.forEach((c, i) => {
    const d = c.end - c.start, cps = [...c.text.replace(/\s+/g, ' ')].length / Math.max(d, 0.01);
    if (d <= 0) out.push({ i, at: c.start, what: 'Ends before it starts' });
    else if (cps > 21) out.push({ i, at: c.start, what: `Too fast to read (${Math.round(cps)} characters a second)` });
    if (c.text.split('\n').some(l => [...l].length > 42)) out.push({ i, at: c.start, what: 'Line is over 42 characters' });
    if (cues[i + 1] && cues[i + 1].start < c.end - 0.05) out.push({ i, at: c.start, what: 'Overlaps the next caption' });
  });
  return out;
}
/** Chapter starting points at the longest pauses, spread out over the video. */
export function chapterPoints(cues, want = 6) {
  if (cues.length < 4) return [];
  const total = cues.at(-1).end, space = Math.max(10, total / (want * 2)), picks = [0];
  const gaps = cues.slice(1).map((c, i) => ({ i: i + 1, at: c.start, gap: c.start - cues[i].end + (/[.!?।]$/.test(cues[i].text) ? 0.4 : 0) }))
    .sort((a, b) => b.gap - a.gap);
  for (const g of gaps) if (picks.length < want && total - g.at > 10 && picks.every(p => Math.abs((p ? cues[p].start : 0) - g.at) >= space)) picks.push(g.i);
  return picks.sort((a, b) => a - b).map(i => ({ at: i ? cues[i].start : 0, hint: cues.slice(i, i + 3).map(c => c.text.replace(/\n/g, ' ')).join(' ').split(' ').slice(0, 9).join(' ') }));
}
