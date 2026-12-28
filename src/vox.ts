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
  /** Show the last keyframe at or before this frame. Defaults to 0. */
  frame?: number;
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
  checkVox(Number.isInteger(b) && b >= 0 && b < 128 && i0 < 3 && i1 < 3 && i0 !== i1, 'rotation');
  m[i0] = b & 16 ? -1 : 1; m[3 + i1] = b & 32 ? -1 : 1; m[6 + i2] = b & 64 ? -1 : 1;
  return m;
}

type Attributes = Record<string, string>;
type SceneNode =
  | { kind: 'nTRN'; child: number; layer: number; hidden: boolean; r: Mat; t: number[] }
  | { kind: 'nGRP'; children: number[] }
  | { kind: 'nSHP'; model: number };

function checkVox(ok: unknown, part: string): asserts ok {
  if (!ok) throw new Error('readVox: missing or damaged ' + part);
}

// A bad length must never move the cursor backwards or into the next chunk.
function chunkReader(bytes: Uint8Array, dv: DataView, id: string, pos: number, end: number) {
  const int = () => {
    checkVox(pos + 4 <= end, id);
    const value = dv.getInt32(pos, true);
    pos += 4;
    return value;
  };
  const count = () => {
    const n = int();
    checkVox(n >= 0 && n <= (end - pos) / 4, id);
    return n;
  };
  const str = () => {
    const n = int();
    checkVox(n >= 0 && pos + n <= end, id);
    const s = new TextDecoder().decode(bytes.subarray(pos, pos + n));
    pos += n;
    return s;
  };
  const dict = () => {
    const d: Attributes = Object.create(null);
    for (let n = count(); n > 0; n--) d[str()] = str();
    return d;
  };
  return { int, count, dict };
}

// Both transforms and shapes can have keyframes. Use the latest key up to
// the requested frame, or the first key if the animation starts later.
function keyframe(r: ReturnType<typeof chunkReader>, kind: 'nTRN' | 'nSHP', frame: number) {
  const count = r.count();
  checkVox(count > 0, kind);
  type Key = { index: number; attrs: Attributes; model: number };
  let first: Key | undefined, latest: Key | undefined;
  for (let i = 0; i < count; i++) {
    const model = kind === 'nSHP' ? r.int() : 0;
    const attrs = r.dict(), index = Number(attrs._f ?? i);
    checkVox(Number.isSafeInteger(index) && index >= 0, kind);
    const key = { index, attrs, model };
    if (!first || index < first.index) first = key;
    if (index <= frame && (!latest || index > latest.index)) latest = key;
  }
  return latest ?? first!;
}

/** Read visible models from a MagicaVoxel scene at one frame. */
export function readVox(data: ArrayBuffer | Uint8Array, opts: VoxReadOptions = {}): VoxelModel {
  const frame = opts.frame ?? 0;
  if (!Number.isSafeInteger(frame) || frame < 0) throw new Error('readVox: choose a whole frame number starting at 0');
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o: number) => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
  if (bytes.length < 20 || tag(0) !== 'VOX ') throw new Error('readVox: not a MagicaVoxel .vox file');
  checkVox(tag(8) === 'MAIN' && dv.getInt32(12, true) === 0 && dv.getInt32(16, true) === bytes.length - 20, 'MAIN chunk');

  const sizes: number[][] = [], voxels: Uint8Array[] = [];
  let palette = DEFAULT_PALETTE;
  let pack: number | undefined;
  const nodes = new Map<number, SceneNode>(), hiddenLayers = new Set<number>();
  for (let o = 20; o < bytes.length;) {
    checkVox(o + 12 <= bytes.length, 'chunk header');
    const id = tag(o), n = dv.getInt32(o + 4, true), kids = dv.getInt32(o + 8, true);
    const c = o + 12, end = c + n;
    checkVox(n >= 0 && kids >= 0 && end + kids <= bytes.length, 'chunk length');
    const r = chunkReader(bytes, dv, id, c, end);
    if (id === 'PACK') {
      pack = r.int();
      checkVox(pack > 0, 'PACK');
    } else if (id === 'SIZE') {
      const size = [r.int(), r.int(), r.int()];
      checkVox(sizes.length === voxels.length && size.every(v => v > 0), 'SIZE');
      sizes.push(size);
    } else if (id === 'XYZI') {
      const size = sizes[voxels.length], count = r.count();
      checkVox(size && n === 4 + count * 4, 'XYZI');
      const v = bytes.subarray(c + 4, end);
      for (let i = 0; i < v.length; i += 4) {
        checkVox(v[i] < size[0] && v[i + 1] < size[1] && v[i + 2] < size[2] && v[i + 3] !== 0, 'voxel');
      }
      voxels.push(v);
    } else if (id === 'RGBA') {
      checkVox(n === 1024, 'palette');
      palette = [0];
      for (let i = c; i < end - 4; i += 4) palette.push((bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2]);
    } else if (id === 'LAYR') {
      const layer = r.int();
      if (r.dict()._hidden === '1') hiddenLayers.add(layer);
    } else if (id === 'nTRN' || id === 'nGRP' || id === 'nSHP') {
      const nid = r.int(), attrs = r.dict();
      checkVox(!nodes.has(nid), 'scene node');
      if (id === 'nTRN') {
        const child = r.int();
        r.int(); // reserved
        const layer = r.int(), f = keyframe(r, id, frame).attrs;
        const t = f._t ? f._t.trim().split(/\s+/).map(Number) : [0, 0, 0];
        checkVox(t.length === 3 && t.every(Number.isSafeInteger), 'translation');
        nodes.set(nid, { kind: id, child, layer, hidden: attrs._hidden === '1', r: f._r ? rotation(+f._r) : IDENTITY, t });
      } else if (id === 'nGRP') {
        const children = Array.from({ length: r.count() }, r.int);
        nodes.set(nid, { kind: id, children });
      } else {
        nodes.set(nid, { kind: id, model: keyframe(r, id, frame).model });
      }
    }
    o = end + kids;
  }
  checkVox(sizes.length === voxels.length, 'XYZI');
  checkVox(pack === undefined || pack === voxels.length, 'PACK');

  // Every visible voxel in world space (MagicaVoxel's z points up).
  const out: [number, number, number, number][] = [];
  const place = (m: number, rot: Mat, t: number[]) => {
    checkVox(sizes[m], 'model');
    const [sx, sy, sz] = sizes[m], v = voxels[m], h = [Math.floor(sx / 2), Math.floor(sy / 2), Math.floor(sz / 2)];
    for (let i = 0; i < v.length; i += 4) {
      const p = apply(rot, [v[i] - h[0], v[i + 1] - h[1], v[i + 2] - h[2]]);
      out.push([p[0] + t[0], p[1] + t[1], p[2] + t[2], v[i + 3]]);
    }
  };
  const ancestors = new Set<number>();
  const walk = (id: number, rot: Mat, t: number[]) => {
    const node = nodes.get(id);
    checkVox(node && !ancestors.has(id), 'scene tree');
    ancestors.add(id);
    if (node.kind === 'nTRN') {
      if (!node.hidden && !hiddenLayers.has(node.layer)) {
        const tt = apply(rot, node.t);
        walk(node.child, mul(rot, node.r), [t[0] + tt[0], t[1] + tt[1], t[2] + tt[2]]);
      }
    } else if (node.kind === 'nGRP') {
      for (const c of node.children) walk(c, rot, t);
    } else place(node.model, rot, t);
    ancestors.delete(id);
  };
  if (nodes.size) walk(0, IDENTITY, [0, 0, 0]);
  // Before scene nodes, a PACK animation stored one full model per frame.
  else if (pack) place(Math.min(frame, pack - 1), IDENTITY, [0, 0, 0]);
  else voxels.forEach((_, m) => place(m, IDENTITY, [0, 0, 0]));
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
