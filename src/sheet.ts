// Packs baked sprites into one sprite sheet image plus a JSON map of where each frame is, in the
// TexturePacker "JSON (Hash)" layout that Phaser, PixiJS, Godot importers, Unity importers and most
// other engines read. Frames are trimmed to what's drawn, and each keeps its anchor.
import type { Sprite } from './bake.js';

export interface SheetOptions {
  /** Frame names are `${name}_${i}` (i = facing, 0 = east, then clockwise). Default 'sprite'. With several sets, each set's own name is used. */
  name?: string;
  /** 'merged' draws each shadow into its frame (one image per frame, simplest); 'separate' adds `${name}_${i}_shadow` frames; 'none' leaves them out. Default 'merged'. */
  shadow?: 'merged' | 'separate' | 'none';
  /** Opacity of a merged shadow. Default 0.3. */
  shadowOpacity?: number;
  /** Clear pixels between frames, so engines that filter don't bleed one into the next. Default 1. */
  padding?: number;
  /** The image file name to write in the JSON, so engines can find it. Default `${name}.png`. */
  image?: string;
}

export interface SheetFrame {
  frame: { x: number; y: number; w: number; h: number };
  rotated: false; trimmed: boolean;
  spriteSourceSize: { x: number; y: number; w: number; h: number };
  sourceSize: { w: number; h: number };
  /** The anchor, as a fraction of `sourceSize` (TexturePacker's name; `anchor` is the same, for PixiJS and Phaser). */
  pivot: { x: number; y: number }; anchor: { x: number; y: number };
}
export interface SheetData {
  frames: Record<string, SheetFrame>;
  meta: { app: string; version: string; image: string; format: 'RGBA8888'; size: { w: number; h: number }; scale: '1' };
}

/**
 * Packs sprites into one image and a JSON-ready description of every frame. Pass one bake's sprites,
 * or several by name to share a sheet: `spriteSheet({ tank: tankSprites, tree: treeSprites })`.
 */
export function spriteSheet(sprites: Sprite[] | Record<string, Sprite[]>, opts: SheetOptions = {}): { image: HTMLCanvasElement; data: SheetData } {
  const name = opts.name ?? 'sprite', mode = opts.shadow ?? 'merged', pad = opts.padding ?? 1;
  const sets = Array.isArray(sprites) ? { [name]: sprites } : sprites;
  // every frame as a full-size canvas first
  const full: { key: string; c: HTMLCanvasElement; ax: number; ay: number }[] = [];
  for (const [set, list] of Object.entries(sets)) list.forEach((sp, i) => {
    const c = document.createElement('canvas'); c.width = sp.img.width; c.height = sp.img.height;
    const g = c.getContext('2d')!;
    if (mode === 'merged') { g.globalAlpha = opts.shadowOpacity ?? 0.3; g.drawImage(sp.shadow, 0, 0); g.globalAlpha = 1; }
    g.drawImage(sp.img, 0, 0);
    full.push({ key: `${set}_${i}`, c, ax: sp.ax, ay: sp.ay });
    if (mode === 'separate') full.push({ key: `${set}_${i}_shadow`, c: sp.shadow, ax: sp.ax, ay: sp.ay });
  });
  // trim each to what's drawn
  const frames = full.map((f) => {
    const { width: w, height: h } = f.c, d = f.c.getContext('2d')!.getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) { x0 = y0 = 0; x1 = y1 = 0; } // (nothing drawn: keep one clear pixel)
    return { ...f, sx: x0, sy: y0, tw: x1 - x0 + 1, th: y1 - y0 + 1, w, h, x: 0, y: 0 };
  });
  // rows across a roughly square sheet
  const area = frames.reduce((a, f) => a + (f.tw + pad) * (f.th + pad), 0);
  const W = Math.max(Math.ceil(Math.sqrt(area) * 1.1), ...frames.map((f) => f.tw + pad * 2));
  const order = frames; // (in order, so a sheet reads like a film strip)
  let x = pad, y = pad, row = 0;
  for (const f of order) {
    if (x + f.tw + pad > W) { x = pad; y += row + pad; row = 0; }
    f.x = x; f.y = y; x += f.tw + pad; row = Math.max(row, f.th);
  }
  const H = y + row + pad;
  const image = document.createElement('canvas'); image.width = W; image.height = H;
  const g = image.getContext('2d')!;
  const data: SheetData = { frames: {}, meta: { app: 'voxel-sprites', version: '1', image: opts.image ?? `${name}.png`, format: 'RGBA8888', size: { w: W, h: H }, scale: '1' } };
  for (const f of frames) {
    g.drawImage(f.c, f.sx, f.sy, f.tw, f.th, f.x, f.y, f.tw, f.th);
    const p = { x: f.ax / f.w, y: f.ay / f.h };
    data.frames[f.key] = { frame: { x: f.x, y: f.y, w: f.tw, h: f.th }, rotated: false, trimmed: f.tw !== f.w || f.th !== f.h, spriteSourceSize: { x: f.sx, y: f.sy, w: f.tw, h: f.th }, sourceSize: { w: f.w, h: f.h }, pivot: p, anchor: p };
  }
  return { image, data };
}
