// Run after building. A fresh model on each run keeps cached geometry out of the timings.
import { VoxelModel } from './dist/index.js';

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
