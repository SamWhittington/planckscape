import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import oracle from '../../../oracles/bubbles.json';
import type { Vec3 } from '../../kernel/types';
import { algebra, area, bubble, clusters, KNOTS, pairs, type Bubble } from './bubble';

const triple = (p: number[]) => p as unknown as Vec3;
/** What a table of knots says at a distance l in x: a cubic through the four nearest knots. */
function at(b: Bubble, l: number, what: (k: Bubble['knots'][number]) => number): number {
  const i = b.knots.findIndex((k) => k.l > l);
  const four = b.knots.slice(Math.max(0, Math.min(KNOTS - 3, i - 2))).slice(0, 4);
  return four.reduce(
    (s, k) => s + four.reduce((p, m) => (m === k ? p : (p * (l - m.l)) / (k.l - m.l)), 1) * what(k),
    0,
  );
}
test.each(oracle.spheres)('a sphere is as the metric says: ε = $constant, d = $distance', (o) => {
  const b = bubble(triple(o.ends[0]), triple(o.ends[1]), o.others.map(triple), o.constant)!;
  expect(b.distance).toBeCloseTo(o.distance, 12);
  expect(Math.abs(b.length / o.length - 1)).toBeLessThan(1e-7);
  expect(Math.abs(b.height / o.height - 1)).toBeLessThan(1e-7);
  for (const [z, l, radius, curvature] of o.marks) {
    expect(Math.abs(at(b, l, (k) => k.z) - z)).toBeLessThan(2e-4 * b.height);
    expect(Math.abs(Math.sqrt(at(b, l, (k) => k.square)) - radius)).toBeLessThan(5e-4 * b.widest);
    const most = Math.max(...b.knots.map((k) => Math.abs(k.curvature)));
    expect(Math.abs(at(b, l, (k) => k.curvature) - curvature)).toBeLessThan(5e-3 * most);
  }
  expect(Math.abs(area(b) / (4 * Math.PI * o.distance) - 1)).toBeLessThan(2e-3);
});

const x = fc.double({ min: -3, max: 3, noNaN: true });
const spot = fc.tuple(x, x, x);
const apart = (a: Vec3, b: Vec3, d = 0.2) => Math.hypot(...a.map((x, k) => x - b[k])) > d;

test('every bubble closes smoothly at both beads, wherever the others are', async () => {
  await fc.assert(
    fc.property(
      spot,
      spot,
      fc.array(spot, { maxLength: 4 }),
      fc.double({ min: 0, max: 8, noNaN: true }),
      (a, b, others, constant) => {
        fc.pre(apart(a, b) && others.every((c) => apart(a, c, 0.05) && apart(b, c, 0.05)));
        const s = bubble(a, b, others, constant)!;
        const { knots } = s;
        for (const [k, sign, end] of [
          [knots[0], 1, a],
          [knots[KNOTS], -1, b],
        ] as const) {
          expect(k.square).toBeLessThan(1e-12);
          // A smooth cap of the curvature K has r² = 2z/√K. It is found 1e-5 of the way beside the pole, where
          // the pull of the other beads is felt in the first order.
          const pull = others.reduce((sum, c) => sum + 1 / Math.hypot(...c.map((x, i) => x - end[i])), constant); // prettier-ignore
          const off = Math.abs(k.slope * sign * Math.sqrt(k.curvature) - 2);
          expect(off).toBeLessThan(1e-3 + 4e-5 * s.distance * pull);
        }
        for (let k = 1; k <= KNOTS; k++) expect(knots[k].z).toBeGreaterThan(knots[k - 1].z);
        expect(knots[KNOTS].l).toBeCloseTo(s.distance, 9);
        expect(s.height).toBeLessThanOrEqual(s.length);
      },
    ),
  );
});

test('two beads and no constant: a round sphere, cut by equal steps into equal slices', () => {
  const b = bubble([0, 0, 0], [1, 2, 2], [], 0)!;
  expect(b.widest).toBeCloseTo(Math.sqrt(3), 9);
  expect(b.height).toBeCloseTo(2 * Math.sqrt(3), 9);
  for (const k of b.knots) {
    expect(k.curvature).toBeCloseTo(1 / 3, 9);
    expect(k.z / b.height).toBeCloseTo(k.l / 3, 9);
    expect(k.square).toBeCloseTo(k.z * (b.height - k.z), 9);
  }
});

test('with a large constant the bubble is a thread of the radius 2/√ε', () => {
  const b = bubble([0, 0, 0], [0, 0, 3], [], 400)!;
  expect(b.widest).toBeCloseTo(0.1, 3);
  expect(b.height / (3 * 20)).toBeCloseTo(1, 1);
});

test('a bead that comes to the line cuts the bubble in two', () => {
  const b = bubble([0, 0, 0], [0, 0, 2], [[0, 0, 1]], 0)!;
  const waist = Math.min(...b.knots.slice(10, -10).map((k) => k.square));
  expect(waist).toBeLessThan(1e-3);
  const [one] = [bubble([0, 0, 0], [0, 0, 1], [[0, 0, 2]], 0)!];
  expect(b.height).toBeCloseTo(2 * one.height, 2);
});

test('where another bubble has shrunk to nothing the ends are cones', () => {
  // The circle over a double bead is half as long: r grows half as fast as the length along the sphere.
  const [k] = [bubble([0, 0, 0], [0, 0, 2], [[0, 0, 0]], 0)!.knots];
  expect(k[0].slope).toBeCloseTo(0, 1);
  const near = k[2];
  expect(Math.sqrt(near.square) / near.z).toBeCloseTo(1 / Math.sqrt(3), 1);
});

test('which bubbles there are, and what the gauge group is', () => {
  expect(pairs(4, false)).toEqual([
    [0, 1],
    [1, 2],
    [2, 3],
  ]);
  expect(pairs(4, true)).toHaveLength(6);
  const [p, q, r]: Vec3[] = [
    [0, 0, 0],
    [1, 0, 0],
    [0, 1, 0],
  ];
  expect(clusters([p, p, q, r])).toEqual([2, 1, 1]);
  expect(algebra([p, q], 0)).toBe('u(1)');
  expect(algebra([p, p], 0)).toBe('su(2)');
  expect(algebra([p, p], 1)).toBe('su(2) ⊕ u(1)');
  expect(algebra([p, p, p, q, r, r], 1)).toBe('su(3) ⊕ su(2) ⊕ u(1)³');
});
