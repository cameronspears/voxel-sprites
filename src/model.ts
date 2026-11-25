// A block model: a sparse grid of coloured blocks, up to 256 each way (as big as MagicaVoxel goes).
import * as THREE from 'three';
import { meshVoxels, dirty, LIN, type MeshRecord } from './mesh.js';

export type Vec3 = [number, number, number];
const N = 256;

export class VoxelModel {
  /** The model's size limit each way, in blocks. */
  static readonly N = N;
  readonly m = new Map<number, number>();
  /** The smallest and largest block positions used so far. */
  readonly min: Vec3 = [1e9, 1e9, 1e9];
  readonly max: Vec3 = [-1e9, -1e9, -1e9];

  private key(x: number, y: number, z: number) { return x + N * (y + N * z); }
  /** The block's colour (0xRRGGBB, or a palette slot), or 0 if empty. */
  get(x: number, y: number, z: number) { return x < 0 || y < 0 || z < 0 || x >= N || y >= N || z >= N ? 0 : this.m.get(this.key(x, y, z)) ?? 0; }
  /** Places one block. Positions are rounded; anything outside 0..255 is ignored. */
  set(x: number, y: number, z: number, c: number) {
    x = Math.round(x); y = Math.round(y); z = Math.round(z);
    if (x < 0 || y < 0 || z < 0 || x >= N || y >= N || z >= N) return;
    this.m.set(this.key(x, y, z), c);
    if (x < this.min[0]) this.min[0] = x; if (y < this.min[1]) this.min[1] = y; if (z < this.min[2]) this.min[2] = z;
    if (x > this.max[0]) this.max[0] = x; if (y > this.max[1]) this.max[1] = y; if (z > this.max[2]) this.max[2] = z;
  }
  /** Removes one block. */
  del(x: number, y: number, z: number) { this.m.delete(this.key(x, y, z)); }
  /** Fills a box, both corners included. The colour can be a function of position; returning 0 leaves a gap. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: number | ((x: number, y: number, z: number) => number)) {
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
      const col = typeof c === 'number' ? c : c(x, y, z);
      if (col) this.set(x, y, z, col);
    }
  }
  /** Calls `f` for every block. */
  each(f: (x: number, y: number, z: number, c: number) => void) {
    for (const [k, c] of this.m) f(k % N, Math.floor(k / N) % N, Math.floor(k / (N * N)), c);
  }

  // The model is meshed once per pivot; another palette only recolours the slot-coloured corners, by
  // the same sums in the same order, so it comes out exactly as meshing again would, at a fraction of the cost.
  private meshed = new Map<string, { geo: THREE.BufferGeometry; rec: MeshRecord } | null>();
  /** The model as a three.js mesh in a palette's colours, `pivot` becoming the origin. Null if empty. */
  geometry(pal: readonly number[], pivot: Vec3, grime = 0): THREE.BufferGeometry | null {
    const pk = pivot.join() + '|' + grime;
    if (!this.meshed.has(pk)) {
      const rec: MeshRecord = { slot: [], v: [], l: [], d: [] };
      const geo = meshVoxels({ x0: this.min[0], y0: this.min[1], z0: this.min[2], x1: this.max[0] + 1, y1: this.max[1] + 1, z1: this.max[2] + 1, jitter: 0.07, grime, offset: [-pivot[0], -pivot[1], -pivot[2]], get: (x, y, z) => this.get(x, y, z), record: rec });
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
