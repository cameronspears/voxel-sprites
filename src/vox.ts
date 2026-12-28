// MagicaVoxel (.vox) files in and out, so models made in the most popular free voxel editor can be
// baked, and models made in code can be opened and edited there. The format is public:
// https://github.com/ephtracy/voxel-model/blob/master/MagicaVoxel-file-format-vox.txt
import { VoxelModel, xOf, yOf, zOf } from './model.js';

/** MagicaVoxel's built-in palette, used when a file has none (entry i is colour index i; 0 is empty). */
const DEFAULT_PALETTE: number[] = (() => {
  const p = [0], v = [0xff, 0xcc, 0x99, 0x66, 0x33, 0x00], ramp = [0xee, 0xdd, 0xbb, 0xaa, 0x88, 0x77, 0x55, 0x44, 0x22, 0x11];
  for (const r of v) for (const g of v) for (const b of v) if (r | g | b) p.push((r << 16) | (g << 8) | b);
  for (const k of ramp) p.push(k << 16);
  for (const k of ramp) p.push(k << 8);
  for (const k of ramp) p.push(k);
  for (const k of ramp) p.push((k << 16) | (k << 8) | k);
  return p;
})();

export interface VoxReadOptions {
  /** Colour indexes (1–255, as numbered in MagicaVoxel's palette) to bake in a palette slot instead, e.g. `{ 9: SLOT.MAIN }`. */
  slots?: Record<number, number>;
}

type Mat = number[]; // a 3x3 rotation, row by row
const IDENTITY: Mat = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const mul = (a: Mat, b: Mat): Mat => [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]));
const apply = (m: Mat, v: number[]) => [0, 1, 2].map((r) => m[r * 3] * v[0] + m[r * 3 + 1] * v[1] + m[r * 3 + 2] * v[2]);
// A packed rotation: bits 0-1 and 2-3 say which column is non-zero in rows 0 and 1, bits 4-6 the signs of rows 0-2
function rotation(b: number): Mat {
  const i0 = b & 3, i1 = (b >> 2) & 3, i2 = 3 - i0 - i1, m = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  m[i0] = b & 16 ? -1 : 1; m[3 + i1] = b & 32 ? -1 : 1; m[6 + i2] = b & 64 ? -1 : 1;
  return m;
}

/** Reads a MagicaVoxel .vox file into a model. A scene of several models is put together as MagicaVoxel shows it. */
export function readVox(data: ArrayBuffer | Uint8Array, opts: VoxReadOptions = {}): VoxelModel {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o: number) => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
  if (bytes.length < 20 || tag(0) !== 'VOX ') throw new Error('readVox: not a MagicaVoxel .vox file');
  const sizes: number[][] = [], voxels: Uint8Array[] = [];
  let palette = DEFAULT_PALETTE;
  const nodes = new Map<number, { kind: string; child?: number; children?: number[]; models?: number[]; r?: Mat; t?: number[] }>();
  // a chunk's content is read with a small cursor
  const reader = (o: number) => {
    const int = () => { const v = dv.getInt32(o, true); o += 4; return v; };
    const str = () => { const n = int(), s = new TextDecoder().decode(bytes.subarray(o, o + n)); o += n; return s; };
    const dict = () => { const d: Record<string, string> = {}; for (let n = int(); n > 0; n--) { const k = str(); d[k] = str(); } return d; };
    return { int, dict };
  };
  // walk the chunks inside MAIN (they're all flat: MAIN is the only parent)
  for (let o = 20; o + 12 <= bytes.length;) {
    const id = tag(o), n = dv.getInt32(o + 4, true), kids = dv.getInt32(o + 8, true), c = o + 12, r = reader(c);
    if (id === 'SIZE') sizes.push([r.int(), r.int(), r.int()]);
    else if (id === 'XYZI') { const count = r.int(); voxels.push(bytes.subarray(c + 4, c + 4 + count * 4)); }
    else if (id === 'RGBA') { palette = [0]; for (let i = 0; i < 255; i++) palette.push((bytes[c + i * 4] << 16) | (bytes[c + i * 4 + 1] << 8) | bytes[c + i * 4 + 2]); }
    else if (id === 'nTRN') {
      const nid = r.int(); r.dict(); const child = r.int(); r.int(); r.int(); const frames = r.int(), f = frames > 0 ? r.dict() : {};
      nodes.set(nid, { kind: 'trn', child, r: f._r ? rotation(+f._r) : IDENTITY, t: f._t ? f._t.split(' ').map(Number) : [0, 0, 0] });
    } else if (id === 'nGRP') { const nid = r.int(); r.dict(); const children: number[] = []; for (let k = r.int(); k > 0; k--) children.push(r.int()); nodes.set(nid, { kind: 'grp', children }); }
    else if (id === 'nSHP') { const nid = r.int(); r.dict(); const models: number[] = []; for (let k = r.int(); k > 0; k--) { models.push(r.int()); r.dict(); } nodes.set(nid, { kind: 'shp', models }); }
    o = id === 'MAIN' ? c + n : c + n + kids;
  }
  // every voxel in world space (MagicaVoxel's: z up)
  const out: [number, number, number, number][] = [];
  const place = (m: number, rot: Mat, t: number[]) => {
    const [sx, sy, sz] = sizes[m], v = voxels[m], h = [Math.floor(sx / 2), Math.floor(sy / 2), Math.floor(sz / 2)];
    for (let i = 0; i < v.length; i += 4) { const p = apply(rot, [v[i] - h[0], v[i + 1] - h[1], v[i + 2] - h[2]]); out.push([p[0] + t[0], p[1] + t[1], p[2] + t[2], v[i + 3]]); }
  };
  const walk = (id: number, rot: Mat, t: number[]) => {
    const n = nodes.get(id); if (!n) return;
    if (n.kind === 'trn') { const tt = apply(rot, n.t!); walk(n.child!, mul(rot, n.r!), [t[0] + tt[0], t[1] + tt[1], t[2] + tt[2]]); }
    else if (n.kind === 'grp') for (const c of n.children!) walk(c, rot, t);
    else for (const m of n.models!) if (sizes[m]) place(m, rot, t);
  };
  if (nodes.has(0)) walk(0, IDENTITY, [0, 0, 0]);
  else voxels.forEach((v, m) => { const [sx, sy, sz] = sizes[m]; for (let i = 0; i < v.length; i += 4) out.push([v[i] - Math.floor(sx / 2), v[i + 1] - Math.floor(sy / 2), v[i + 2] - Math.floor(sz / 2), v[i + 3]]); }); // (an old file: no scene, one or more models at the origin)
  if (!out.length) return new VoxelModel();
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of out) for (let k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; }
  if (hi.some((v, k) => v - lo[k] >= VoxelModel.N)) throw new Error(`readVox: the model is ${hi.map((v, k) => v - lo[k] + 1).join('×')} blocks; the most is ${VoxelModel.N} each way`);
  // into the model's frame: x stays, MagicaVoxel's z becomes up (y), and its y (away from you) becomes -z
  const model = new VoxelModel(), slots = opts.slots ?? {};
  for (const [x, y, z, i] of out) {
    let c = slots[i] ?? palette[i];
    if (slots[i] === undefined && c <= 3) c = 0x010101; // (0 means empty and 1-3 are palette slots: keep near-blacks black)
    model.set(x - lo[0], z - lo[2], hi[1] - y, c);
  }
  return model;
}

/** Writes a model as a MagicaVoxel .vox file, to open and edit there. Palette slots are written in `palette`'s colours. */
export function writeVox(model: VoxelModel, palette: readonly number[] = [0x4a78a8, 0x2e4a68, 0x5c96d2]): Uint8Array {
  const count = model.m.size, bytes = count * 4;
  // File and MAIN (20), SIZE (24), XYZI header and count (16), RGBA (1036).
  const out = new Uint8Array(20 + 24 + 16 + bytes + 1036);
  const view = new DataView(out.buffer);
  let at = 0;
  const i32 = (v: number) => { view.setUint32(at, v, true); at += 4; };
  const id = (t: string) => { for (const ch of t) out[at++] = ch.charCodeAt(0); };
  const chunk = (t: string, n: number) => { id(t); i32(n); i32(0); };

  id('VOX '); i32(150); id('MAIN'); i32(0); i32(out.length - 20);
  const lo = model.min, hi = model.max;
  chunk('SIZE', 12);
  for (const k of [0, 2, 1]) i32(count ? hi[k] - lo[k] + 1 : 1);

  chunk('XYZI', 4 + bytes); i32(count);
  const colours: number[] = [], index = new Map<number, number>();
  model.m.forEach((c, key) => {
    if (c >= 1 && c <= 3) c = palette[c - 1];
    let i = index.get(c);
    if (i === undefined) {
      if (colours.length === 255) throw new Error('writeVox: a .vox file holds at most 255 colours');
      i = colours.push(c);
      index.set(c, i);
    }
    // MagicaVoxel uses x, depth, up.
    out[at++] = xOf(key) - lo[0];
    out[at++] = hi[2] - zOf(key);
    out[at++] = yOf(key) - lo[1];
    out[at++] = i;
  });
  chunk('RGBA', 1024);
  for (let i = 0; i < 256; i++) {
    const c = colours[i] ?? 0;
    out[at++] = c >> 16; out[at++] = c >> 8; out[at++] = c; out[at++] = 255;
  }
  return out;
}
