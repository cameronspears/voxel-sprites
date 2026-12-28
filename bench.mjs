// Run after building. A fresh model on each run keeps cached geometry out of the timings.
import { VoxelModel, writeVox } from './dist/index.js';

if (process.argv.includes('--export')) {
  const model = new VoxelModel();
  model.box(0, 0, 0, 99, 99, 99, (x, y, z) => 0x005500 + (x + 2 * y + 3 * z) % 119);
  void model.min; // Measure export with the bounds already known.
  const times = [];
  for (let i = 0; i <= 15; i++) {
    global.gc?.();
    const start = performance.now();
    const vox = writeVox(model);
    if (i) times.push(performance.now() - start);
    if (vox.length !== 4001096) throw new Error('Unexpected file size');
  }
  console.log('1,000,000 blocks', times.sort((a, b) => a - b)[7], 'ms');
  process.exit(0);
}

function measure(name, runs, fill) {
  const times = [];
  for (let i = 0; i <= runs; i++) {
    const model = new VoxelModel();
    fill(model);
    const start = performance.now();
    const mesh = model.geometry([0x456789, 0x745665, 0xe2ff3b], [128, 5, 128], 4);
    if (i) times.push(performance.now() - start);
    mesh.dispose();
  }
  console.log(name, times.sort((a, b) => a - b)[Math.floor(runs / 2)], 'ms');
}

measure('line', 7, model => {
  for (let i = 255; i >= 0; i--) model.set(i, i, i, i % 3 + 1);
});
measure('cube', 11, model => model.box(0, 0, 0, 31, 31, 31, 0x4da799));
