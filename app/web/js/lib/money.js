// A/B test, revenue, sponsorship and goal maths.
const erf = x => { const t = 1 / (1 + 0.3275911 * Math.abs(x)); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };
export const phi = z => 0.5 * (1 + erf(z / Math.SQRT2));

/** Compare two click-through rates: impressions and clicks (or CTR %) for each. */
export function abTest(a, b) {
  const pa = a.clicks / a.imp, pb = b.clicks / b.imp;
  const pool = (a.clicks + b.clicks) / (a.imp + b.imp);
  const se0 = Math.sqrt(pool * (1 - pool) * (1 / a.imp + 1 / b.imp)), se = Math.sqrt(pa * (1 - pa) / a.imp + pb * (1 - pb) / b.imp);
  const z = se0 ? (pb - pa) / se0 : 0;
  return { pa, pb, diff: pb - pa, lift: pa ? pb / pa - 1 : null, lo: pb - pa - 1.96 * se, hi: pb - pa + 1.96 * se, p: 2 * (1 - phi(Math.abs(z))), bBetter: se ? phi((pb - pa) / se) : 0.5 };
}
/** Impressions needed per version to spot a relative lift, 95% confidence and 80% power. */
export const needed = (ctr, lift) => { const p1 = ctr / 100, p2 = p1 * (1 + lift / 100); return Math.ceil((1.96 + 0.84) ** 2 * (p1 * (1 - p1) + p2 * (1 - p2)) / (p2 - p1) ** 2); };

export const adRevenue = m => { const long = m.views * m.rpm / 1000, short = m.shorts * m.shortRpm / 1000; return { long, short, total: long + short }; };
// Shares of a full integration. Starting points only: every one can be edited on the page.
export const DEALS = [['dedicated', 'Dedicated video', 2], ['integration', '60–90 s integration', 1], ['mention', '30 s mention', 0.6], ['short', 'Dedicated Short', 0.35], ['usage', 'Ad usage rights, 30 days', 0.5]];
export const sponsor = (views, lo, hi, mult = 1) => [views * lo / 1000 * mult, views * hi / 1000 * mult];

// Rules for joining the YouTube Partner Program with ad revenue. Checked December 2026:
// support.google.com/youtube/answer/72851 and blog.youtube, 10 August 2026.
export const YPP = {
  now: { name: 'Until 31 January 2027', subs: 1000, hours: 4000, shorts: 10_000_000 },
  next: { name: 'From 1 February 2027', subs: 1000, hours: 8000, shorts: 20_000_000 },
};
/** Average gain per day across the log, and the date the target is reached at that pace. */
export function project(log, target, now = Date.now()) {
  const p = log.filter(e => e.value != null).sort((a, b) => a.date.localeCompare(b.date));
  if (!p.length) return null;
  const last = p.at(-1), recent = p.filter(e => Date.parse(last.date) - Date.parse(e.date) <= 90 * 86400000);
  const days = (Date.parse(last.date) - Date.parse(recent[0].date)) / 86400000;
  const perDay = days >= 1 ? (last.value - recent[0].value) / days : null;
  const left = target - last.value;
  return { value: last.value, perDay, left, done: left <= 0, eta: left > 0 && perDay > 0 && left / perDay < 3650 ? new Date(Math.max(now, Date.parse(last.date)) + left / perDay * 86400000) : null };
}
