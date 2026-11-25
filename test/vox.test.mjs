// Reading other people's .vox files is where a quiet break would hurt: these build files by hand,
// to the published format, and check what comes back. Run with `npm test` (after `npm run build`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VoxelModel, readVox, writeVox, SLOT } from '../dist/index.js';

// a .vox file from chunks: [id, contentBytes]
const i32 = (v) => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255];
const str = (s) => [...i32(s.length), ...[...s].map((c) => c.charCodeAt(0))];
const dict = (d) => [...i32(Object.keys(d).length), ...Object.entries(d).flatMap(([k, v]) => [...str(k), ...str(v)])];
const tag = (t) => [...t].map((c) => c.charCodeAt(0));
const chunk = (id, content) => [...tag(id), ...i32(content.length), ...i32(0), ...content];
const file = (...chunks) => { const body = chunks.flat(); return new Uint8Array([...tag('VOX '), ...i32(150), ...tag('MAIN'), ...i32(0), ...i32(body.length), ...body]); };
const blocks = (m) => { const out = []; m.each((x, y, z, c) => out.push([x, y, z, c].join())); return out.sort(); };

test('round trip: a model written and read back is the same model', () => {
  const m = new VoxelModel();
  m.box(0, 0, 0, 5, 2, 3, 0x8a4a26); m.box(1, 3, 1, 4, 6, 2, 0xc4bdab); m.set(2, 7, 1, 0x101010);
  assert.deepEqual(blocks(readVox(writeVox(m))), blocks(m));
});

test('palette slots are written in the palette and can be read back as slots', () => {
  const m = new VoxelModel(); m.box(0, 0, 0, 2, 0, 0, SLOT.MAIN);
  const vox = writeVox(m, [0x336699, 0x112233, 0x6699cc]);
  assert.deepEqual(blocks(readVox(vox)), ['0,0,0,3368601', '1,0,0,3368601', '2,0,0,3368601']);
  assert.deepEqual(blocks(readVox(vox, { slots: { 1: SLOT.MAIN } })), blocks(m));
});

test('axes: MagicaVoxel z is up, and its y runs away from you', () => {
  // one model: a block at the bottom front and one stacked above it at the back
  const m = readVox(file(chunk('SIZE', [...i32(1), ...i32(2), ...i32(2)]), chunk('XYZI', [...i32(2), 0, 0, 0, 1, 0, 1, 1, 1])));
  assert.deepEqual(blocks(m), ['0,0,1,16777215', '0,1,0,16777215']); // (no RGBA: MagicaVoxel's default palette, where 1 is white)
});

test('scenes: each model is moved and turned as MagicaVoxel shows it', () => {
  const line = [chunk('SIZE', [...i32(3), ...i32(1), ...i32(1)]), chunk('XYZI', [...i32(3), 0, 0, 0, 2, 1, 0, 0, 2, 2, 0, 0, 2])];
  const rgba = chunk('RGBA', Array.from({ length: 256 }, (_, i) => (i === 1 ? [255, 0, 0, 255] : [0, 0, 0, 255])).flat());
  const scene = [
    chunk('nTRN', [...i32(0), ...dict({}), ...i32(1), ...i32(-1), ...i32(-1), ...i32(1), ...dict({})]),
    chunk('nGRP', [...i32(1), ...dict({}), ...i32(2), ...i32(2), ...i32(4)]),
    chunk('nTRN', [...i32(2), ...dict({}), ...i32(3), ...i32(-1), ...i32(0), ...i32(1), ...dict({ _t: '10 0 0' })]),
    chunk('nSHP', [...i32(3), ...dict({}), ...i32(1), ...i32(0), ...dict({})]),
    chunk('nTRN', [...i32(4), ...dict({}), ...i32(5), ...i32(-1), ...i32(0), ...i32(1), ...dict({ _r: '17' })]), // a quarter turn about z
    chunk('nSHP', [...i32(5), ...dict({}), ...i32(1), ...i32(0), ...dict({})]),
  ];
  const m = readVox(file(...line, rgba, ...scene));
  // the turned copy runs along MagicaVoxel's y (our z) at x = 0; the moved one along x around x = 10
  assert.deepEqual(blocks(m), ['0,0,0,16711680', '0,0,1,16711680', '0,0,2,16711680', '10,0,1,16711680', '11,0,1,16711680', '9,0,1,16711680'].sort());
});

test('rejects files that are not .vox, and models too big to bake', () => {
  assert.throws(() => readVox(new Uint8Array(40)), /not a MagicaVoxel/);
  const big = file(chunk('SIZE', [...i32(1), ...i32(1), ...i32(1)]), chunk('XYZI', [...i32(1), 0, 0, 0, 1]), chunk('SIZE', [...i32(1), ...i32(1), ...i32(1)]), chunk('XYZI', [...i32(1), 0, 0, 0, 1]),
    chunk('nTRN', [...i32(0), ...dict({}), ...i32(1), ...i32(-1), ...i32(-1), ...i32(1), ...dict({})]), chunk('nGRP', [...i32(1), ...dict({}), ...i32(2), ...i32(2), ...i32(4)]),
    chunk('nTRN', [...i32(2), ...dict({}), ...i32(3), ...i32(-1), ...i32(0), ...i32(1), ...dict({ _t: '0 0 0' })]), chunk('nSHP', [...i32(3), ...dict({}), ...i32(1), ...i32(0), ...dict({})]),
    chunk('nTRN', [...i32(4), ...dict({}), ...i32(5), ...i32(-1), ...i32(0), ...i32(1), ...dict({ _t: '300 0 0' })]), chunk('nSHP', [...i32(5), ...dict({}), ...i32(1), ...i32(1), ...dict({})]));
  assert.throws(() => readVox(big), /the most is 256/);
});
