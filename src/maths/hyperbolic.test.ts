import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import type { Vec2 } from '../kernel/types';
import { along, Chart } from './hyperbolic';

const number = (min: number, max: number) => fc.double({ min, max, noNaN: true });
const pair = (x: number, low: number, high: number) =>
  fc.tuple(number(-x, x), number(low, high)) as fc.Arbitrary<Vec2>;
const place = pair(0.6, -0.6, 0.6);
const charts = fc
  .tuple(number(-3, 3), number(0.2, 4), number(-3, 3), number(0.9, 3), fc.boolean())
  .map(([x, y, turn, disc, upright]) => new Chart([x, y, turn], upright ? 0 : disc));
const near = (a: Vec2, b: Vec2, digits = 8) => {
  expect(a[0]).toBeCloseTo(b[0], digits);
  expect(a[1]).toBeCloseTo(b[1], digits);
};
const length = (a: Vec2, b: Vec2) =>
  Math.acosh(1 + ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) / (2 * a[1] * b[1]));

test('a straight line: lengths add up along it', async () => {
  await fc.assert(
    fc.property(pair(3, 0.1, 5), pair(3, 0.1, 5), number(0, 1), (a, b, part) => {
      const whole = along(a, b, 0).length;
      expect(whole).toBeCloseTo(length(a, b), 6);
      if (whole < 1e-3) return;
      const { at } = along(a, b, part * whole);
      expect(length(a, at)).toBeCloseTo(part * whole, 5);
      expect(length(at, b)).toBeCloseTo((1 - part) * whole, 5);
    }),
  );
});

test('from the picture to the plane and back; rational points lie at the edge', async () => {
  await fc.assert(
    fc.property(charts, place, (chart, p) => {
      near(chart.to(chart.from(p)), p);
      const edge = chart.edge([3, 7]);
      if (chart.disc) expect(Math.hypot(...edge)).toBeCloseTo(chart.disc, 9);
      near(chart.to([3 / 7, 1e-12]), edge, 6);
    }),
  );
  near(new Chart([0.3, 1.2, 0], 1).edge([1, 0]), [0, 1]);
});

test('what the hand holds stays under it, and lengths do not change', async () => {
  await fc.assert(
    fc.property(charts, place, place, (chart, from, to) => {
      const next = new Chart(chart.pulled(from, to), chart.disc);
      near(next.from(to), chart.from(from), 6);
      const [p, q]: Vec2[] = [[0.1, 0.2], [-0.2, 0.1]]; // prettier-ignore
      expect(length(next.from(p), next.from(q))).toBeCloseTo(
        length(chart.from(p), chart.from(q)),
        6,
      );
      // A pure translation: the straight line through both places slides along itself.
      if (!chart.disc || length(chart.from(from), chart.from(to)) < 0.01) return;
      const [a, b] = [chart.from(from), chart.from(to)];
      const [c, d] = [next.from(from), next.from(to)];
      expect(length(c, d)).toBeCloseTo(length(a, b), 6);
      expect(length(c, b)).toBeCloseTo(length(c, d) + length(d, b), 5);
    }),
  );
});

test('beside the disc the hand turns it', () => {
  const chart = new Chart([0.4, 0.7, 0.2], 0.8);
  const turned = new Chart(chart.pulled([0.95, 0], [0.3, 0.3]), 0.8);
  near(turned.from([0, 0]), chart.from([0, 0]));
  near(turned.from([0.1 * Math.SQRT1_2, 0.1 * Math.SQRT1_2]), chart.from([0.1, 0]));
});
