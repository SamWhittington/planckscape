import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import gold from '../../oracles/node.json';
import { across, channel, height, heights, mode, quantum, sixJs, volume, type Four } from './node';
import { racah } from './racah';

const half = (js: number[]) => js.map((j) => j / 2) as unknown as Four;
/** Spins of a node that has at least one state. */
const nodes = fc
  .tuple(...Array.from({ length: 4 }, () => fc.integer({ min: 1, max: 40 })))
  .filter((j) => j.reduce((x, y) => x + y) % 2 === 0 && channel(half(j)).length > 0)
  .map(half);

test('volumes as from the triple product on all states of four spins (oracles/node.py)', () => {
  for (const [js, all] of gold.volumes as [number[], number[]][]) {
    const found = heights(half(js)).map(volume);
    // Volumes come in pairs, one for each handedness, and once if they vanish.
    all.forEach((v, i) =>
      expect(found[i >> 1], js.join()).toBeCloseTo(
        v,
        i === all.length - 1 && all.length % 2 ? 7 : 11,
      ),
    );
    expect(found.length).toBe(Math.ceil(all.length / 2));
  }
});

test('the table of Bianchi and Haggard, 1102.5439, to every digit that they print', () => {
  const printed: [Four, string[]][] = [
    [[0.5, 0.5, 0.5, 0.5], ['0.310']],
    [[0.5, 0.5, 1, 1], ['0.396']],
    [[0.5, 0.5, 1.5, 1.5], ['0.464']],
    [[0.5, 1, 1, 1.5], ['0.498']],
    [
      [1, 1, 1, 1],
      ['0.620', '0.000'],
    ],
    [[0.5, 0.5, 2, 2], ['0.522']],
    [[0.5, 1, 1.5, 2], ['0.577']],
    [[1, 1, 1, 2], ['0.620']],
    [
      [6, 6, 6, 7],
      ['6.817', '5.989', '5.133', '4.225', '3.204', '1.828'],
    ],
  ];
  for (const [js, list] of printed)
    expect(heights(js).map((q) => volume(q).toFixed(3))).toEqual(list);
});

test('6j symbols at every level as from sums in 40 digits', () => {
  for (const [r, js, k, l, value] of gold.symbols as [
    number | null,
    number[],
    number,
    number,
    number,
  ][]) {
    const { ks, ls, all } = sixJs(half(js), r ?? Infinity);
    const found = all[ls.indexOf(l / 2) * ks.length + ks.indexOf(k / 2)];
    expect(Math.abs(found - value), `${r} ${js} ${k} ${l}`).toBeLessThan(2e-14);
    // Where they are exponentially small, digits count and not places.
    if (Math.abs(value) > 1e-30) expect(Math.abs(found / value - 1)).toBeLessThan(1e-9);
  }
});

test('and as in whole numbers, with the sign, where they are as small as 1e-30', () => {
  expect(racah(2, 2, 2, 2, 2, 2)).toBeCloseTo(-3 / 70, 16);
  expect(racah(1, 1, 1, 1, 1, 1)).toBeCloseTo(1 / 6, 16);
  expect(racah(200, 200, 1, 200, 200, 399)).toBeCloseTo(-0.00245654520415, 14);
  expect(racah(1, 1, 3, 1, 1, 1)).toBe(0);
  const node: Four = [30, 35, 40, 25];
  const { ks, ls, all } = sixJs(node);
  for (let i = 0; i < ls.length; i += 7)
    for (let j = 0; j < ks.length; j += 5) {
      const [k, l] = [ks[j], ls[i]];
      const exact = racah(30, 35, k, 40, 25, l) * Math.sqrt((2 * k + 1) * (2 * l + 1));
      expect(Math.abs(all[i * ks.length + j] - exact)).toBeLessThan(1e-14);
      expect(Math.abs(all[i * ks.length + j] / exact - 1)).toBeLessThan(1e-10);
    }
});

test('heights in curved space are those of the commutator of two loops', () => {
  for (const [r, js, all] of gold.heights as [number, number[], number[]][])
    heights(half(js), r).forEach((q, i) => expect(q).toBeCloseTo(all[i], 9));
});

test('for any spins and level the table is orthogonal, and the two pairs of faces have equal rights', async () => {
  await fc.assert(
    fc.property(nodes, fc.boolean(), (node, bent) => {
      const r = bent ? Math.ceil(2 * Math.max(...node)) * 2 + 2 : Infinity;
      const { ks, ls, all } = sixJs(node, r);
      expect(ls.length).toBe(ks.length);
      for (let i = 0; i < ls.length; i += 3)
        for (let j = i; j < ls.length; j += 4) {
          const s = ks.reduce((x, _, n) => x + all[i * ks.length + n] * all[j * ks.length + n], 0);
          expect(Math.abs(s - Number(i === j))).toBeLessThan(1e-12);
        }
      const [a, b, c, d] = node;
      const other = sixJs([a, d, c, b], r);
      ls.forEach((_, i) => expect(Math.abs(other.all[i] - all[i * ks.length])).toBeLessThan(1e-12));
    }),
    { numRuns: 60 },
  );
});

test('the table is orthogonal also where two faces couple to the greatest spin of the level', () => {
  let count = 0;
  for (let r = 3; r <= 24; r++)
    for (let a = 0.5; a < r / 2 - 1; a += 0.5)
      for (let c = 0.5; c < r / 2 - 1; c += 0.5) {
        const node: Four = [a, r / 2 - 1 - a, c, r / 2 - 1 - c];
        const { ks, ls, all } = sixJs(node, r);
        const n = ks.length;
        expect(ls).toHaveLength(n);
        expect(2 * ks[n - 1] + 2).toBe(r);
        count++;
        for (let i = 0; i < n; i++)
          for (let j = i; j < n; j++) {
            const s = ks.reduce((x, _, k) => x + all[i * n + k] * all[j * n + k], 0);
            expect(Math.abs(s - Number(i === j)), `${node}, level ${r}`).toBeLessThan(1e-11);
          }
      }
  expect(count).toBeGreaterThan(1000);
});

test('the square of J2 + J3 has the eigenvalues [l][l + 1], and the height its own', () => {
  const node: Four = [4.5, 7, 8.5, 6];
  for (const r of [40, Infinity]) {
    const times = (m: ReturnType<typeof across>, v: Float64Array) =>
      v.map((x, i) => m.on[i] * x + (m.off[i] * v[i - 1] || 0) + (m.off[i + 1] * v[i + 1] || 0));
    for (const l of channel([4.5, 6, 8.5, 7], r)) {
      const x = quantum(l, r) * quantum(l + 1, r);
      const v = mode(across(node, r), x);
      times(across(node, r), v).forEach((y, i) =>
        expect(Math.abs(y - x * v[i])).toBeLessThan(1e-11),
      );
    }
    for (const q of heights(node, r)) {
      const v = mode(height(node, r), q);
      times(height(node, r), v).forEach((y, i) =>
        expect(Math.abs(y - q * v[i])).toBeLessThan(1e-9),
      );
    }
  }
});
