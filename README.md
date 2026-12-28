# Voxel Sprites is retired

I stopped maintaining Voxel Sprites on December 28, 2026. The hosted demo has closed.
You can keep using your installed version.

[Version 0.2.0](https://github.com/cameronspears/voxel-sprites/releases/tag/v0.2.0) is the final release.
You can still [install the package](#install) and [run the demo on your computer](#the-demo).

Voxel Sprites turns block models into pixel art from several angles.
Build a model in code or load a file from [MagicaVoxel](https://ephtracy.github.io).

<p align="center"><img src="media/village.gif" width="840" alt="A pixel-art village with cottages, trees, a well, villagers, hens, and two cars, all made from blocks" /></p>

---

## Who it's for

- **Developers who can't draw.** Build a model once and get matching art for every direction, size and color.
- **Voxel artists.** Load your MagicaVoxel files and get pixel sprites without redrawing anything.
- **Any 2D game with angles:** farming and life sims, city builders, dungeon crawlers, tower defense, racing, strategy.
- **Procedural games.** Generate 500 houses or creatures in code, and they all come out in one consistent style.
- **Icons.** Inventory items, shop goods and menu pictures, in every color from one model.

It works two ways. In a **browser game**, bake sprites at load time and draw them with Canvas, PixiJS or Phaser. For **any other engine**, export a sprite sheet and its frame map in the TexturePacker format: Phaser and PixiJS load it as it is, and Godot, Unity and others load it through their TexturePacker importers.

<p align="center"><img src="media/angles.png" width="992" alt="A car and a villager, each baked from 8 angles" /></p>

## Install

For a new copy, install the final [npm release](https://www.npmjs.com/package/voxel-sprites) and three.js.
npm will warn you that Voxel Sprites is deprecated. The install still works.

```bash
npm install voxel-sprites@0.2.0 three
```

[three.js](https://threejs.org) does the drawing while sprites bake, and is a peer dependency. Nothing else is needed at run time: sprites are plain canvases.

## Quick start

### From a MagicaVoxel file

Put `car.vox` next to your page and add a `<canvas>` element.

```ts
import { readVox, bake, facing } from 'voxel-sprites';

const model = readVox(await (await fetch('car.vox')).arrayBuffer());
const sprites = bake(model, { facings: 16 });

const canvas = document.querySelector('canvas');
if (!canvas) throw new Error('Add a canvas to the page.');
const ctx = canvas.getContext('2d');
if (!ctx) throw new Error('This browser needs a 2D canvas.');
const x = 100, y = 75, heading = 0;
ctx.imageSmoothingEnabled = false;
const sp = facing(sprites, heading);      // radians: 0 = east, clockwise on screen
ctx.globalAlpha = 0.3;
ctx.drawImage(sp.shadow, x - sp.ax, y - sp.ay);
ctx.globalAlpha = 1;
ctx.drawImage(sp.img, x - sp.ax, y - sp.ay);
```

### Built in code

```ts
import { VoxelModel, SLOT, bake, palette } from 'voxel-sprites';

const car = new VoxelModel();                // faces east (+x); y is up
car.box(0, 1, 1, 13, 3, 7, SLOT.MAIN);       // the body, in the palette's main color
car.box(3, 4, 1, 10, 6, 7, SLOT.MAIN);       // the cabin
car.box(3, 6, 1, 10, 6, 7, SLOT.LIGHT);      // the roof, a lighter shade
for (const x of [2, 10]) for (const z of [0, 8]) car.box(x, 0, z, x + 1, 1, z, 0x1c1d20); // wheels

const red = bake(car, { facings: 16, palette: palette(0xa0463a) });
const teal = bake(car, { facings: 16, palette: palette(0x3a8a8a) }); // cheap: same mesh, new colors
```

### A sprite sheet for any engine

```ts
import { spriteSheet } from 'voxel-sprites';

const { image, data } = spriteSheet({ red, teal }, { image: 'units.png' });
// image: one canvas with every frame, trimmed and packed. Save it as units.png.
// data: the frame map (TexturePacker JSON Hash). Save it as units.json.
// Frames are named red_0, red_1, … teal_0, … (0 faces east, then clockwise), each with its anchor.
```

In the [local demo](#the-demo), choose a model or drop in a `.vox` file, set the angles and colors, and download the sheet.

<p align="center"><img src="media/icons.png" width="696" alt="Inventory icons baked from block models: a sword, potions, gems, a chest, a mushroom and a crate, and one gem model in seven colors" /></p>

## The demo

The [demo](demo) includes the village, the sprite sheet maker, and the icon set.
With [Node.js 22.12 or newer](https://nodejs.org/) and Git installed, run these commands.

```bash
git clone https://github.com/cameronspears/voxel-sprites.git
cd voxel-sprites
npm ci
npm run dev
```

Then open [localhost:5201](http://localhost:5201). Press Ctrl+C in the terminal to stop the server.

## API

### `new VoxelModel()`

A sparse grid of blocks, up to 256 each way. A color is `0xRRGGBB`, or a palette slot.

| Method | What it does |
|---|---|
| `set(x, y, z, color)` | Places one block. |
| `box(x0, y0, z0, x1, y1, z1, color)` | Fills a box, both corners included. `color` can be a function `(x, y, z) => color`; return `0` to leave a gap. |
| `get(x, y, z)` | The block's color, or `0` if empty. |
| `del(x, y, z)` | Removes a block. |
| `each(fn)` | Calls `fn(x, y, z, color)` for every block. |
| `min`, `max` | The block bounds used so far. |

### `bake(model, options?)` → `Sprite[]`

One sprite per facing. The first faces east and the rest go clockwise on screen.

| Option | Default | What it does |
|---|---|---|
| `facings` | `1` | How many angles to bake, evenly round the circle. |
| `palette` | blue | Colors for the three slots: `[main, dark, light]`. See `palette()`. |
| `pivot` | middle of the base | The block that becomes the sprite's anchor (`ax`, `ay`). |
| `lit` | `false` | Also bake under the morning, noon and evening suns. See `Sprite.lit`. |
| `yaw` | `0` | Turns the model, in radians, before baking. Use `Math.PI / 4` for buildings on a diamond grid. |
| `tilt` | none | `{ axis: THREE.Vector3, angle }` tips the model over, for a falling tree or a wreck. |
| `scale` | `1` | Below 1 for small icons. |
| `squash` | `0.5` | How flat the ground looks: `0.5` is the classic 2:1 three-quarter view, `1` is top-down. |
| `smooth` | `true` | Smooth shading, or five hard shades dithered where they meet. |
| `outline` | turning things | Deepens the outer pixels for a crisp edge. On by default when `facings > 1` at full size. |
| `grime` | `0` | Walls darken with dirt towards the ground, over this many blocks. |

Call `bake` again after `set`, `box`, or `del` to update the sprites and their shadows.
Changing only the palette reuses the same mesh.

### Export time

A million blocks took 99.398791 ms to export in 0.1.1 and 10.204458 ms in 0.1.2.
Both versions produced the same 4,001,096 bytes. The new writer skips two
temporary lists in memory.

I tested both versions with [the same million-block cube](bench.mjs) on a
16 GB Mac with Node 23.10.0. Each time is the median of 15 runs with the model bounds already known. The timer
excludes disk writes. To try it, run `npm run build`, then
`node --expose-gc bench.mjs --export`.

### Mesh build time

On a 16 GB Mac with Node 23.10.0, a diagonal line of 256 blocks took 265.76 ms to
mesh in 0.1.0 and 1.257 ms in 0.1.1. A solid 32 × 32 × 32 cube took about 8 ms in both.
Sparse models gain the most because the builder skips empty space.

These medians cover the mesh only. After one warm-up, I timed the line seven times and the cube eleven times.
Run `npm run build`, then `node bench.mjs` to [time both shapes](bench.mjs).

### `Sprite`

| Field | What it is |
|---|---|
| `img` | The sprite, as a canvas. |
| `ax`, `ay` | The anchor. Draw at `(x - ax, y - ay)` so the pivot lands on `(x, y)`. |
| `shadow` | The shadow: an even dark silhouette, cast towards the lower right. Draw it first, at about 30% opacity. |
| `lit` | With `lit: true`: `imgs` holds the morning, noon and evening sprites, and `shadows` the morning and evening shadows. Blend the two nearest suns as the day passes. |

### `spriteSheet(sprites, options?)` → `{ image, data }`

Packs one bake's sprites, or several by name (`{ car: carSprites, tree: treeSprites }`), into one image. `data` is a TexturePacker "JSON (Hash)" frame map; save it next to the image. Frames are trimmed to what's drawn and keep their anchors (`pivot`, and `anchor` for PixiJS and Phaser).

| Option | Default | What it does |
|---|---|---|
| `name` | `'sprite'` | Frame names are `${name}_${i}`. With several sets, each set's own name is used. |
| `shadow` | `'merged'` | `'merged'` draws shadows into the frames; `'separate'` adds `_shadow` frames; `'none'` leaves them out. |
| `shadowOpacity` | `0.3` | How dark a merged shadow is. |
| `padding` | `1` | Clear pixels between frames, so filtering never bleeds. |
| `image` | `${name}.png` | The image file name written into the frame map. |

### MagicaVoxel

| Export | What it does |
|---|---|
| `readVox(bytes, { slots?, frame? })` | Reads the visible objects in a .vox file and skips hidden layers. Use `slots` to map a palette index to a color slot, as in `{ 9: SLOT.MAIN }`. |
| `writeVox(model, palette?)` | Writes a model as a .vox file, to open and edit in MagicaVoxel. |

For animations, `readVox(bytes)` reads frame 0. Use `readVox(bytes, { frame: 3 })` for the fourth
frame. Each object keeps its last saved shape and position until its next keyframe.

MagicaVoxel uses z for height. Here, y is up. The renderer treats east (+x) as forward. Use `yaw` to turn the model.

### Helpers

| Export | What it does |
|---|---|
| `facing(sprites, angle)` | The sprite nearest a heading in radians (0 = east, clockwise on screen). |
| `SLOT.MAIN`, `SLOT.DARK`, `SLOT.LIGHT` | Color slots to paint with. |
| `palette(color)` | A three-color palette (main, dark, light) from one color. |
| `scaleColor(color, k)` | A color made darker (`k < 1`) or lighter (`k > 1`). |
| `SUNS` | The morning, noon and evening sun directions, for working out where shadows fall. |
| `meshVoxels(options)`, `rampify(material)` | The lower-level pieces, for rendering blocks in 3D yourself. |

## How it works

1. **Mesh.** Only faces that touch air are kept, and each corner darkens by how many neighbors crowd it (ambient occlusion).
2. **Shade.** A three.js material has its lighting swapped for a five-shade ramp, the way pixel artists shade: warm highlights, cool shadows.
3. **Project.** A three-quarter camera squashes the ground but not height, so sprites sit on a 2:1 map. Shadows are the model flattened along the sun.
4. **Finish.** Every angle draws into one image, which is read back from the GPU once. Each cell then gets a sunlit rim on top, a shaded underside and, optionally, an outline.

## Origin

Voxel Sprites grew out of [Ground Rules](https://ground-rules-xi.vercel.app).
The game uses [its own drawing code](https://github.com/cameronspears/ground-rules/blob/2bfa7939006d680b21a19a91903247e5360e4c91/src/bake.ts) and remains playable.

## License

[MIT](LICENSE) © Cameron Spears. Free for any project, including commercial ones.
