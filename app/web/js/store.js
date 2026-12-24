// The creator's own work. Kept in the browser and, when the app's server is running, saved to a
// file on this computer too, so clearing the browser loses nothing. Sample mode never touches it.
import { uid } from './core.js';
const OLD = 30 * 86400000;
const listeners = new Map(), mem = {}, waiting = new Map();
let server = false, space = 'w:';

const ls = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }, del(k) { try { localStorage.removeItem(k); } catch { /* private mode */ } } };

export async function initStore({ hasServer, sample }) {
  server = hasServer && !sample; space = sample ? 's:' : 'w:';
  for (const k of Object.keys(mem)) delete mem[k];
  if (sample) { for (const [k, v] of Object.entries(sample)) if (ls.get(space + k) == null) mem[k] = structuredClone(v); return; }
  if (!server) return;
  try {
    const saved = await (await fetch('/api/workspace')).json(), unsent = ls.get('unsent') || [];
    for (const [k, v] of Object.entries(saved)) if (!unsent.includes(k)) { mem[k] = v; ls.set(space + k, v); }
    for (const k of unsent) if (ls.get(space + k) != null) push(k, ls.get(space + k));
  } catch { /* offline: the browser copy still works */ }
}
/** YouTube's developer policies ask for stored statistics to be refreshed or dropped in 30 days. */
export function dropOldStats() {
  const w = get('watch', []), old = x => x.at && Date.now() - x.at > OLD;
  if (w.some(old)) set('watch', w.map(x => old(x) ? { id: x.id, title: x.title, handle: x.handle, thumb: x.thumb } : x));
}
export function get(k, dflt) {
  if (mem[k] === undefined) mem[k] = ls.get(space + k) ?? undefined;
  return mem[k] ?? dflt;
}
export function set(k, v) {
  mem[k] = v;
  const kept = ls.set(space + k, v);
  if (server) { const u = new Set(ls.get('unsent') || []); u.add(k); ls.set('unsent', [...u]); clearTimeout(waiting.get(k)); waiting.set(k, setTimeout(() => push(k, mem[k]), 350)); }
  else if (!kept) document.dispatchEvent(new CustomEvent('storefull'));
  for (const f of listeners.get(k) || []) f(v);
}
async function push(k, value) {
  waiting.delete(k);
  try {
    const r = await fetch('/api/workspace/' + k, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ value }) });
    if (!r.ok) throw 0;
    if (!waiting.has(k)) ls.set('unsent', (ls.get('unsent') || []).filter(x => x !== k));
  } catch { document.dispatchEvent(new CustomEvent('savefail')); }
}
export const on = (k, f) => { (listeners.get(k) || listeners.set(k, new Set()).get(k)).add(f); return () => listeners.get(k).delete(f); };
addEventListener('storage', e => { if (e.key?.startsWith(space)) { const k = e.key.slice(space.length); delete mem[k]; for (const f of listeners.get(k) || []) f(get(k)); } });
addEventListener('pagehide', () => { for (const [k, t] of waiting) { clearTimeout(t); try { navigator.sendBeacon ? fetch('/api/workspace/' + k, { method: 'PUT', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ value: mem[k] }) }) : 0; } catch { /* next start sends it */ } } });

export const COLLECTIONS = ['ideas', 'scripts', 'titles', 'describe', 'watch', 'goals', 'money', 'recent', 'studio', 'thumbs'];
export const dump = () => Object.fromEntries(COLLECTIONS.map(k => [k, get(k)]).filter(([, v]) => v != null));
export const clearSample = () => { for (const k of COLLECTIONS) ls.del('s:' + k); };

// ---------- ideas ----------
export const STAGES = [['idea', 'Ideas'], ['script', 'Scripting'], ['film', 'Filming'], ['edit', 'Editing'], ['ready', 'Scheduled'], ['done', 'Published']];
export const CHECKLIST = ['Title chosen from at least 3 options', 'Thumbnail readable at phone size', 'First 15 seconds deliver on the title', 'Description opens with the main point', 'Chapters added', 'Captions checked', 'End screen points to one video', 'Sponsor or paid promotion disclosed, if any'];
export function saveIdea(o) {
  const idea = { id: uid(), title: '', stage: 'idea', format: 'long', due: '', notes: '', demand: 3, fit: 3, ease: 3, done: [], created: Date.now(), ...o };
  set('ideas', [idea, ...get('ideas', [])]); return idea;
}
export const updateIdea = (id, o) => set('ideas', get('ideas', []).map(i => i.id === id ? { ...i, ...o } : i));
export const score = i => Math.round((i.demand * 0.45 + i.fit * 0.35 + i.ease * 0.2) * 20);
