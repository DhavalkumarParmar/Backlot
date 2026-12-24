import { h, put, btn, seg, head, checks, icon, toast, modal, uid, note, field } from '../core.js';
import { get, set } from '../store.js';
import { feed, neighbours, VIEWS } from '../mock.js';
import { kept, go } from '../cards.js';

const V = kept.thumbView ||= { sel: 0, view: 'home', dark: false, look: '' };
const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('That file isn\'t an image this browser can open.')); i.src = src; });

/** Measures one image: light, contrast, colour, how busy it is small, and the corner under the time. */
export async function inspect(src, w0, h0) {
  const img = await load(src), W = 160, H = 90, c = h('canvas', { width: W, height: H }), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0, W, H); const d = x.getImageData(0, 0, W, H).data, L = new Float32Array(W * H); let sum = 0, sat = 0; const bucket = {};
  for (let i = 0; i < W * H; i++) { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], l = 0.2126 * r + 0.7152 * g + 0.0722 * b; L[i] = l; sum += l; sat += Math.max(r, g, b) - Math.min(r, g, b); const k = (r >> 6) * 16 + (g >> 6) * 4 + (b >> 6), q = bucket[k] ||= [0, 0, 0, 0]; q[0]++; q[1] += r; q[2] += g; q[3] += b; }
  const mean = sum / L.length, sd = Math.sqrt(L.reduce((a, l) => a + (l - mean) ** 2, 0) / L.length); let edge = 0, corner = 0, cn = 0, en = 0;
  for (let y = 1; y < H - 1; y++) for (let X = 1; X < W - 1; X++) { const i = y * W + X, e = Math.abs(L[i + 1] - L[i - 1]) + Math.abs(L[i + W] - L[i - W]) > 60 ? 1 : 0; edge += e; en++; if (X > W * 0.84 && y > H * 0.84) { corner += e; cn++; } }
  const palette = Object.values(bucket).sort((a, b) => b[0] - a[0]).slice(0, 6).map(([n, r, g, b]) => ({ c: `rgb(${r / n | 0},${g / n | 0},${b / n | 0})`, n }));
  return { w: w0 || img.naturalWidth, h: h0 || img.naturalHeight, mean, sd, sat: sat / L.length, edge: edge / en, corner: corner / cn, palette };
}
export const thumbChecks = s => [
  { ok: s.w >= 1280 && s.h >= 720, warn: s.w >= 640, label: 'Large enough', why: `${s.w} × ${s.h}. YouTube recommends 1280 × 720 or larger.` },
  { ok: Math.abs(s.w / s.h - 16 / 9) < 0.03, label: '16:9 shape', why: Math.abs(s.w / s.h - 16 / 9) < 0.03 ? 'No black bars.' : 'YouTube will add bars or crop it.' },
  { ok: s.sd >= 48, warn: s.sd >= 34, label: 'Strong contrast', why: s.sd >= 48 ? 'Light and dark areas separate clearly.' : 'Light and dark are close together. Brighten the subject or darken the background.' },
  { ok: s.mean >= 45 && s.mean <= 205, warn: true, label: 'Balanced light', why: s.mean < 45 ? 'Very dark. It can vanish in dark mode.' : s.mean > 205 ? 'Very bright. It can vanish in light mode.' : 'Holds up in light and dark mode.' },
  { ok: s.edge <= 0.27, warn: s.edge <= 0.36, label: 'Simple at small size', why: s.edge <= 0.27 ? 'Few competing details.' : 'Lots of fine detail. Crop closer or remove something.' },
  { ok: s.corner <= 0.22, warn: true, label: 'Clear bottom-right corner', why: s.corner <= 0.22 ? 'Nothing important is hidden by the video length.' : 'There\'s detail where YouTube prints the video length. Move it.' },
];
/** Keeps a 960 px copy, small enough to save, plus the original's real size. */
export async function addThumb(file) {
  const src = typeof file === 'string' ? file : await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(file); }), img = await load(src);
  const w = Math.min(960, img.naturalWidth), hh = Math.round(w * img.naturalHeight / img.naturalWidth), c = h('canvas', { width: w, height: hh }); c.getContext('2d').drawImage(img, 0, 0, w, hh);
  const t = { id: uid(), name: file.name?.replace(/\.\w+$/, '') || 'Thumbnail', src: c.toDataURL('image/jpeg', 0.86), w: img.naturalWidth, h: img.naturalHeight, title: '' };
  set('thumbs', [...get('thumbs', []), t].slice(-6)); return t;
}
export default async function (root) {
  const near = await neighbours(), title0 = get('titles', { list: [] }).list.find(Boolean) || 'Your video title goes here';
  const slots = h('div'), prev = h('div'), side = h('div.stack'); let stats = {};
  const files = async list => { for (const f of [...list].filter(f => /^image\//.test(f.type))) try { await addThumb(f); } catch (e) { toast(e.message); } V.sel = get('thumbs', []).length - 1; draw(); };
  const pickFile = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: e => files(e.target.files) });
  const dropEvents = { ondragover: e => { e.preventDefault(); e.currentTarget.classList.add('over'); }, ondragleave: e => e.currentTarget.classList.remove('over'), ondrop: e => { e.preventDefault(); e.currentTarget.classList.remove('over'); files(e.dataTransfer.files); } };
  const draw = async () => {
    const T = get('thumbs', []); V.sel = Math.max(0, Math.min(V.sel, T.length - 1));
    put(slots, T.length ? h('div.cols', { style: { '--min': '190px', '--gap': '14px' }, ...dropEvents }, T.map((t, i) => h('div.stack.s', h('button', { type: 'button', 'aria-pressed': String(i === V.sel), 'aria-label': `Check ${t.name}`, style: { padding: 0, border: 0, borderRadius: '11px', overflow: 'hidden', outline: i === V.sel ? '3px solid var(--key)' : 'none', outlineOffset: '2px' }, onclick: () => { V.sel = i; draw(); } }, h('img', { src: t.src, alt: '', style: { aspectRatio: '16/9', width: '100%', objectFit: 'cover' } })), h('div.row', { style: { flexWrap: 'nowrap', gap: '4px' } }, h('input', { value: t.title, placeholder: title0, 'aria-label': `Title for ${t.name}`, style: { minHeight: '34px', padding: '5px 9px', fontSize: '14px' }, oninput: e => { t.title = e.target.value; set('thumbs', T); drawPrev(); } }), btn('', () => { set('thumbs', T.filter(x => x !== t)); draw(); }, { icon: 'bin', class: 'ghost icon tiny', 'aria-label': `Remove ${t.name}` })))), T.length < 6 && h('button.drop', { type: 'button', onclick: () => pickFile.click(), style: { padding: '14px', aspectRatio: '16/9' } }, icon('plus'), 'Add another'))
      : h('button.drop', { type: 'button', onclick: () => pickFile.click(), ...dropEvents }, icon('image'), h('b', 'Drop thumbnails here, or select to choose'), h('span', 'Add up to 6 to compare. You can also paste one. They stay on this computer.')));
    drawPrev(); put(side);
    const t = T[V.sel]; if (!t) return put(side, h('h2', 'Checks'), h('p.mute', 'Add a thumbnail to check it.'));
    try { const s = stats[t.id] ||= await inspect(t.src, t.w, t.h); const n = s.palette.reduce((a, p) => a + p.n, 0);
      put(side, h('h2', 'Checks'), checks(thumbChecks(s)), h('div.stack.s', h('b.small', 'Main colours'), h('div.swatches', s.palette.map(p => h('i', { title: p.c, style: { background: p.c, flex: p.n / n } })))), h('div', btn('One-second test', () => glance(t), { icon: 'eye' })), h('p.small.mute', 'Measured from the picture\'s pixels. It can\'t judge the idea, so use the feed and the one-second test for that.')); } catch (e) { put(side, note('bad', e.message)); }
  };
  const drawPrev = () => { const T = get('thumbs', []), mine = (T.length ? T : []).map(t => ({ thumb: t.src, title: t.title || title0 })); const r = kept.rival; put(prev, mine.length ? feed(V.view, [mine[V.sel], ...mine.filter((_, i) => i !== V.sel)].slice(0, V.view === 'home' ? 3 : 2), r ? [r, ...near] : near, { dark: V.dark, filter: V.look }) : feed(V.view, [], r ? [r, ...near] : near, { dark: V.dark })); };
  const glance = t => { const pic = h('div', { style: { aspectRatio: '16/9', width: '320px', maxWidth: '100%', margin: '0 auto', background: 'var(--panel)', borderRadius: '10px', overflow: 'hidden', display: 'grid', placeItems: 'center' } }, h('span.num-big', '3')), msg = h('p', { style: { textAlign: 'center' } }, 'Look at the box. The thumbnail shows for one second.'); const d = modal('One-second test', h('div.stack', pic, msg)); let n = 3;
    const tick = setInterval(() => { if (!d.isConnected) return clearInterval(tick); if (--n > 0) return void (pic.firstChild.textContent = n); clearInterval(tick); put(pic, h('img', { src: t.src, alt: '' })); setTimeout(() => { put(pic, h('span.mute', 'Gone')); put(msg, 'What was it about? What did you read? If you can\'t say both, make the subject bigger and the words fewer. Better still, show it to someone who hasn\'t seen it.'); }, 1000); }, 700); };
  const paste = e => { const f = [...(e.clipboardData?.files || [])].filter(f => /^image\//.test(f.type)); if (f.length) files(f); }; addEventListener('paste', paste);
  root.append(head('Thumbnail lab', 'See your thumbnail at the size viewers see it, next to what it competes with.', h('a.btn', { href: '#/maker' }, icon('spark'), 'Make one')), pickFile,
    h('div.split', { style: { '--w': '330px' } }, h('div.stack.l', slots, h('section.stack', h('div.row', h('h2.grow', 'In the feed'), seg(VIEWS, V.view, v => { V.view = v; drawPrev(); }, 'Place'), seg([[false, 'Light'], [true, 'Dark']], V.dark, v => { V.dark = v; drawPrev(); }, 'Theme')), h('div.row', seg([['', 'Normal'], ['grayscale(1)', 'No colour'], ['blur(3px)', 'Squint']], V.look, v => { V.look = v; drawPrev(); }, 'Look'), h('span.mute.small', kept.outliers?.rows?.length >= 5 ? 'Neighbours are from your last Outliers search.' : 'Neighbours are invented. Run an Outliers search to see real ones here.')), h('div', { style: { overflowX: 'auto' } }, prev))), h('div.panel', { style: { position: 'sticky', top: '20px' } }, side)));
  draw(); return () => removeEventListener('paste', paste);
}
