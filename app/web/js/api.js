// Talks to the local server. Without a server (or in sample mode) research tools use sample data.
export const state = { server: false, sample: false, hasKey: false, settings: { region: 'US', language: 'en', daily_quota: 10000, daily_searches: 100 }, quota: null };
let demo;
const readSample = () => { try { return localStorage.getItem('sample') === '1'; } catch { return false; } };

export async function boot() {
  try {
    const r = await fetch('/api/settings', { headers: { Accept: 'application/json' } });
    if (!r.ok || !/json/.test(r.headers.get('content-type'))) throw 0;
    state.settings = await r.json(); state.server = true; state.hasKey = !!state.settings.key_hint;
  } catch { state.server = false; }
  state.sample = !state.server || readSample();
  if (state.sample) demo = await import('./demo.js');
  if (state.settings.new && !state.sample) {
    const [lang, region] = (navigator.language || 'en-US').split('-');
    const o = { region: REGIONS.some(r => r[0] === region) ? region : 'US', language: LANGS.some(l => l[0] === lang) ? lang : 'en' };
    if ((await post('/api/settings', o)).ok) Object.assign(state.settings, o);
  }
  await loadQuota();
  return demo?.workspace;
}
export const setSample = on => { try { on ? localStorage.setItem('sample', '1') : localStorage.removeItem('sample'); } catch { /* private mode */ } location.hash = '#/home'; location.reload(); };
export const post = (u, body) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
export async function loadQuota() {
  if (state.sample) { state.quota = null; return; }
  try { state.quota = await (await fetch('/api/quota')).json(); state.hasKey = state.quota.has_key; } catch { /* keep the last one */ }
  document.dispatchEvent(new CustomEvent('quota'));
}
export const theme = () => document.documentElement.dataset.theme || '';
export function setTheme(t) { // '' follows the device
  if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  try { t ? localStorage.setItem('theme', t) : localStorage.removeItem('theme'); } catch { /* private mode */ }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

/** Runs a research job and returns its result. onprogress(message, done, total, partial) */
export async function run(kind, params, { onprogress, signal } = {}) {
  if (state.sample) { await sleep(250); return demo.run(kind, params); }
  const r = await post('/api/jobs', { kind, params }).catch(() => { throw new Error('The app\'s server isn\'t running. Start it again, then retry.'); });
  const { id, error } = await r.json();
  if (!r.ok) throw new Error(error);
  for (let wait = 250; ; wait = Math.min(wait + 100, 900)) {
    await sleep(wait);
    if (signal?.aborted) throw new DOMException('Stopped', 'AbortError');
    const j = await (await fetch('/api/jobs/' + id)).json().catch(() => ({ stage: 'error', error: 'Lost contact with the app\'s server.' }));
    if (j.stage === 'done') { loadQuota(); return j.result; }
    if (j.stage === 'error' || j.error) { loadQuota(); throw Object.assign(new Error(j.error), { reason: j.reason }); }
    onprogress?.(j.log?.at(-1), j.done, j.total, j.result);
  }
}
export const sampleComments = () => demo.run('comments', {});

export const REGIONS = [['US', 'United States'], ['IN', 'India'], ['GB', 'United Kingdom'], ['CA', 'Canada'], ['AU', 'Australia'], ['AE', 'UAE'], ['BR', 'Brazil'], ['DE', 'Germany'], ['ES', 'Spain'], ['FR', 'France'], ['ID', 'Indonesia'], ['IT', 'Italy'], ['JP', 'Japan'], ['KR', 'South Korea'], ['MX', 'Mexico'], ['NG', 'Nigeria'], ['NL', 'Netherlands'], ['PH', 'Philippines'], ['PK', 'Pakistan'], ['PL', 'Poland'], ['SG', 'Singapore'], ['TR', 'Türkiye'], ['VN', 'Vietnam'], ['ZA', 'South Africa']];
export const LANGS = [['en', 'English'], ['hi', 'Hindi'], ['gu', 'Gujarati'], ['bn', 'Bengali'], ['mr', 'Marathi'], ['pa', 'Punjabi'], ['ta', 'Tamil'], ['te', 'Telugu'], ['ur', 'Urdu'], ['ar', 'Arabic'], ['de', 'German'], ['es', 'Spanish'], ['fr', 'French'], ['id', 'Indonesian'], ['it', 'Italian'], ['ja', 'Japanese'], ['ko', 'Korean'], ['nl', 'Dutch'], ['pl', 'Polish'], ['pt', 'Portuguese'], ['tr', 'Turkish'], ['vi', 'Vietnamese'], ['any', 'Any language']];
