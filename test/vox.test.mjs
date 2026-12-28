// Reading other people's .vox files is where a quiet break would hurt: these build files by hand,
// to the published format, and check what comes back. Run with `npm test` (after `npm run build`).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VoxelModel, meshVoxels, readVox, writeVox, SLOT } from '../dist/index.js';

// a .vox file from chunks: [id, contentBytes]
const i32 = (v) => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255];
const str = (s) => [...i32(s.length), ...[...s].map((c) => c.charCodeAt(0))];
const dict = (d) => [...i32(Object.keys(d).length), ...Object.entries(d).flatMap(([k, v]) => [...str(k), ...str(v)])];
const tag = (t) => [...t].map((c) => c.charCodeAt(0));
const chunk = (id, content) => [...tag(id), ...i32(content.length), ...i32(0), ...content];
const file = (...chunks) => { const body = chunks.flat(); return new Uint8Array([...tag('VOX '), ...i32(150), ...tag('MAIN'), ...i32(0), ...i32(body.length), ...body]); };
const blocks = (m) => { const out = []; m.each((x, y, z, c) => out.push([x, y, z, c].join())); return out.sort(); };

test('editing a model updates its faces, colors, and bounds', () => {
  const m = new VoxelModel();
  const mesh = () => m.geometry([0xff0000], [0, 0, 0]);
  assert.equal(mesh(), null);
  m.set(0, 1, 0, SLOT.MAIN);
  const red = mesh();
  assert.equal(red.index.count, 36);
  m.set(0, 1, 0, 0x00ff00);
  assert.notDeepEqual(mesh().attributes.color.array, red.attributes.color.array);
  m.set(1, 1, 0, SLOT.MAIN);
  assert.equal(mesh().index.count, 60);
  m.del(256, 0, 0); // outside the model, even though its packed key matches (0, 1, 0)
  assert.equal(m.get(0, 1, 0), 0x00ff00);
  m.del(0, 1, 0);
  assert.deepEqual(m.min, [1, 1, 0]);
  assert.equal(mesh().index.count, 36);
  m.del(1, 1, 0);
  assert.equal(mesh(), null);
});

test('sparse models keep the same faces and shading as a full scan', () => {
  const m = new VoxelModel();
  m.set(20, 7, 8, 0xff7722);
  m.box(0, 0, 0, 2, 0, 1, 0xdddddd);
  m.set(1, 1, 0, 0x456789);
  const sparse = m.geometry([], [0, 0, 0], 3);
  const full = meshVoxels({ x0: 0, y0: 0, z0: 0, x1: 21, y1: 8, z1: 9,
    jitter: 0.07, grime: 3, get: (x, y, z) => m.get(x, y, z) });
  for (const key of ['position', 'normal', 'color'])
    assert.deepEqual(sparse.attributes[key].array, full.attributes[key].array);
  assert.deepEqual(sparse.index.array, full.index.array);
});

test('round trip: a model written and read back is the same model', () => {
  const m = new VoxelModel();
  m.box(0, 0, 0, 5, 2, 3, 0x8a4a26); m.box(1, 3, 1, 4, 6, 2, 0xc4bdab); m.set(2, 7, 1, 0x101010);
  assert.deepEqual(blocks(readVox(writeVox(m))), blocks(m));
});

test('export preserves all three axes at the grid edges and checks the color limit', () => {
  const m = new VoxelModel();
  assert.equal(writeVox(m).length, 1096);
  m.set(0, 255, 0, 0x112233);
  m.set(255, 0, 255, 0x445566);
  const vox = writeVox(m);
  assert.deepEqual([...vox.slice(60, 68)], [0, 255, 255, 1, 255, 0, 0, 2]);
  assert.deepEqual(blocks(readVox(vox)), blocks(m));
  m.box(0, 0, 0, 255, 0, 0, x => 0x100 + x);
  assert.throws(() => writeVox(m), /255 colours/);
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

const block = (color) => [
  chunk('SIZE', [...i32(1), ...i32(1), ...i32(1)]),
  chunk('XYZI', [...i32(1), 0, 0, 0, color]),
];
const transform = (id, child, layer = -1, attrs = {}, frames = [{}]) =>
  chunk('nTRN', [...i32(id), ...dict(attrs), ...i32(child), ...i32(-1), ...i32(layer), ...i32(frames.length), ...frames.flatMap(dict)]);
const shape = (id, keys) =>
  chunk('nSHP', [...i32(id), ...dict({}), ...i32(keys.length), ...keys.flatMap(([model, frame]) => [...i32(model), ...dict({ _f: frame })])]);

test('hidden objects and layers stay out of the model and its bounds', () => {
  const scene = file(...block(1), transform(0, 1),
    chunk('nGRP', [...i32(1), ...dict({}), ...i32(3), ...i32(2), ...i32(4), ...i32(6)]),
    transform(2, 3, 0), shape(3, [[0, '0']]),
    transform(4, 5, 1, {}, [{ _t: '300 0 0' }]), shape(5, [[0, '0']]),
    transform(6, 7, 0, { _hidden: '1' }, [{ _t: '10 0 0' }]), shape(7, [[0, '0']]),
    chunk('LAYR', [...i32(1), ...dict({ _hidden: '1' }), ...i32(-1)]));
  assert.deepEqual(blocks(readVox(scene)), ['0,0,0,16777215']);
});

test('selects one animation frame in old packs and holds each scene key until the next one', () => {
  const models = [...block(1), ...block(2)];
  const pack = file(chunk('PACK', i32(2)), ...models);
  const opts = { slots: { 1: SLOT.MAIN, 2: SLOT.DARK } };
  assert.equal(readVox(pack, opts).get(0, 0, 0), SLOT.MAIN);
  assert.equal(readVox(pack, { ...opts, frame: 1 }).get(0, 0, 0), SLOT.DARK);
  const scene = file(...models, transform(0, 1),
    chunk('nGRP', [...i32(1), ...dict({}), ...i32(2), ...i32(2), ...i32(4)]),
    transform(2, 3), shape(3, [[0, '0']]),
    transform(4, 5, 0, {}, [{ _f: '0', _t: '1 0 0' }, { _f: '2', _t: '4 0 0' }]),
    shape(5, [[0, '0'], [1, '3']]));
  for (const [frame, x, color] of [[0, 1, SLOT.MAIN], [2, 4, SLOT.MAIN], [3, 4, SLOT.DARK], [9, 4, SLOT.DARK]]) {
    const m = readVox(scene, { ...opts, frame });
    assert.equal(m.m.size, 2);
    assert.equal(m.get(x, 0, 0), color);
  }
  assert.throws(() => readVox(pack, { frame: -1 }), /frame/);
});

test('stops at damaged chunks and broken scene links instead of returning a partial model', () => {
  const model = block(1);
  for (const broken of [
    file(...model).slice(0, -1), file(model[0]), file(...model, chunk('RGBA', [1])),
    file(model[0], chunk('XYZI', [...i32(2), 0, 0, 0, 1])),
    file(...model, chunk('PACK', i32(2))), file(...model, chunk('nGRP', [...i32(0), ...i32(-1)])),
    file(...model, transform(0, 1)), file(...model, transform(0, 0)),
    file(...model, transform(0, 1), shape(1, [[2, '0']])),
  ]) assert.throws(() => readVox(broken), /missing or damaged/);
});

test('rejects files that are not .vox, and models too big to bake', () => {
  assert.throws(() => readVox(new Uint8Array(40)), /not a MagicaVoxel/);
  const big = file(chunk('SIZE', [...i32(1), ...i32(1), ...i32(1)]), chunk('XYZI', [...i32(1), 0, 0, 0, 1]), chunk('SIZE', [...i32(1), ...i32(1), ...i32(1)]), chunk('XYZI', [...i32(1), 0, 0, 0, 1]),
    chunk('nTRN', [...i32(0), ...dict({}), ...i32(1), ...i32(-1), ...i32(-1), ...i32(1), ...dict({})]), chunk('nGRP', [...i32(1), ...dict({}), ...i32(2), ...i32(2), ...i32(4)]),
    chunk('nTRN', [...i32(2), ...dict({}), ...i32(3), ...i32(-1), ...i32(0), ...i32(1), ...dict({ _t: '0 0 0' })]), chunk('nSHP', [...i32(3), ...dict({}), ...i32(1), ...i32(0), ...dict({})]),
    chunk('nTRN', [...i32(4), ...dict({}), ...i32(5), ...i32(-1), ...i32(0), ...i32(1), ...dict({ _t: '300 0 0' })]), chunk('nSHP', [...i32(5), ...dict({}), ...i32(1), ...i32(1), ...dict({})]));
  assert.throws(() => readVox(big), /the most is 256/);
});
