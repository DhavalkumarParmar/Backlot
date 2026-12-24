// Description, chapter and tag rules, from YouTube's own help pages.
export const parseTime = s => { const p = s.split(':').map(Number); return p.some(Number.isNaN) ? null : p.reduce((a, b) => a * 60 + b, 0); };

export function parseChapters(text) {
  return text.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const m = l.match(/^[([]?(\d{1,2}(?::\d{2}){1,2})[)\]]?\s*[-–—:|]?\s*(.*)$/);
    return m ? { at: parseTime(m[1]), time: m[1], name: m[2].trim() } : { at: null, time: '', name: l };
  });
}
/** YouTube shows chapters only with a 0:00 start, 3 or more, in order, 10+ seconds each. */
export function chapterProblems(ch) {
  if (!ch.length) return [];
  const p = [];
  const bad = ch.filter(c => c.at == null);
  if (bad.length) p.push(`“${bad[0].name.slice(0, 40)}” has no time. Start each line like 1:30 Name.`);
  const ok = ch.filter(c => c.at != null);
  if (ok.length && ok[0].at !== 0) p.push('The first chapter must start at 0:00.');
  if (ok.length < 3) p.push('Add at least 3 chapters. With fewer, YouTube ignores them all.');
  for (let i = 1; i < ok.length; i++) {
    if (ok[i].at <= ok[i - 1].at) { p.push(`${ok[i].time} comes after ${ok[i - 1].time} but isn't later.`); break; }
    if (ok[i].at - ok[i - 1].at < 10) { p.push(`${ok[i - 1].time} to ${ok[i].time} is under 10 seconds.`); break; }
  }
  if (ok.some(c => !c.name)) p.push('Every chapter needs a name.');
  return p;
}
export const splitTags = s => [...new Map(s.split(/[,\n]/).map(t => t.trim().replace(/^#/, '')).filter(Boolean).map(t => [t.toLowerCase(), t])).values()];
/** YouTube counts commas, and adds two quote marks to any tag with a space. Limit 500. */
export const tagLength = tags => tags.reduce((a, t) => a + [...t].length + (/\s/.test(t) ? 2 : 0), 0) + Math.max(0, tags.length - 1);

export function buildDescription(d) {
  const links = (d.links || []).filter(l => l.url?.trim()).map(l => `${l.label?.trim() ? l.label.trim() + ': ' : ''}${tagUrl(l.url.trim(), d.utm)}`);
  const hash = splitTags((d.hashtags || '').replace(/\s+/g, ',')).map(t => '#' + t.replace(/[^\p{L}\p{M}\p{N}_]/gu, '')).filter(t => t.length > 1);
  return [d.intro?.trim(), d.body?.trim(), d.chapters?.trim() && `Chapters\n${d.chapters.trim()}`, links.length && `Links\n${links.join('\n')}`,
    ...(d.blocks || []).filter(b => b.on && b.text.trim()).map(b => b.text.trim()), hash.join(' ')].filter(Boolean).join('\n\n');
}
export function tagUrl(url, utm) {
  if (!utm) return url;
  try {
    const u = new URL(url);
    if (/(^|\.)(youtube\.com|youtu\.be)$/.test(u.hostname)) return url;
    u.searchParams.set('utm_source', 'youtube'); u.searchParams.set('utm_medium', 'description');
    if (utm !== true) u.searchParams.set('utm_campaign', utm);
    return u.toString();
  } catch { return url; }
}
export function descriptionProblems(text, d) {
  const p = [], n = [...text].length, bytes = new TextEncoder().encode(text).length;
  if (bytes > 5000) p.push(`${n.toLocaleString()} characters. YouTube allows 5,000.`);
  if (/[<>]/.test(text)) p.push('YouTube doesn\'t allow < or > in descriptions.');
  const tags = (text.match(/#[\p{L}\p{M}\p{N}_]+/gu) || []).length;
  if (tags > 60) p.push(`${tags} hashtags. Past 60, YouTube ignores all of them.`);
  if (!d.intro?.trim()) p.push('Write the first lines. They show in search and above “more”.');
  for (const l of d.links || []) if (l.url?.trim() && !/^https?:\/\/\S+\.\S+/.test(l.url.trim())) p.push(`“${l.url.slice(0, 40)}” isn't a full link. Start it with https://`);
  return p;
}
