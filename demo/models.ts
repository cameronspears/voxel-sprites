// The demo's models, built from blocks in code. Every model faces +x (east). SLOT colours take the
// palette you pick.
import { VoxelModel, SLOT, scaleColor, hash3 } from '../src';

const { MAIN, DARK, LIGHT } = SLOT;
const IRON = 0x2a2c31, STEEL = 0x5d6168, GLASS = 0x2a3a58, LAMP = 0xffd98a;

/** A little tank: tracks, a hull in the palette, a turret and a gun. */
export function tank() {
  const m = new VoxelModel();
  for (const z of [0, 9]) { // tracks, with wheels picked out along the side
    m.box(0, 0, z, 15, 2, z + 2, IRON);
    for (let x = 1; x < 15; x += 3) m.set(x, 1, z === 0 ? 0 : 11, STEEL);
  }
  m.box(1, 3, 1, 14, 4, 10, MAIN);          // hull
  m.box(13, 3, 2, 15, 3, 9, DARK);          // sloped nose
  m.box(1, 5, 2, 3, 5, 9, DARK);            // engine deck
  m.box(5, 5, 3, 10, 7, 8, MAIN);           // turret
  m.box(6, 8, 4, 9, 8, 7, LIGHT);           // turret roof
  m.box(11, 6, 5, 20, 6, 6, STEEL);         // gun
  m.box(20, 6, 5, 21, 7, 6, IRON);          // muzzle
  m.set(7, 9, 4, IRON); m.set(7, 10, 4, IRON); // aerial
  return m;
}

/** A cottage with a tiled roof, a chimney and a lit window. */
export function cottage() {
  const m = new VoxelModel(), W = 0xd8cbb0, Wd = 0xb8a98a, ROOF = 0x9a4a32, TIMBER = 0x5a4130;
  m.box(0, 0, 0, 19, 0, 15, 0x8a8478);                                   // stone footing
  m.box(1, 1, 1, 18, 8, 14, (x, y, z) => (x === 1 || x === 18) && (z === 1 || z === 14) ? TIMBER : y === 8 ? TIMBER : hash3(x, y, z) < 0.12 ? Wd : W);
  for (let y = 0; y <= 7; y++) m.box(0, 9 + y, 1 + y, 19, 9 + y, 14 - y, (x, _y, z) => z === 1 + y || z === 14 - y ? (x % 2 ? ROOF : scaleColor(ROOF, 0.85)) : 0); // roof
  m.box(1, 9, 2, 18, 15, 13, (x, y, z) => (x === 1 || x === 18) && z > 1 + (y - 9) && z < 14 - (y - 9) ? W : 0); // gable ends
  m.box(0, 16, 7, 19, 16, 8, scaleColor(ROOF, 0.7));                     // ridge
  m.box(14, 12, 3, 16, 19, 5, 0x7a7068); m.box(14, 20, 3, 16, 20, 5, IRON); // chimney
  m.box(19, 1, 6, 19, 5, 9, TIMBER);                                     // door
  m.box(19, 4, 11, 19, 6, 12, LAMP); m.box(19, 4, 3, 19, 6, 4, GLASS);  // windows
  m.box(8, 4, 15, 11, 6, 15, GLASS);
  m.box(17, 1, 15, 18, 2, 16, MAIN); m.box(2, 1, 15, 3, 1, 16, 0x6a8a3a); // a painted crate, a hedge
  return m;
}

/** A pine: a trunk and layered boughs, ragged at the edges. */
export function pine() {
  const m = new VoxelModel(), C = 8, G = 0x3e6a34, Gd = 0x2c4e28, Gl = 0x5a8a44;
  m.box(C, 0, C, C, 5, C, 0x6a4a30);
  for (let layer = 0; layer < 4; layer++) {
    const y0 = 3 + layer * 4, r0 = 6 - layer * 1.4;
    for (let y = y0; y < y0 + 5; y++) {
      const r = r0 * (1 - (y - y0) / 6);
      for (let x = -7; x <= 7; x++) for (let z = -7; z <= 7; z++) {
        const d = Math.hypot(x, z), j = hash3(x, y, z);
        if (d <= r + j * 0.8 - 0.3) m.set(C + x, y, C + z, y === y0 + 4 || j > 0.8 ? Gl : x + z > 1 ? Gd : G);
      }
    }
  }
  m.set(C, 20, C, Gl);
  return m;
}

/** A supply crate on a pallet. */
export function crate() {
  const m = new VoxelModel(), WOOD = 0xa07a48, D = 0x7a5a34;
  m.box(0, 0, 0, 7, 0, 7, D);
  m.box(0, 1, 0, 7, 6, 7, (x, y, z) => x === 0 || x === 7 || z === 0 || z === 7 ? ((x === 0 || x === 7) && (z === 0 || z === 7)) || y === 1 || y === 6 ? D : WOOD : WOOD);
  m.box(2, 3, 0, 5, 4, 0, MAIN); m.box(7, 3, 2, 7, 4, 5, MAIN);         // painted marking
  return m;
}

/** A round-topped oak: a thick trunk, a lumpy crown. */
export function oak() {
  const m = new VoxelModel(), C = 9, L = 0x5a8a3c, Ld = 0x41702e, Ll = 0x7aa850;
  m.box(C - 1, 0, C - 1, C, 6, C, 0x6a4a30); m.set(C + 1, 0, C, 0x6a4a30); m.set(C - 2, 0, C - 1, 0x6a4a30);
  for (const [cx, cy, cz, r] of [[C, 11, C, 6], [C - 3, 9, C + 2, 4], [C + 3, 10, C - 2, 4.5], [C + 1, 14, C + 1, 4]]) {
    for (let x = -7; x <= 7; x++) for (let y = -7; y <= 7; y++) for (let z = -7; z <= 7; z++) {
      const j = hash3(cx + x, cy + y, cz + z);
      if (Math.hypot(x, y * 1.15, z) <= r + j * 0.9 - 0.4) m.set(cx + x, cy + y, cz + z, y > 1 || j > 0.85 ? Ll : y < -2 ? Ld : L);
    }
  }
  return m;
}

/** A little hatchback in the palette, with headlights and dark glass. */
export function car() {
  const m = new VoxelModel(), TYRE = 0x1c1d20;
  m.box(0, 1, 0, 13, 3, 6, MAIN);                    // body
  m.box(3, 4, 0, 10, 6, 6, MAIN);                    // cabin
  m.box(4, 4, 0, 9, 5, 0, GLASS); m.box(4, 4, 6, 9, 5, 6, GLASS); // side windows
  m.box(10, 4, 1, 10, 5, 5, GLASS); m.box(3, 4, 1, 3, 5, 5, GLASS); // windscreens
  m.box(3, 6, 0, 10, 6, 6, LIGHT);                   // roof
  m.box(0, 1, 0, 13, 1, 6, DARK);                    // sills
  m.set(13, 2, 1, LAMP); m.set(13, 2, 5, LAMP); m.set(0, 2, 1, 0xc03a2a); m.set(0, 2, 5, 0xc03a2a); // lights
  for (const x of [2, 10]) for (const z of [-1, 7]) m.box(x, 0, z, x + 1, 1, z, TYRE);
  return m;
}

/** A villager: boots, trousers, a shirt in the palette, a face and hair. */
export function villager() {
  const m = new VoxelModel(), SKIN = 0xd8a47c, HAIR = 0x4a3020;
  m.box(1, 0, 0, 2, 0, 0, 0x3a2a20); m.box(1, 0, 2, 2, 0, 2, 0x3a2a20); // boots
  m.box(1, 1, 0, 2, 3, 0, 0x3e4a5e); m.box(1, 1, 2, 2, 3, 2, 0x3e4a5e); // legs
  m.box(1, 4, 0, 2, 7, 2, MAIN);                                       // shirt
  m.box(1, 5, -1, 2, 7, -1, MAIN); m.box(1, 5, 3, 2, 7, 3, MAIN);     // sleeves
  m.set(1, 4, -1, SKIN); m.set(1, 4, 3, SKIN);                        // hands
  m.box(1, 8, 0, 3, 10, 2, SKIN);                                      // head
  m.box(1, 11, 0, 3, 11, 2, HAIR); m.box(1, 9, 0, 1, 10, 2, HAIR);    // hair
  m.set(3, 9, 0, 0x2a2020); m.set(3, 9, 2, 0x2a2020);                // eyes
  return m;
}

/** A stone well with a little tiled roof and a bucket. */
export function well() {
  const m = new VoxelModel(), C = 5, STONE = 0x9a948a, ROOF = 0x9a4a32, POST = 0x6a4a30;
  for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) { const d = Math.hypot(x, z); if (d <= 4.4 && d >= 2.8) m.box(C + x, 0, C + z, C + x, 3, C + z, hash3(x, 1, z) < 0.3 ? scaleColor(STONE, 0.85) : STONE); if (d < 2.8) m.set(C + x, 0, C + z, 0x24384a); }
  m.box(C, 4, C - 4, C, 9, C - 4, POST); m.box(C, 4, C + 4, C, 9, C + 4, POST); m.box(C, 8, C - 3, C, 8, C + 3, POST);
  for (let i = 0; i <= 3; i++) m.box(C - 3 + i, 10 + i, C - 5, C - 3 + i, 10 + i, C + 5, ROOF), m.box(C + 3 - i, 10 + i, C - 5, C + 3 - i, 10 + i, C + 5, scaleColor(ROOF, 0.85));
  m.box(C, 6, C, C, 7, C, 0x7a6a50);
  return m;
}

/** A white hen. */
export function hen() {
  const m = new VoxelModel(), W = 0xece6d8;
  m.box(0, 1, 0, 3, 3, 2, W); m.box(-1, 3, 1, 0, 4, 1, W); m.box(3, 4, 0, 4, 5, 2, W);
  m.set(5, 4, 1, 0xe0a030); m.set(4, 6, 1, 0xc83a2a); m.set(1, 0, 1, 0xe0a030); m.set(2, 0, 1, 0xe0a030);
  return m;
}

// ---- items: small things for inventories and shops ----

/** A sword standing on its point: a steel blade, a gold guard, a grip in the palette. */
export function sword() {
  const m = new VoxelModel(), BLADE = 0xd0d4dc, EDGE = 0x9aa0aa, GOLD = 0xd8a838;
  m.box(2, 0, 1, 2, 0, 1, BLADE); m.box(1, 1, 1, 3, 13, 1, (x) => (x === 2 ? BLADE : EDGE)); m.box(2, 2, 0, 2, 12, 0, EDGE); // blade and fuller
  m.box(-1, 14, 0, 5, 14, 2, GOLD); m.set(-2, 15, 1, GOLD); m.set(6, 15, 1, GOLD);   // guard
  m.box(2, 15, 1, 2, 18, 1, MAIN); m.box(1, 15, 1, 1, 18, 1, DARK);                 // grip
  m.box(1, 19, 0, 3, 20, 2, GOLD);                                                   // pommel
  return m;
}

/** A potion bottle, filled in the palette colour. */
export function potion() {
  const m = new VoxelModel(), GL = 0xb8d0e0;
  for (let y = 0; y <= 6; y++) for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) { const d = Math.hypot(x, z, (y - 3) * 0.9); if (d <= 3.4) m.set(3 + x, y, 3 + z, d > 2.6 && y > 4 ? GL : y > 4 ? LIGHT : MAIN); }
  m.box(2, 7, 2, 4, 8, 4, GL); m.box(2, 9, 2, 4, 9, 4, 0x8a6040);
  return m;
}

/** A treasure chest with iron bands and a gold lock. */
export function chest() {
  const m = new VoxelModel(), WOOD = 0x8a5a30, IRON2 = 0x4a4c52;
  m.box(0, 0, 0, 11, 5, 7, (x) => (x === 2 || x === 9 ? IRON2 : WOOD));
  m.box(0, 6, 1, 11, 7, 6, (x) => (x === 2 || x === 9 ? IRON2 : scaleColor(WOOD, 1.12))); m.box(0, 8, 2, 11, 8, 5, (x) => (x === 2 || x === 9 ? IRON2 : scaleColor(WOOD, 1.12)));
  m.box(5, 4, 8, 6, 6, 8, 0xe0b040);
  return m;
}

/** A cut gem in the palette. */
export function gem() {
  const m = new VoxelModel(), C = 6;
  for (let y = 0; y <= 11; y++) {
    const r = y <= 6 ? y * 0.95 : (11 - y) * 1.25 + 1; // a point below, a crown above
    for (let x = -C; x <= C; x++) for (let z = -C; z <= C; z++) if (Math.abs(x) + Math.abs(z) <= r) m.set(C + x, y, C + z, y >= 10 ? LIGHT : (x + z + y) % 4 === 0 ? LIGHT : y < 4 ? DARK : MAIN);
  }
  return m;
}

/** A red-capped mushroom. */
export function mushroom() {
  const m = new VoxelModel(), CAP = 0xc8402e, DOT = 0xf0e8d8;
  m.box(3, 0, 3, 4, 3, 4, 0xe8dcc0);
  for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) for (let y = 0; y <= 3; y++) { const d = Math.hypot(x, z, y * 1.3); if (d <= 4.3 && d >= 2.6 - y) m.set(3.5 + x, 4 + y, 3.5 + z, hash3(x, y, z) > 0.82 ? DOT : CAP); }
  return m;
}
