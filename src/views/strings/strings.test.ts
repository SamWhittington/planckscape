import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import gold from '../../../oracles/strings.json';
import { balance, COUNT, curve, cuspsOf, LENGTH, loopOf, place, speed, type Place } from './loop';
import { circles, lineAndCircle, radiated, towards } from './waves';

/** Closed curves through a dozen places on the sphere, as a hand might draw them. */
const drawn = fc
  .array(fc.tuple(fc.integer({ min: -314, max: 314 }), fc.integer({ min: -120, max: 120 })), {
    minLength: 5,
    maxLength: 12,
  })
  .map((l) => l.flatMap(([a, b]) => [a / 100, b / 100]))
  .filter((k) => new Set(k).size > 6);
const mean = (p: readonly Place[]) =>
  Math.hypot(...[0, 1, 2].map((k) => p.reduce((s, q) => s + q[k], 0) / p.length));

test('any drawing is balanced by a flight, and stays on the sphere', async () => {
  await fc.assert(
    fc.property(drawn, (knots) => {
      const p = balance(curve(knots));
      expect(p.length).toBe(COUNT);
      expect(mean(p)).toBeLessThan(1e-9);
      for (const q of p) expect(Math.hypot(...q)).toBeCloseTo(1, 12);
    }),
    { numRuns: 40 },
  );
});

test('the string obeys the wave equation and its constraints, closes, and repeats after half its length', async () => {
  await fc.assert(
    fc.property(
      drawn,
      drawn,
      fc.integer({ min: 0, max: 99 }),
      fc.integer({ min: 0, max: 99 }),
      (one, two, i, j) => {
        const loop = loopOf(one, two);
        const [t, s] = [(i / 100) * LENGTH, (j / 100) * LENGTH];
        const h = LENGTH / COUNT;
        const at = (dt: number, ds: number) => place(loop, t + dt, s + ds);
        const [n, e, w, o] = [at(h, 0), at(0, h), at(0, -h), at(-h, 0)];
        const minus = (p: Place, q: Place) => p.map((x, k) => x - q[k]);
        // X(t + h) + X(t - h) = X(s + h) + X(s - h): d'Alembert, exact for polygons too.
        for (let k = 0; k < 3; k++) expect(n[k] + o[k]).toBeCloseTo(e[k] + w[k], 9);
        const [p, q] = [
          minus(at(h / 2, h / 2), at(-h / 2, -h / 2)),
          minus(at(h / 2, -h / 2), at(-h / 2, h / 2)),
        ];
        // Its two waves run at the speed of light: nothing is ever longer than one of its pieces.
        expect(Math.hypot(...p)).toBeLessThanOrEqual(h + 1e-9);
        expect(Math.hypot(...q)).toBeLessThanOrEqual(h + 1e-9);
        at(0, LENGTH).forEach((x, k) => expect(x).toBeCloseTo(at(0, 0)[k], 9));
        at(LENGTH / 2, LENGTH / 2).forEach((x, k) => expect(x).toBeCloseTo(at(0, 0)[k], 9));
        expect(loop.spin).toBeLessThanOrEqual(1 + 1e-9);
      },
    ),
    { numRuns: 60 },
  );
});

test('it cracks at the speed of light, there and only there', async () => {
  await fc.assert(
    fc.property(drawn, drawn, (one, two) => {
      const loop = loopOf(one, two);
      for (const { t, s } of loop.cusps) {
        // The two pieces that cross differ in direction by less than one step of each curve.
        const step = loop.curves.map((c, k) => {
          const i = Math.floor(((((k ? s + t : s - t) / LENGTH) % 1) + 1) * COUNT);
          return Math.max(
            ...[-1, 0, 1].map((d) => {
              const [p, q] = [c[(i + d + COUNT) % COUNT], c[(i + d + 1 + COUNT) % COUNT]];
              return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
            }),
          );
        });
        const most = Math.min(Math.PI, 1.1 * (step[0] + step[1]) + 1e-6);
        expect(speed(loop, t, s)).toBeGreaterThanOrEqual(Math.cos(most / 2));
      }
    }),
    { numRuns: 25 },
  );
  // Closed curves on a sphere cross an even number of times.
  await fc.assert(
    fc.property(drawn, drawn, (one, two) => {
      expect(cuspsOf(loopOf(one, two).curves).length % 2).toBe(0);
    }),
    { numRuns: 40 },
  );
});

test('the waves of a circle that collapses, and of a doubled rod', () => {
  // From Bessel functions, and by an integral over the world sheet itself: they tell the two senses apart.
  for (const [sense, m, power] of [
    [1, 1, 1.978374],
    [1, 2, 1.426683],
    [-1, 1, 37.79386],
    [-1, 2, 13.904485],
  ])
    expect(radiated(...circles(sense, 256), m, 60) / power, `${sense} ${m}`).toBeCloseTo(1, 2);
  // Nothing leaves along the axis of the circle that collapses.
  expect(towards(...circles(1, 256), 1, 0, Math.PI / 2)).toBeLessThan(1e-9);
});

test('the waves of the string of Allen, Casper and Ottewill', () => {
  for (const { m, power } of gold.tones.filter((x) => x.m < 13))
    expect(radiated(...lineAndCircle(128), m, 60) / power, `${m}`).toBeCloseTo(1, 2);
});
