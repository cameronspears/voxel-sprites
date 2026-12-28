// A block model: a sparse grid of colored blocks, up to 256 each way (as big as MagicaVoxel goes).
import * as THREE from 'three';
import { meshVoxels, dirty, LIN, type MeshRecord } from './mesh.js';

export type Vec3 = [number, number, number];
const N = 256;
// key() packs one byte per axis. Read a coordinate without allocating a tuple.
export const xOf = (key: number) => key & 255;
export const yOf = (key: number) => (key >>> 8) & 255;
export const zOf = (key: number) => key >>> 16;

export class VoxelModel {
  /** The model's size limit each way, in blocks. */
  static readonly N = N;
  readonly m = new Map<number, number>();
  private revision = 0;
  private bounds?: { min: Vec3; max: Vec3 };

  /** Changes with the block data, so rendered images can follow edits. */
  get version() { return this.revision; }
  get min() { return this.extent().min; }
  get max() { return this.extent().max; }

  private extent() {
    if (this.bounds) return this.bounds;
    const min: Vec3 = [N, N, N], max: Vec3 = [-1, -1, -1];
    this.each((x, y, z) => {
      if (x < min[0]) min[0] = x; if (y < min[1]) min[1] = y; if (z < min[2]) min[2] = z;
      if (x > max[0]) max[0] = x; if (y > max[1]) max[1] = y; if (z > max[2]) max[2] = z;
    });
    return this.bounds = { min, max };
  }

  private changed() {
    this.revision++;
    this.bounds = undefined;
    if (this.meshed.size) this.meshed.clear();
  }

  private key(x: number, y: number, z: number) { return x + N * (y + N * z); }
  /** The block's color (0xRRGGBB, or a palette slot), or 0 if empty. */
  get(x: number, y: number, z: number) { return x < 0 || y < 0 || z < 0 || x >= N || y >= N || z >= N ? 0 : this.m.get(this.key(x, y, z)) ?? 0; }
  /** Places one block. Positions are rounded; anything outside 0..255 is ignored. */
  set(x: number, y: number, z: number, c: number) {
    x = Math.round(x); y = Math.round(y); z = Math.round(z);
    if (!(x >= 0 && y >= 0 && z >= 0 && x < N && y < N && z < N)) return;
    const key = this.key(x, y, z);
    if (!c) {
      if (this.m.delete(key)) this.changed();
    } else if (this.m.get(key) !== c) {
      this.m.set(key, c);
      this.changed();
    }
  }
  /** Removes one block. */
  del(x: number, y: number, z: number) { this.set(x, y, z, 0); }
  /** Fills a box, both corners included. The color can be a function of position; returning 0 leaves a gap. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: number | ((x: number, y: number, z: number) => number)) {
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
      const col = typeof c === 'number' ? c : c(x, y, z);
      if (col) this.set(x, y, z, col);
    }
  }
  /** Calls `f` for every block. */
  each(f: (x: number, y: number, z: number, c: number) => void) {
    this.m.forEach((c, k) => f(xOf(k), yOf(k), zOf(k), c));
  }

  // Match the dense loop's y, z, x order even when blocks were inserted out of order.
  private occupied(visit: (x: number, y: number, z: number) => void) {
    const positions = new Uint32Array(this.m.size);
    let i = 0;
    this.each((x, y, z) => { positions[i++] = x + N * (z + N * y); });
    for (const k of positions.sort()) visit(k % N, Math.floor(k / (N * N)), Math.floor(k / N) % N);
  }

  // The model is meshed once per pivot; another palette only recolors the slot-colored corners, by
  // the same sums in the same order, so it comes out exactly as meshing again would, at a fraction of the cost.
  private meshed = new Map<string, { geo: THREE.BufferGeometry; rec: MeshRecord } | null>();
  /** The model as a three.js mesh in a palette's colors, `pivot` becoming the origin. Null if empty. */
  geometry(pal: readonly number[], pivot: Vec3, grime = 0): THREE.BufferGeometry | null {
    const pk = pivot.join() + '|' + grime;
    if (!this.meshed.has(pk)) {
      const rec: MeshRecord = { slot: [], v: [], l: [], d: [] };
      const [x0, y0, z0] = this.min, [x, y, z] = this.max;
      const volume = (x - x0 + 1) * (y - y0 + 1) * (z - z0 + 1);
      const geo = meshVoxels({
        x0, y0, z0, x1: x + 1, y1: y + 1, z1: z + 1,
        jitter: 0.07, grime, offset: [-pivot[0], -pivot[1], -pivot[2]], record: rec,
        get: (x, y, z) => this.get(x, y, z),
        // Dense models are cheaper to scan than to sort.
        each: volume > this.m.size * 8 ? (visit) => this.occupied(visit) : undefined,
      });
      this.meshed.set(pk, geo ? { geo, rec } : null);
    }
    const m = this.meshed.get(pk);
    if (!m) return null;
    const base = m.geo, rec = m.rec, col = new Float32Array(base.getAttribute('color').array as Float32Array);
    for (let k = 0; k < rec.slot.length; k++) {
      const sl = rec.slot[k]; if (!sl) continue;
      const c = pal[sl - 1], v = rec.v[k], l = rec.l[k], [r, gg, b] = dirty(LIN[(c >> 16) & 255] * v, LIN[(c >> 8) & 255] * v, LIN[c & 255] * v, rec.d[k]);
      col[k * 3] = r * l; col[k * 3 + 1] = gg * l; col[k * 3 + 2] = b * l;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', base.getAttribute('position')); geo.setAttribute('normal', base.getAttribute('normal'));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(base.getIndex());
    geo.boundingSphere = base.boundingSphere;
    return geo;
  }
}
