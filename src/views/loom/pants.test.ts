import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import type { Vec3 } from '../../kernel/types';
import type { Joins } from './count';
import { along, hexagon, inner, over, recut, rim, seam, turn, type Shape } from './pants';

type M = number[][];
const times = (a: M, b: M): M =>
  a.map((r) => b[0].map((_, j) => r.reduce((s, x, k) => s + x * b[k][j], 0)));
/** The reflection in a line. */
const mirror = (n: Vec3): M =>
  [0, 1, 2].map((i) => [0, 1, 2].map((j) => +(i === j) - 2 * n[i] * n[j] * (j === 2 ? -1 : 1)));
const columns = (a: Vec3, b: Vec3, c: Vec3): M => [0, 1, 2].map((i) => [a[i], b[i], c[i]]);
/** The inverse of a motion: its columns are orthogonal and of length 1, 1 and −1. */
const inverse = (m: M): M =>
  [0, 1, 2].map((i) => [0, 1, 2].map((j) => m[j][i] * (i === 2 ? -1 : 1) * (j === 2 ? -1 : 1)));

/**
 * The lengths of the shortest closed geodesics of a surface, from its pants alone: the plane is laid out with
 * hexagons, and every motion that takes the first pair of pants to a copy of itself is found.
 */
function spectrum(joins: Joins, { lengths, twists }: Shape, reach: number): number[] {
  const hexagons = Array.from({ length: joins.length / 3 }, (_, p) =>
    hexagon(lengths.slice(3 * p, 3 * p + 3)),
  );
  // Leaving through cuff c: the frame at the foot of the seam to the next cuff, to the left, outwards.
  const frame = (c: number, by: number): M => {
    const h = hexagons[Math.floor(c / 3)];
    const [at, way] = h.corners[c % 3];
    const n = h.cuffs[c % 3];
    const s = by * lengths[c];
    const place = at.map((x, k) => x * Math.cosh(s) - way[k] * Math.sinh(s)) as unknown as Vec3;
    const left = at.map((x, k) => x * Math.sinh(s) - way[k] * Math.cosh(s)) as unknown as Vec3;
    return columns(left, n, place);
  };
  const flip: M = [
    [-1, 0, 0],
    [0, -1, 0],
    [0, 0, 1],
  ];
  const doors = joins.map((d, c) =>
    d < 0 ? null : times(times(frame(c, twists[c]), flip), inverse(frame(d, 0))),
  );
  const found = new Map<string, number>();
  const seen: Vec3[][] = hexagons.map(() => []);
  const queue: [number, M][] = [
    [
      0,
      [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
    ],
  ];
  const base = hexagons[0].middle;
  // The shortest words come first, so that errors stay small; the queue grows while it is read.
  for (const [p, m] of queue) {
    const h = hexagons[p];
    const home = times(
      m,
      h.middle.map((x) => [x]),
    ).map(([x]) => x) as unknown as Vec3;
    if (-inner(home, base) > Math.cosh(reach)) continue;
    // Different copies of a pair of pants lie at least about 1 apart in these coordinates.
    if (seen[p].some((x) => Math.abs(x[0] - home[0]) + Math.abs(x[1] - home[1]) < 0.1)) continue;
    seen[p].push(home);
    if (p === 0) {
      const trace = m[0][0] + m[1][1] + m[2][2];
      if (trace > 3.0001) {
        const l = Math.acosh((trace - 1) / 2);
        found.set(l.toFixed(5), l);
      }
    }
    for (let i = 0; i < 3; i++) {
      const round = times(mirror(h.seams[i]), mirror(h.seams[(i + 1) % 3]));
      queue.push([p, times(m, round)], [p, times(m, inverse(round))]);
      const door = doors[3 * p + i];
      if (door) queue.push([Math.floor(joins[3 * p + i] / 3), times(m, door)]);
    }
  }
  return [...found.values()].sort((a, b) => a - b);
}
const size = fc.double({ min: 0.8, max: 5, noNaN: true });

test('a hexagon has right angles, the lengths asked for, and altitudes that meet', async () => {
  await fc.assert(
    fc.property(size, size, size, (a, b, c) => {
      const h = hexagon([a, b, c]);
      for (let i = 0; i < 3; i++) {
        const [j, k] = [(i + 1) % 3, (i + 2) % 3];
        expect(inner(h.cuffs[i], h.cuffs[i])).toBeCloseTo(1, 7);
        expect(inner(h.cuffs[i], h.seams[i])).toBeCloseTo(0, 7);
        expect(inner(h.cuffs[j], h.seams[i])).toBeCloseTo(0, 7);
        expect(Math.acosh(-inner(h.cuffs[i], h.cuffs[j]))).toBeCloseTo(
          seam([a, b, c][i], [a, b, c][j], [a, b, c][k]),
          6,
        );
        // The two corners of a cuff are half its length apart.
        const other = over(h, i, h.half[i], 0);
        expect(inner(other, h.seams[k])).toBeCloseTo(0, 5);
        expect(along(h, i, other)).toBeCloseTo(h.half[i], 5);
        expect(inner(h.middle, h.altitudes[i])).toBeCloseTo(0, 6);
        expect(inner(h.altitudes[i], h.seams[j])).toBeCloseTo(0, 6);
        expect(inner(h.middle, h.cuffs[i])).toBeGreaterThan(0);
        expect(inner(h.middle, h.seams[i])).toBeGreaterThan(0);
        // Both sides of an altitude agree on where the pieces of two cuffs end.
        for (const f of [0.1, 0.3, 0.49]) {
          const [p, q] = [rim(h, i, f), rim(h, j, 1 - f)];
          expect(-inner(p, q)).toBeCloseTo(1, 6);
          expect(-inner(over(h, i, along(h, i, p), 1), p)).toBeCloseTo(1, 5);
        }
      }
    }),
  );
});

/** Sewn surfaces with lengths and twists; both sides of a cuff agree. */
const sewn = (joins: Joins, lengths: number[], twists: number[]): Shape => ({
  lengths: joins.map((j, c) => lengths[j < 0 ? c : Math.min(c, j)]),
  twists: joins.map((j, c) => (j < 0 ? 0 : twists[Math.min(c, j)])),
});
const some = (n: number, from: number, by: number) =>
  Array.from({ length: n }, (_, i) => from + by * ((i * 0.618034) % 1));

const THETA = [3, 4, 5, 0, 1, 2];
const GLASSES = [3, 2, 1, 0, 5, 4];
const FIVE = [3, -1, -1, 0, 6, -1, 4, -1, -1];

test.each([
  ['theta', THETA, some(6, 2, 1)],
  // Across a long bridge there are short ways.
  ['glasses', GLASSES, [5.5, 1.9, 0, 0, 2.2, 0]],
])('the surface stays the same when it is cut in another way: %s', (_, joins, lengths) => {
  const shape = sewn(joins, lengths, some(6, -0.45, 0.9));
  const before = spectrum(joins, shape, 9).filter((l) => l < 5.5);
  expect(before.length).toBeGreaterThan(12);
  for (const c of [0, 1, 2]) {
    const [J, S] = recut(joins, shape, c)!;
    J.forEach((j, i) => expect(J[j]).toBe(i));
    const after = spectrum(J, S, 11);
    for (const l of before)
      expect(Math.min(...after.map((x) => Math.abs(x - l))), `cuff ${c}, length ${l}`).toBeLessThan(
        1e-3,
      );
  }
});

test('twice is back again', async () => {
  await fc.assert(
    fc.property(
      fc.constantFrom(THETA, GLASSES, FIVE),
      fc.array(fc.double({ min: 1, max: 3.5, noNaN: true }), { minLength: 9, maxLength: 9 }),
      fc.array(fc.double({ min: -0.49, max: 0.49, noNaN: true }), { minLength: 9, maxLength: 9 }),
      (joins, l, t) => {
        const shape = sewn(joins, l, t);
        const [J, S] = recut(joins, shape, 0)!;
        const [, R] = recut(J, S, 0)!;
        expect(R.lengths[0]).toBeLessThanOrEqual(shape.lengths[0] + 1e-6);
      },
    ),
  );
});

test('five cuts in turn lead round a pentagon back to the first', () => {
  let joins: number[] = FIVE;
  let shape = sewn(FIVE, some(9, 1.5, 1), [0.45, 0, 0, 0, 0.43, 0, 0, 0, 0]);
  const start = [...shape.lengths].sort();
  const inside = () => joins.map((_, c) => c).filter((c) => joins[c] > c);
  let last = -1;
  for (let i = 0; i < 5; i++) {
    // Each time the cuff that has stayed.
    const c = inside().find((x) => x !== last && joins[x] !== last)!;
    [joins, shape] = recut(joins, shape, c)!;
    last = Math.min(c, joins[c]);
  }
  [...shape.lengths].sort().forEach((l, i) => expect(l).toBeCloseTo(start[i], 6));
});

test('turns', () => {
  expect(turn(0.75)).toBeCloseTo(-0.25);
  expect(turn(5, 3)).toBeCloseTo(-1);
});
