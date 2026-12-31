import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { blackBody } from './planck';
import { starTables, temperature } from './sky';

const file = readFileSync('src/look/sky/stars.bin');
const { cells, list } = starTables(
  file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer,
);
/** Directions of stars brighter than the flux given, by falling flux. */
const star = (l: number, b: number) => {
  const [x, y] = [l, b].map((d) => (d * Math.PI) / 180);
  return [Math.cos(y) * Math.cos(x), Math.cos(y) * Math.sin(x), Math.sin(y)];
};
const nearest = (v: number[]) => {
  let best = { angle: 9, flux: 0, T: 0 };
  for (let i = 0; i < list.length; i += 4) {
    const angle = Math.hypot(...v.map((x, k) => x - list[i + k]));
    if (list[i + 3] && angle < best.angle)
      best = { angle, flux: list[i + 3] % 1, T: Math.floor(list[i + 3]) };
  }
  return best;
};

test('every star is in one cell, and the famous ones are where they belong', () => {
  let count = 0;
  for (let i = 0; i < cells.length; i += 4) count += cells[i + 1];
  expect(count).toBe(9096);
  // Galactic longitude and latitude (SIMBAD).
  const sirius = nearest(star(227.2303, -8.8903));
  const vega = nearest(star(67.4482, 19.2373));
  const betelgeuse = nearest(star(199.7872, -8.9586));
  for (const s of [sirius, vega, betelgeuse]) expect(s.angle).toBeLessThan(2e-4);
  expect(sirius.flux).toBeGreaterThan(vega.flux);
  expect(betelgeuse.T).toBeLessThan(4000);
  expect(sirius.T).toBeGreaterThan(9000);
});

test('a star like the sun (B - V = 0.65) is at about 5780 K', () => {
  expect(temperature(0.65)).toBeGreaterThan(5650);
  expect(temperature(0.65)).toBeLessThan(5850);
});

test('black bodies have the colours of the Planckian locus', () => {
  const xy = (T: number) => {
    const [r, g, b] = blackBody(T);
    const X = 0.4124 * r + 0.3576 * g + 0.1805 * b;
    const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const Z = 0.0193 * r + 0.1192 * g + 0.9505 * b;
    return [X / (X + Y + Z), Y / (X + Y + Z), Y];
  };
  // Illuminant A, 5000 K and 10000 K (CIE 15).
  for (const [T, x, y] of [
    [2856, 0.4476, 0.4074],
    [5000, 0.3451, 0.3516],
    [10000, 0.2807, 0.2884],
  ]) {
    const got = xy(T);
    expect(Math.abs(got[0] - x)).toBeLessThan(0.006);
    expect(Math.abs(got[1] - y)).toBeLessThan(0.006);
  }
  expect(xy(6500)[2]).toBeCloseTo(1, 1);
});
