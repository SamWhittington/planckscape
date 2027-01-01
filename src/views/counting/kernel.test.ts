import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import { js32 } from '../../kernel/js32';
import { half } from '../../maths/igusa';
import * as exact from './kernel';
import { across, bound, first, ln, lone, states, type Charges, type Tile } from './tiles';

/** A point inside a tile: the mean of its cusps on the light cone, with these weights. */
const inside = ({ cusps }: Tile, weights: readonly number[]) => {
  const v = [0, 1, 2].map((i) =>
    cusps.reduce((s, [p, q], k) => s + weights[k] * [p * p, p * q, q * q][i], 0),
  );
  return [v[1] / v[2], Math.sqrt(v[0] * v[2] - v[1] ** 2) / v[2]] as const;
};
const charges: Charges[] = [[1, 1, 1], [1, 1, 0], [3, 3, 1], [2, 5, 3], [1, 10, 6], [10, 10, 7]]; // prettier-ignore
const way = fc.array(fc.nat(2), { maxLength: 9 });
const weights = fc.tuple(...[0, 1, 2].map(() => fc.double({ min: 0.05, max: 1, noNaN: true })));

test('the size of the half-BPS index, from f = 1 on', () => {
  for (const f of [1, 2, 3, 5, 10, 40, 300]) expect(exact.lnHalf(f)).toBeCloseTo(ln(half(f)), 2);
  expect(Math.abs(exact.lnHalf(300) - ln(half(300)))).toBeLessThan(2e-6);
});

test('a point anywhere is folded into the first tile, with the numbers of the tile it was in', async () => {
  await fc.assert(
    fc.property(fc.constantFrom(...charges), way, weights, (charge, steps, w) => {
      const start = first(charge);
      const tile = steps.reduce(across, start);
      const [x, y, f] = exact.fold(...inside(tile, w), ...start.f);
      expect(x >= 0 && x <= 1 && x * x + y * y >= x).toBe(true);
      const sorted = (list: readonly number[]) => [...list].sort((p, q) => p - q);
      sorted(tile.f).forEach((v, i) => expect(sorted(f)[i]).toBeCloseTo(v, 6));
    }),
  );
});

test('the direction away from the nearest wall is that in which the distance to it grows', async () => {
  await fc.assert(
    fc.property(way, weights, (steps, w) => {
      const [x, y] = inside(steps.reduce(across, first([1, 1, 1])), w);
      const at = (a: number, b: number) => exact.fold(a, b, 1, 1, 1);
      const far = (a: number, b: number) => Math.min(...exact.walls(at(a, b)[0], at(a, b)[1]));
      // Where two walls are equally near there are two directions.
      const [p, q, , turned] = at(x, y);
      const [one, two] = [...exact.walls(p, q)].sort((a, b) => a - b);
      fc.pre(two - one > 1e-3);
      const h = 1e-6 * y;
      const [u, v] = [far(x + h, y) - far(x - h, y), far(x, y + h) - far(x, y - h)];
      const [a, b] = exact.away(p, q, turned);
      expect(a).toBeCloseTo(u / Math.hypot(u, v), 5);
      expect(b).toBeCloseTo(v / Math.hypot(u, v), 5);
    }),
    { numRuns: 1000 },
  );
});

test('the colour of a tile stands for the number written on it', async () => {
  let worst = 0;
  await fc.assert(
    fc.property(fc.constantFrom(...charges), way, (charge, steps) => {
      const tile = steps.reduce(across, first(charge));
      const alone = lone(charge);
      const index = bound(tile).pairs.reduce((sum, p) => sum + states(p), alone);
      const [size, sign] = exact.index(tile.f, ln(alone), charge[2] % 2 === 0);
      expect(sign).toBe(index > 0n ? 1 : -1);
      worst = Math.max(worst, Math.abs(size / ln(index) - 1));
    }),
    { numRuns: 1000 },
  );
  expect(worst).toBeLessThan(1e-3);
});

test('32 bits are enough as far as the picture goes', async () => {
  const card = js32<typeof exact>('src/views/counting/kernel.ts');
  let worst = 0;
  await fc.assert(
    fc.property(way, weights, (steps, w) => {
      const start = first([3, 3, 1]);
      const [x, y] = inside(steps.reduce(across, start), w);
      if (y < 1e-3) return;
      const [f0, f1, fi] = start.f;
      const [u, v, f] = exact.fold(Math.fround(x), Math.fround(y), f0, f1, fi);
      const [p, q, g] = card.fold(Math.fround(x), Math.fround(y), f0, f1, fi);
      // Points on a wall may land on either side.
      if (f.some((k, i) => k !== g[i])) return;
      worst = Math.max(worst, Math.hypot(u - p, v - q) / v);
    }),
    { numRuns: 1000 },
  );
  expect(worst).toBeLessThan(2e-3);
});
