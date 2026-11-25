/** Palette slots: paint a block with one of these and it takes the matching palette colour at bake time. */
export const SLOT = { MAIN: 1, DARK: 2, LIGHT: 3 } as const;

/** A colour's brightness scaled by `k` (below 1 darker, above 1 lighter). Never returns pure black (0 means empty). */
export function scaleColor(c: number, k: number) {
  const r = Math.min(255, ((c >> 16) & 255) * k) | 0, g = Math.min(255, ((c >> 8) & 255) * k) | 0, b = Math.min(255, (c & 255) * k) | 0;
  return (r << 16) | (g << 8) | b || 0x010101;
}

/** A three-colour palette (main, dark, light) from one colour, for the three slots. */
export function palette(main: number): [number, number, number] {
  return [main, scaleColor(main, 0.62), scaleColor(main, 1.25)];
}
