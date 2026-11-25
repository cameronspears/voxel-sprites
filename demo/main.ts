import { bake, facing, palette, readVox, writeVox, spriteSheet, type Sprite, type VoxelModel } from '../src';
import * as M from './models';

const PX = 3; // screen pixels per sprite pixel
const PALETTES = [0x4a6c94, 0xa0463a, 0x527c40, 0xc89a3a, 0x7a4c90, 0x3a8a8a, 0x8a8a82];
const ANGLES = [1, 4, 8, 16, 32, 64];
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// ---- crisp canvases: every sprite pixel exactly PX screen pixels ----
function crisp(cv: HTMLCanvasElement, w: number, h: number, px = PX) {
  const dpr = devicePixelRatio || 1, s = px * dpr;
  cv.width = Math.round(w * s); cv.height = Math.round(h * s);
  cv.style.width = `${w * px}px`; cv.style.height = `${h * px}px`;
  const g = cv.getContext('2d')!; g.imageSmoothingEnabled = false; g.setTransform(s, 0, 0, s, 0, 0);
  return g;
}
function put(g: CanvasRenderingContext2D, sp: Sprite, x: number, y: number, shadowAlpha = 0.32) {
  const X = Math.round(x - sp.ax), Y = Math.round(y - sp.ay);
  if (shadowAlpha) { g.globalAlpha = shadowAlpha; g.drawImage(sp.shadow, X, Y); g.globalAlpha = 1; }
  g.drawImage(sp.img, X, Y);
}
// A lit sprite at a time of day (0 morning, 0.5 noon, 1 evening): the nearest two suns blended
function putLit(g: CanvasRenderingContext2D, sp: Sprite, x: number, y: number, t: number) {
  const L = sp.lit!, X = Math.round(x - sp.ax), Y = Math.round(y - sp.ay);
  const [a, b, f] = t < 0.5 ? [0, 1, t * 2] : [1, 2, t * 2 - 1];
  g.globalAlpha = 0.12 + 0.24 * Math.abs(t - 0.5) * 2; g.drawImage(L.shadows[t < 0.5 ? 0 : 1], X, Y);
  g.globalAlpha = 1; g.drawImage(L.imgs[a], X, Y);
  g.globalAlpha = f; g.drawImage(L.imgs[b], X, Y); g.globalAlpha = 1;
}
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

// =====================================================================
// The village: the hero scene
// =====================================================================
const village = (() => {
  const models = { cottage: M.cottage(), pine: M.pine(), oak: M.oak(), well: M.well(), crate: M.crate(), car: M.car(), villager: M.villager(), hen: M.hen() };
  const cache = new Map<string, Sprite[]>();
  const get = (k: keyof typeof models, o: { lit?: boolean; facings?: number; main?: number; grime?: number; yaw?: number } = {}) => {
    const key = [k, o.lit, o.facings, o.main, o.yaw].join();
    let s = cache.get(key);
    if (!s) cache.set(key, (s = bake(models[k], { lit: o.lit, facings: o.facings, palette: palette(o.main ?? PALETTES[0]), grime: o.grime, yaw: o.yaw ?? (o.lit ? Math.PI / 4 : 0) })));
    return s;
  };
  const cv = $<HTMLCanvasElement>('scene'), off = document.createElement('canvas'), o = off.getContext('2d')!;
  let W = 200, H = 112, g: CanvasRenderingContext2D, ground: HTMLCanvasElement;
  // the road loop, on the ground (half as tall on screen)
  const road = (a: number, w = 0): [number, number] => { const r = Math.min(W * 0.18, H * 0.6) + w; return [W * 0.71 + Math.cos(a) * r, H * 0.57 + Math.sin(a) * r * 0.5]; };
  function paint() {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const gg = c.getContext('2d')!, d = gg.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const n = Math.sin(x * 0.07 + Math.sin(y * 0.11) * 2) * 0.5 + Math.sin(y * 0.13 - x * 0.03) * 0.5, r = (Math.imul(x * 73856093 ^ y * 19349663, 2654435761) >>> 0) / 4294967295;
      const k = 1 + n * 0.05 + (r > 0.93 ? 0.09 : r < 0.05 ? -0.08 : 0), i = (y * W + x) * 4;
      d.data[i] = 0x62 * k; d.data[i + 1] = 0x7a * k; d.data[i + 2] = 0x42 * k; d.data[i + 3] = 255;
    }
    gg.putImageData(d, 0, 0);
    for (let a = 0; a < Math.PI * 2; a += 0.003) for (let w = -4; w <= 4; w++) { const [x, y] = road(a, w); gg.fillStyle = Math.abs(w) === 4 ? 'rgba(120,100,70,0.55)' : 'rgba(170,148,108,0.85)'; gg.fillRect(Math.round(x), Math.round(y), 1, 1); }
    ground = c;
  }
  function layout() {
    W = Math.floor(cv.parentElement!.clientWidth / PX); H = Math.round(W * 0.56);
    off.width = W; off.height = H; g = crisp(cv, W, H); paint();
  }
  const TREES: [number, number, 'pine' | 'oak'][] = [[0.07, 0.3, 'pine'], [0.15, 0.22, 'oak'], [0.05, 0.64, 'oak'], [0.12, 0.92, 'pine'], [0.24, 0.99, 'oak'], [0.95, 0.27, 'pine'], [0.89, 0.97, 'oak'], [0.97, 0.62, 'pine'], [0.45, 0.24, 'oak'], [0.53, 0.19, 'pine'], [0.37, 0.98, 'pine'], [0.62, 0.99, 'oak'], [0.79, 0.21, 'oak']];
  const HOUSES: [number, number, number][] = [[0.27, 0.43, 0], [0.17, 0.67, 2]];
  let clock = 0, last = performance.now();
  function frame(now: number) {
    clock += Math.min(0.05, (now - last) / 1000); last = now;
    draw(clock);
    requestAnimationFrame(frame);
  }
  // the scene at a moment (seconds); also how the README's GIF is recorded, frame by exact frame
  function draw(clock: number) {
    const t = +$<HTMLInputElement>('tod').value;
    o.drawImage(ground, 0, 0);
    const things: { y: number; draw: () => void }[] = [];
    const at = (fx: number, fy: number, draw: (x: number, y: number) => void) => { const x = Math.round(fx * W), y = Math.round(fy * H); things.push({ y, draw: () => draw(x, y) }); };
    for (const [fx, fy, p] of HOUSES) at(fx, fy, (x, y) => putLit(o, get('cottage', { lit: true, grime: 3, main: PALETTES[p] })[0], x, y, t));
    for (const [fx, fy, k] of TREES) at(fx, fy, (x, y) => putLit(o, get(k, { lit: true })[0], x, y, t));
    at(0.4, 0.55, (x, y) => putLit(o, get('well', { lit: true })[0], x, y, t));
    at(0.31, 0.74, (x, y) => put(o, get('crate')[0], x, y)); at(0.335, 0.79, (x, y) => put(o, get('crate')[0], x, y));
    // villagers chatting by the well, hens pecking about
    at(0.36, 0.6, (x, y) => put(o, facing(get('villager', { facings: 16, main: PALETTES[3] }), 0.6), x, y));
    at(0.44, 0.64, (x, y) => put(o, facing(get('villager', { facings: 16, main: PALETTES[2] }), 3.6), x, y));
    for (let k = 0; k < 3; k++) { const a = clock * 0.3 + k * 2.1, fx = 0.47 + Math.cos(a) * 0.03 + k * 0.02, fy = 0.82 + Math.sin(a * 1.3) * 0.04; at(fx, fy, (x, y) => put(o, facing(get('hen', { facings: 16 }), a + Math.PI / 2), x, y, 0.25)); }
    // two cars round the road
    [0, Math.PI].forEach((phase, k) => {
      const a = clock * 0.4 + phase, [x, y] = road(a), [nx, ny] = road(a + 0.01);
      const heading = Math.atan2((ny - y) / 0.5, nx - x);
      things.push({ y, draw: () => put(o, facing(get('car', { facings: 32, main: PALETTES[k ? 1 : 5] }), heading), x, y) });
    });
    things.sort((p, q) => p.y - q.y).forEach((th) => th.draw());
    const low = Math.abs(t - 0.5) * 2; // the light of the hour: warm and low at the ends of the day
    o.globalCompositeOperation = 'soft-light'; o.fillStyle = `rgba(255,170,90,${0.06 + low * 0.3})`; o.fillRect(0, 0, W, H);
    o.globalCompositeOperation = 'source-over';
    g.drawImage(off, 0, 0);
  }
  return { layout, draw, start: () => { layout(); requestAnimationFrame(frame); } };
})();

// =====================================================================
// The sheet maker
// =====================================================================
const PICKS: { name: string; make: () => VoxelModel }[] = [
  { name: 'car', make: M.car }, { name: 'villager', make: M.villager }, { name: 'cottage', make: M.cottage }, { name: 'oak', make: M.oak },
  { name: 'tank', make: M.tank }, { name: 'hen', make: M.hen }, { name: 'chest', make: M.chest }, { name: 'potion', make: M.potion },
];
const state = { name: 'car', model: M.car(), main: PALETTES[0], squash: 0.5, shadow: 'merged' as 'merged' | 'separate' | 'none' };
const ui = { fac: $<HTMLInputElement>('fac'), smooth: $<HTMLInputElement>('smooth'), outline: $<HTMLInputElement>('outline') };
let sprites: Sprite[] = [], sheet: ReturnType<typeof spriteSheet>;
const hasSlots = (m: VoxelModel) => { let s = false; m.each((_x, _y, _z, c) => { if (c >= 1 && c <= 3) s = true; }); return s; };

function rebake() {
  const n = ANGLES[+ui.fac.value];
  sprites = bake(state.model, { facings: n, palette: palette(state.main), squash: state.squash, smooth: ui.smooth.checked, outline: ui.outline.checked ? undefined : false });
  sheet = spriteSheet(sprites, { name: state.name, shadow: state.shadow });
  $('facv').textContent = String(n);
  const slots = hasSlots(state.model);
  $('swatches').classList.toggle('off', !slots);
  $('slotnote').textContent = slots ? '' : 'this model has fixed colours';
  // the sheet, as big as fits
  const box = $('sheet').parentElement!, img = sheet.image;
  const px = Math.max(1, Math.min(4, Math.floor(Math.min((box.clientWidth - 32) / img.width, (box.clientHeight - 56) / img.height))));
  const g = crisp($<HTMLCanvasElement>('sheet'), img.width, img.height, px);
  g.clearRect(0, 0, img.width, img.height); g.drawImage(img, 0, 0);
  const frames = Object.keys(sheet.data.frames).length;
  $('sheetinfo').textContent = `${frames} frame${frames > 1 ? 's' : ''} · ${img.width}×${img.height} px`;
  $('snippet').innerHTML = snippet();
}
// the turntable: the sprites in turn
const turnCv = $<HTMLCanvasElement>('turn');
let turnG: CanvasRenderingContext2D, turnSize = 0;
function turntable(now: number) {
  const s = sprites[0];
  if (s) {
    const size = Math.max(s.img.width, s.img.height) + 4;
    if (size !== turnSize) { turnSize = size; turnG = crisp(turnCv, size, size, Math.max(1, Math.min(6, Math.floor((turnCv.parentElement!.clientWidth - 24) / size)))); }
    turnG.clearRect(0, 0, size, size);
    const sp = facing(sprites, (now / 1000) * 0.9);
    put(turnG, sp, size / 2 - s.img.width / 2 + sp.ax, size / 2 - s.img.height / 2 + sp.ay, state.shadow === 'none' ? 0 : 0.3);
  }
  requestAnimationFrame(turntable);
}

function pick(name: string, model: VoxelModel) {
  state.name = name; state.model = model;
  document.querySelectorAll('#models button').forEach((b) => b.classList.toggle('on', (b as HTMLElement).dataset.name === name));
  rebake();
}
// what's drawn in a canvas: [x, y, w, h]
function bounds(c: HTMLCanvasElement) {
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}
// model buttons, each showing its own sprite as big as fits
for (const p of PICKS) {
  const b = document.createElement('button'), c = document.createElement('canvas'), sp = bake(p.make(), { palette: palette(PALETTES[0]), yaw: Math.PI / 5 })[0];
  b.dataset.name = p.name; b.title = p.name;
  const [x, y, w, h] = bounds(sp.img), BW = 60, BH = 40, px = Math.max(1, Math.min(4, Math.floor(Math.min(BW / w, BH / h))));
  const g = crisp(c, BW / px, BH / px, px);
  g.drawImage(sp.img, x, y, w, h, Math.round((BW / px - w) / 2), Math.round((BH / px - h) / 2), w, h);
  b.append(c, Object.assign(document.createElement('span'), { textContent: p.name }));
  b.onclick = () => { $('voxnote').hidden = true; pick(p.name, p.make()); };
  $('models').append(b);
}
// your own .vox
async function loadVox(f: File) {
  const note = $('voxnote'); note.hidden = false;
  try {
    const m = readVox(await f.arrayBuffer());
    if (!m.m.size) throw new Error('that file has no blocks in it');
    note.textContent = `Loaded ${f.name} (${m.m.size.toLocaleString()} blocks).`;
    note.classList.remove('bad');
    pick(f.name.replace(/\.vox$/i, '').replace(/[^\w-]+/g, '_') || 'model', m);
  } catch (e) { note.textContent = `Couldn't read ${f.name}: ${(e as Error).message.replace(/^readVox: /, '')}.`; note.classList.add('bad'); }
}
$<HTMLInputElement>('file').onchange = (e) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) loadVox(f); };
const drop = $('drop');
drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
drop.ondragleave = () => drop.classList.remove('over');
drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer?.files[0]; if (f) loadVox(f); };
// colours
for (const c of PALETTES) {
  const b = document.createElement('button'); b.style.background = hex(c); b.ariaLabel = `Colour ${hex(c)}`;
  b.onclick = () => { state.main = c; document.querySelectorAll('#swatches button').forEach((x) => x.classList.toggle('on', x === b)); rebake(); };
  if (c === state.main) b.classList.add('on');
  $('swatches').append(b);
}
// segmented choices
function seg(id: string, set: (v: string) => void) {
  const el = $(id);
  el.querySelectorAll('button').forEach((b) => (b.onclick = () => { el.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); set(b.dataset.v!); rebake(); }));
}
seg('view', (v) => (state.squash = +v));
seg('shadow', (v) => (state.shadow = v as typeof state.shadow));
Object.values(ui).forEach((el) => el.addEventListener('input', rebake));
// downloads
function save(blob: Blob, name: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
$('dlpng').onclick = () => sheet.image.toBlob((b) => b && save(b, `${state.name}.png`));
$('dljson').onclick = () => save(new Blob([JSON.stringify(sheet.data, null, 2)], { type: 'application/json' }), `${state.name}.json`);
$('dlvox').onclick = () => save(new Blob([writeVox(state.model, palette(state.main)) as BlobPart], { type: 'application/octet-stream' }), `${state.name}.vox`);

// =====================================================================
// The icon row: every item in every colour
// =====================================================================
function icons() {
  // inventory slots: one of each item on top, then one gem model in every colour
  const items: [VoxelModel, number][] = [[M.sword(), PALETTES[1]], [M.potion(), PALETTES[0]], [M.gem(), PALETTES[5]], [M.chest(), 0], [M.mushroom(), 0], [M.potion(), PALETTES[4]], [M.crate(), PALETTES[3]]];
  const gem = M.gem(), cell = 30, gap = 4, n = Math.max(items.length, PALETTES.length), W = n * (cell + gap) - gap, H = cell * 2 + gap;
  const cv = $<HTMLCanvasElement>('iconrow'), room = cv.parentElement!.clientWidth - 64; // (less its padding and border)
  const g = crisp(cv, W, H, Math.max(1, Math.min(4, Math.floor(room / W))));
  const slot = (i: number, row: number, sp: Sprite) => {
    const x = i * (cell + gap), y = row * (cell + gap);
    g.fillStyle = '#23262d'; g.fillRect(x + 1, y, cell - 2, cell); g.fillRect(x, y + 1, cell, cell - 2); // a slot with clipped corners
    g.fillStyle = '#1b1d22'; g.fillRect(x + 2, y + 2, cell - 4, cell - 4);
    const [bx, by, bw, bh] = bounds(sp.img);
    g.globalAlpha = 0.25; g.drawImage(sp.shadow, bx, by, bw, bh, Math.round(x + (cell - bw) / 2), Math.round(y + (cell - bh) / 2), bw, bh); g.globalAlpha = 1;
    g.drawImage(sp.img, bx, by, bw, bh, Math.round(x + (cell - bw) / 2), Math.round(y + (cell - bh) / 2), bw, bh);
  };
  items.forEach(([m, c], i) => slot(i, 0, bake(m, { palette: palette(c || PALETTES[0]), yaw: Math.PI / 5 })[0]));
  PALETTES.forEach((c, i) => slot(i, 1, bake(gem, { palette: palette(c), yaw: Math.PI / 5 })[0]));
}

// =====================================================================
function snippet() {
  const k = (s: string) => `<span class="k">${s}</span>`, s = (v: string) => `<span class="s">${v}</span>`, c = (v: string) => `<span class="c">${v}</span>`;
  const n = ANGLES[+ui.fac.value], opts = [`facings: ${n}`, `palette: palette(0x${state.main.toString(16)})`, state.squash !== 0.5 ? `squash: ${state.squash}` : '', ui.smooth.checked ? '' : 'smooth: false', ui.outline.checked ? '' : 'outline: false'].filter(Boolean).join(', ');
  return [
    `${k('import')} { readVox, bake, facing, spriteSheet, palette } ${k('from')} ${s("'voxel-sprites'")};`,
    ``,
    `${c('// a model from MagicaVoxel (or build one in code with new VoxelModel())')}`,
    `${k('const')} model = readVox(${k('await')} (${k('await')} fetch(${s(`'${state.name}.vox'`)})).arrayBuffer());`,
    `${k('const')} sprites = bake(model, { ${opts} });`,
    ``,
    `${c('// in a browser game: draw the one facing the right way')}`,
    `${k('const')} sp = facing(sprites, heading);`,
    `ctx.drawImage(sp.img, x - sp.ax, y - sp.ay);`,
    ``,
    `${c('// or for any engine: one image and a frame map')}`,
    `${k('const')} { image, data } = spriteSheet(sprites, { name: ${s(`'${state.name}'`)}${state.shadow !== 'merged' ? `, shadow: ${s(`'${state.shadow}'`)}` : ''} });`,
  ].join('\n');
}

$('copy').onclick = () => { navigator.clipboard.writeText('npm i voxel-sprites three'); $('copy').textContent = 'Copied'; setTimeout(() => ($('copy').textContent = 'Copy'), 1400); };
{ const sp = bake(M.chest(), { scale: 1, yaw: Math.PI / 5 })[0], g = $<HTMLCanvasElement>('logo').getContext('2d')!; g.drawImage(sp.img, Math.round(8 - sp.ax), Math.round(13 - sp.ay)); }
addEventListener('resize', () => { village.layout(); turnSize = 0; rebake(); icons(); });
village.start();
(window as unknown as { drawVillageAt: (s: number) => void }).drawVillageAt = village.draw;
rebake();
icons();
requestAnimationFrame(turntable);
