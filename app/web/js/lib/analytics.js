// Channel maths shared by Audit, Compare, Video X-ray, Watchlist and the channel Outliers view.
// Pure functions: no DOM, no network. Tested in tests/lib.test.mjs.

export const DAY = 86400000;
const MIN_AGE = 7, BASE_N = 30;

export function quantile(nums, q) {
  const a = nums.filter(n => n != null && !Number.isNaN(n)).sort((x, y) => x - y);
  if (!a.length) return null;
  const i = (a.length - 1) * q, lo = Math.floor(i);
  return a[lo] + (a[Math.min(lo + 1, a.length - 1)] - a[lo]) * (i - lo);
}
export const median = nums => quantile(nums, 0.5);
export const ageDays = (iso, now = Date.now()) => iso ? Math.max((now - Date.parse(iso)) / DAY, 1 / 24) : null;

/** Outlier score for every video: views ÷ median views of the channel's last 30 uploads of the
 *  same format, leaving out the video itself and anything under 7 days old. */
export function scoreVideos(videos, now = Date.now()) {
  const pools = {};
  for (const v of [...videos].sort((a, b) => (b.published || '').localeCompare(a.published || '')))
    if (v.views != null && ageDays(v.published, now) >= MIN_AGE) (pools[v.format] ||= []).push(v);
  return videos.map(v => scoreOne(v, pools[v.format] || [], now));
}

export function scoreOne(v, pool, now = Date.now()) {
  const sample = pool.filter(x => x.id !== v.id).slice(0, BASE_N);
  const base = median(sample.map(x => x.views));
  const age = ageDays(v.published, now);
  const flags = [];
  if (age < MIN_AGE) flags.push('early');
  if (sample.length < 8) flags.push('thin_baseline');
  if (base != null && base < 500) flags.push('tiny_baseline');
  return {
    ...v, age_days: age, baseline_median: base, baseline_n: sample.length, flags,
    outlier: base ? v.views / base : null,
    vph: v.views != null && age ? v.views / (age * 24) : null,
    confidence: flags.includes('thin_baseline') || flags.includes('tiny_baseline') || !base ? 'low'
      : flags.includes('early') ? 'medium' : 'high',
  };
}

export const DUR_BANDS = {
  long: [[0, 300, 'Under 5 min'], [300, 600, '5–10 min'], [600, 1200, '10–20 min'], [1200, 2400, '20–40 min'], [2400, Infinity, 'Over 40 min']],
  short: [[0, 20, 'Under 20 s'], [20, 40, '20–40 s'], [40, 61, '40–60 s'], [61, Infinity, 'Over 1 min']],
};

export const TITLE_TRAITS = [
  ['Has a number', t => /\d/.test(t)],
  ['Asks a question', t => /\?/.test(t) || /^(how|why|what|when|who|which|can|is|are|do|does|kya|kaise|kyu|kyon)\b/i.test(t)],
  ['Says I, my or we', t => /\b(i|i'm|i've|my|we|our)\b/i.test(t)],
  ['Says you or your', t => /\b(you|your|you're)\b/i.test(t)],
  ['Uses brackets', t => /[([{]/.test(t)],
  ['Has a word in CAPITALS', t => /\b[A-Z]{3,}\b/.test(t)],
  ['Under 40 characters', t => [...t].length < 40],
  ['Over 60 characters', t => [...t].length > 60],
];

const STOP = new Set(('a an the and or but of to in on at for from with by is are was were be been being it its this that these those as if so than then there here ' +
  'i me my we our you your he she they his her their them what which who how why when where do does did can could will would should not no yes just about into out up down over ' +
  'video videos shorts short part ep episode vs new full official ft feat all more most very get got make made has have had one im ive dont wont isnt youre ' +
  'ka ki ke hai hain ko se me mein aur kya kaise kyu ye yeh wo woh ek').split(' '));

export const words = t => (t.toLowerCase().replace(/[’']/g, '').match(/[\p{L}\p{M}\p{N}]+/gu) || [])
  .filter(w => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w));

/** Words and two-word phrases used in 3+ titles, with how those videos do against the usual. */
export function topics(scored, min = 3) {
  const map = new Map();
  for (const v of scored) {
    if (v.outlier == null) continue;
    const w = words(v.title), keys = new Set(w);
    for (let i = 0; i < w.length - 1; i++) keys.add(w[i] + ' ' + w[i + 1]);
    for (const k of keys) (map.get(k) || map.set(k, []).get(k)).push(v);
  }
  const all = [...map].filter(([, vs]) => vs.length >= min)
    .map(([term, vs]) => ({ term, n: vs.length, x: median(vs.map(v => v.outlier)), videos: vs }));
  // "black hole" beats "black" and "hole" when they are always the same videos
  const phrases = all.filter(t => t.term.includes(' '));
  return all.filter(t => t.term.includes(' ') || !phrases.some(p => p.term.split(' ').includes(t.term) && p.n >= t.n * 0.8))
    .sort((a, b) => b.x * Math.log(b.n + 1) - a.x * Math.log(a.n + 1));
}

const group = (vs, test) => { const hit = vs.filter(test); return { n: hit.length, x: median(hit.map(v => v.outlier)) }; };

/** Everything the Channel Audit page shows, for one format. */
export function audit(videos, format, now = Date.now()) {
  const vs = scoreVideos(videos, now).filter(v => v.format === format && v.views != null)
    .sort((a, b) => (b.published || '').localeCompare(a.published || ''));
  const settled = vs.filter(v => v.age_days >= MIN_AGE && v.outlier != null);
  const dated = vs.filter(v => v.published);
  const recent = settled.slice(0, 15), before = settled.slice(15, 30);
  const span = dated.length > 1 ? (Date.parse(dated[0].published) - Date.parse(dated.at(-1).published)) / DAY : 0;
  const gaps = dated.slice(1).map((v, i) => (Date.parse(dated[i].published) - Date.parse(v.published)) / DAY);
  const last90 = dated.filter(v => v.age_days <= 90).length;
  const hits = settled.filter(v => v.outlier >= 2);
  const slots = {};
  for (const v of settled) {
    const d = new Date(v.published), k = d.getDay() + ':' + Math.floor(d.getHours() / 4);
    (slots[k] ||= []).push(v.outlier);
  }
  return {
    videos: vs, settled, n: vs.length,
    medianViews: median(settled.slice(0, BASE_N).map(v => v.views)),
    topViews: settled.length ? Math.max(...settled.map(v => v.views)) : null,
    perWeek: span ? (dated.length - 1) / span * 7 : null,
    last90, medianGap: median(gaps), longestGap: gaps.length ? Math.max(...gaps) : null,
    sinceLast: dated.length ? dated[0].age_days : null,
    hitRate: settled.length ? hits.length / settled.length : null, hits: hits.length,
    trend: recent.length >= 8 && before.length >= 8
      ? median(recent.map(v => v.views)) / median(before.map(v => v.views)) - 1 : null,
    engagement: median(settled.filter(v => v.likes != null && v.views).map(v => v.likes / v.views * 100)),
    commentRate: median(settled.filter(v => v.comments != null && v.views).map(v => v.comments / v.views * 1000)),
    durations: DUR_BANDS[format].map(([a, b, label]) => ({ label, ...group(settled, v => v.duration != null && v.duration >= a && v.duration < b) })).filter(d => d.n),
    traits: TITLE_TRAITS.map(([label, test]) => {
      const w = group(settled, v => test(v.title)), wo = group(settled, v => !test(v.title));
      return { label, n: w.n, x: w.x, without: wo.x, nWithout: wo.n, lift: w.x && wo.x ? w.x / wo.x - 1 : null };
    }),
    topics: topics(settled),
    slots: Object.fromEntries(Object.entries(slots).map(([k, a]) => [k, { n: a.length, x: median(a) }])),
    best: [...settled].sort((a, b) => b.outlier - a.outlier).slice(0, 6),
    worst: [...settled].sort((a, b) => a.outlier - b.outlier).slice(0, 3),
  };
}

const pct = n => `${Math.round(Math.abs(n) * 100)}%`;
/** Plain-language findings, strongest first. Each needs a minimum sample so noise stays quiet. */
export function findings(a, { approx = false } = {}) {
  const out = [];
  if (a.trend != null && Math.abs(a.trend) >= 0.15)
    out.push({ tone: a.trend > 0 ? 'good' : 'bad', title: `Views are ${a.trend > 0 ? 'up' : 'down'} ${pct(a.trend)}`,
      text: `The middle view count of the last 15 settled uploads, against the 15 before.` });
  const t = a.topics.filter(t => t.n >= 3 && t.x >= 1.4)[0];
  if (t) out.push({ tone: 'good', title: `“${t.term}” works here`, text: `${t.n} videos use it and typically get ${t.x.toFixed(1)}× the channel's usual views.`, term: t.term });
  const d = a.durations.filter(d => d.n >= 4).sort((x, y) => y.x - x.x);
  if (d.length >= 2 && d[0].x / d.at(-1).x >= 1.3)
    out.push({ tone: 'info', title: `${d[0].label} is the strongest length`, text: `${d[0].x.toFixed(1)}× the usual across ${d[0].n} videos. Weakest: ${d.at(-1).label.toLowerCase()}, at ${d.at(-1).x.toFixed(1)}×.` });
  const tr = a.traits.filter(x => x.n >= 5 && x.nWithout >= 5 && Math.abs(x.lift) >= 0.25).sort((x, y) => Math.abs(y.lift) - Math.abs(x.lift))[0];
  if (tr) out.push({ tone: tr.lift > 0 ? 'good' : 'warn', title: `Titles: “${tr.label.toLowerCase()}” does ${tr.lift > 0 ? 'better' : 'worse'}`,
    text: `${pct(tr.lift)} ${tr.lift > 0 ? 'more' : 'fewer'} views than titles without it (${tr.n} against ${tr.nWithout} videos).` });
  if (a.hitRate != null && a.settled.length >= 15)
    out.push({ tone: a.hitRate >= 0.15 ? 'good' : 'info', title: `${a.hits} of ${a.settled.length} videos doubled the usual`,
      text: a.hitRate >= 0.15 ? 'Breakouts happen often. Study what the top ones share and make follow-ups.' : 'Breakouts are rare here. Look at the few that worked before planning the next batch.' });
  if (!approx && a.medianGap != null && a.sinceLast > Math.max(14, a.medianGap * 2.5))
    out.push({ tone: 'warn', title: `Quiet for ${Math.round(a.sinceLast)} days`, text: `The usual gap between uploads is ${Math.max(1, Math.round(a.medianGap))} days.` });
  return out;
}
