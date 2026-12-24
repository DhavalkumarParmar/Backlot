// Shell: sidebar, routing, command palette, theme.
import { NAME, TAGLINE } from './brand.js';
import { h, put, $, icon, btn, num, add, toast, debounce } from './core.js';
import { boot, state, setSample } from './api.js';
import { initStore, get, STAGES } from './store.js';
import { go, kindOf } from './cards.js';
import { hideTip } from './charts.js';
import { TOOLS, GROUPS } from './registry.js';

const root = $('#app');
const theme = () => document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
export function setTheme(t) { document.documentElement.dataset.theme = t; try { localStorage.setItem('theme', t); } catch { /* private mode */ } }

const nav = h('nav', { 'aria-label': 'Tools' }), quota = h('a.quota', { href: '#/settings' }), main = h('main#main', { tabindex: '-1' }), strip = h('div.demo', { hidden: true });
const brand = () => h('a.brand', { href: '#/home' }, h('img', { src: 'icon.svg', alt: '' }), NAME);
const side = h('aside.side#side', brand(), btn(['Search', h('kbd', /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K')], () => palette(), { icon: 'search', class: 'find' }), nav,
  h('div.foot', quota, h('div.row', h('a.btn.tiny', { href: '#/settings' }, icon('gear'), 'Settings'), btn('', () => setTheme(theme() === 'dark' ? 'light' : 'dark'), { icon: 'sun', class: 'tiny icon', 'aria-label': 'Switch between light and dark' }))));
const top = h('header.top', btn('', () => document.body.classList.toggle('nav-open'), { icon: 'menu', 'aria-label': 'Menu', 'aria-controls': 'side' }), brand(), btn('', () => palette(), { icon: 'search', 'aria-label': 'Search' }));

function drawNav(id) {
  put(nav, h('a', { href: '#/home', 'aria-current': id === 'home' ? 'page' : null }, icon('home'), 'Home'), GROUPS.map(g => [h('h4', g.name), TOOLS.filter(t => t.group === g.id).map(t => h('a', { href: '#/' + t.id, 'aria-current': id === t.id ? 'page' : null }, icon(t.icon), t.name))]));
}
function drawQuota() {
  const q = state.quota; put(quota);
  if (state.sample) return add(quota, [h('div', 'Sample data. No key needed.')]);
  if (!q || !q.has_key) return add(quota, [h('div', state.server ? 'No API key yet. Some research tools need one.' : 'Research tools need the app\'s server.')]);
  for (const [l, m, t] of [['Searches left', q.searches, 'Topic searches today'], ['API units left', q.units, 'API units today']]) quota.append(h('div', { title: `${t}: ${m.used} of ${m.limit} used. Resets ${new Date(q.resets_at * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.` }, h('div.row', { style: { justifyContent: 'space-between', gap: 0 } }, l, h('b.tnum', num(m.left))), h('div.bar', h('i', { style: { width: `${100 * m.left / m.limit}%` } }))));
}

let cleanup;
async function route() {
  const [path, query] = (location.hash.slice(2) || 'home').split('?'), id = path.split('/')[0];
  const tool = TOOLS.find(t => t.id === id) || TOOLS.find(t => t.id === 'home');
  cleanup?.(); cleanup = null; hideTip(); document.querySelectorAll('dialog[open]').forEach(d => d.close());
  document.body.classList.remove('nav-open');
  drawNav(tool.id); document.title = tool.id === 'home' ? `${NAME}: ${TAGLINE.toLowerCase()}` : `${tool.name}, ${NAME}`;
  put(main); scrollTo(0, 0);
  try { cleanup = await tool.render(main, Object.fromEntries(new URLSearchParams(query || ''))); }
  catch (e) { console.error(e); put(main, h('div.empty', h('h3', 'This page hit a problem'), h('p', String(e.message || e)), btn('Reload', () => location.reload(), { class: 'primary' }))); }
}

function palette() {
  if ($('dialog.pal')) return;
  let sel = 0, items = [];
  const input = h('input', { type: 'text', placeholder: 'Find a tool, an idea, or paste a link', 'aria-label': 'Search', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'pal' }), ul = h('ul#pal', { role: 'listbox' });
  const d = h('dialog.pal', { 'aria-label': 'Search' }, input, ul);
  const build = () => {
    const q = input.value.trim(), low = q.toLowerCase(), hit = s => low.split(/\s+/).every(w => s.toLowerCase().includes(w)); items = [];
    const k = q && kindOf(q);
    if (k === 'video') items.push(['eye', 'X-ray this video', 'Video', () => go('video', { q })], ['chat', 'Mine its comments', 'Comments', () => go('comments', { q })]);
    if (k === 'channel') items.push(['pulse', `Audit ${q}`, 'Channel', () => go('audit', { q })], ['list', 'List its videos', 'Channel', () => go('extract', { q })]);
    for (const t of TOOLS) if (!q || hit(`${t.name} ${t.text} ${t.words || ''}`)) items.push([t.icon, t.name, GROUPS.find(g => g.id === t.group)?.name || '', () => go(t.id)]);
    if (q) for (const i of get('ideas', [])) if (hit(i.title)) items.push(['board', i.title, STAGES.find(s => s[0] === i.stage)?.[1], () => go('planner', { id: i.id })]);
    if (q) for (const s of get('scripts', [])) if (hit(s.title)) items.push(['pen', s.title, 'Script', () => go('script', { id: s.id })]);
    if (!q || hit('switch theme dark light')) items.push(['sun', 'Switch between light and dark', 'Setting', () => setTheme(theme() === 'dark' ? 'light' : 'dark')]);
    if (state.server && (!q || hit('sample data demo mode'))) items.push(['play', state.sample ? 'Leave sample mode' : 'Try sample data', 'Setting', () => setSample(!state.sample)]);
    if (q && k === 'topic') items.push(['rocket', `Find outliers for “${q}”`, 'Outliers', () => go('outliers', { q })], ['key', `Keyword ideas for “${q}”`, 'Keywords', () => go('keywords', { q })]);
    items = items.slice(0, 40); sel = 0; draw();
  };
  const draw = () => { put(ul, items.map(([ic, label, sub, fn], i) => h('li', { role: 'option', id: 'pal' + i, 'aria-selected': String(i === sel), onclick: () => { d.close(); fn(); }, onpointermove: () => { if (sel !== i) { sel = i; mark(); } } }, icon(ic), label, h('span', sub)))); mark(); };
  const mark = () => { [...ul.children].forEach((c, i) => c.setAttribute('aria-selected', String(i === sel))); ul.children[sel]?.scrollIntoView({ block: 'nearest' }); input.setAttribute('aria-activedescendant', 'pal' + sel); };
  input.addEventListener('input', build);
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % (items.length || 1); mark(); }
    if (e.key === 'Enter' && items[sel]) { e.preventDefault(); d.close(); items[sel][3](); }
  });
  d.addEventListener('close', () => d.remove()); d.addEventListener('mousedown', e => { if (e.target === d) d.close(); });
  document.body.append(d); d.showModal(); build(); input.focus();
}

addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); palette(); } if (e.key === 'Escape') document.body.classList.remove('nav-open'); });
document.addEventListener('click', e => { if (document.body.classList.contains('nav-open') && !e.target.closest('.side,.top')) document.body.classList.remove('nav-open'); });
document.addEventListener('quota', drawQuota);
document.addEventListener('storefull', debounce(() => toast('This browser\'s storage is full, so your last change isn\'t saved. Export a backup in Settings.'), 500));
document.addEventListener('savefail', debounce(() => toast('Not saved to disk yet. It\'s kept in this browser and will be saved next time.'), 4000));

const sample = await boot();
await initStore({ hasServer: state.server, sample: state.sample && sample });
put(root, side, h('div', top, strip, main));
if (state.sample) { strip.hidden = false; add(strip, [h('span', h('b', 'Sample data.'), ' The channels, videos and numbers are invented.'), state.server ? btn('Use my own', () => setSample(false), { class: 'link' }) : h('span', 'Live research works once the app is installed.')]); }
drawQuota(); addEventListener('hashchange', route); route();
