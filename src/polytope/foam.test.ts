import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import gold from '../../oracles/foam.json';
import { turaevViro } from '../recoupling/statesum';
import { lens as chain, plumbing, POINCARE } from '../recoupling/surgery';
import { build, type Built, type Seed } from './foam';
import { lens, light, poincare, quaternions, ring, shown, value, type Universe } from './universe';

const counts = (f: Built) => [f.cells, f.films, f.borders.length, f.corners.length];
const one: Seed = { at: [1, 0, 0, 0], size: 1 };
const other: Seed = { at: [0, 0, 1, 0], size: 1 };
/** Evenly between -1 and 1. */
const part = fc.integer({ min: -10_000, max: 10_000 }).map((n) => n / 10_000);
const place = fc
  .tuple(part, part, part, part)
  .filter((x) => Math.hypot(...x) > 0.2 && Math.hypot(...x) < 1);
const seedsOf = (u: Universe) => (list: number[][]) =>
  list.map((x): Seed => ({ at: u.tidy(x), size: 1 }));

test("one bubble in Poincaré's sphere makes the smallest foam of it, with five corners (Regina)", () => {
  expect(counts(build(poincare(), [one])!)).toEqual(gold.dodecahedral.counts);
  expect(build(poincare(), [one])!.sides[0]).toHaveLength(12);
});

test('two lens spaces share one foam in the picture, and the sum tells them apart', () => {
  const [a, b] = [1, 2].map((q) => build(lens(7, q), [one, other])!);
  expect(counts(a)).toEqual([2, 9, 14, 7]);
  expect(counts(b)).toEqual(counts(a));
  const orbit = (q: number) =>
    [one, other]
      .flatMap(({ at }) =>
        Array.from({ length: 7 }, (_, g) =>
          lens(7, q)
            .copy(g, at)
            .map((v) => (v + 1e-12).toFixed(9))
            .join(),
        ),
      )
      .sort();
  expect(orbit(1)).toEqual(orbit(2));
  expect(turaevViro(a, 5)).toBeCloseTo(turaevViro(b, 5), 12);
  expect(turaevViro(a, 7)).toBeCloseTo(0.5, 12);
  expect(turaevViro(b, 7)).toBeCloseTo(0, 12);
});

test.each([
  ['sphere', lens(1, 1), [1], 6, 8],
  ['Poincaré', poincare(), POINCARE, 1, 2],
  ['cube', quaternions(), [2, [2], [2], [2]], 1, 3],
  ['L(7, 1)', lens(7, 1), chain(7, 1), 2, 3],
  ['L(7, 2)', lens(7, 2), chain(7, 2), 1, 3],
] as const)(
  'wherever the bubbles are, the sum over spins is the same: %s',
  async (_, universe, surgery, least, most) => {
    let foams = 0;
    await fc.assert(
      fc.property(
        fc.array(place, { minLength: least, maxLength: most }).map(seedsOf(universe)),
        (seeds) => {
          const f = build(universe, seeds);
          if (!f) return;
          foams++;
          expect(f.cells - f.films + f.borders.length - f.corners.length).toBe(0);
          expect(f.borders.length).toBe(2 * f.corners.length);
          expect(Math.abs(turaevViro(f, 5) - plumbing(surgery as never, 5))).toBeLessThan(1e-12);
        },
      ),
      { numRuns: 40 },
    );
    expect(foams).toBeGreaterThan(25);
  },
);

test('S² × S¹ has one state, and foams that are none are refused', async () => {
  const universe = ring(3, 9);
  let foams = 0;
  await fc.assert(
    fc.property(fc.tuple(place, place, place, place), (list) => {
      const seeds = list.map((x, i): Seed => {
        const r = Math.hypot(x[0], x[1], x[2]);
        return { at: x.slice(0, 3).map((v) => (v / r) * 3 ** ((i - 1.5) / 4)), size: 1 };
      });
      const f = build(universe, seeds);
      if (!f) return;
      foams++;
      expect(Math.abs(turaevViro(f, 5) - 1)).toBeLessThan(1e-12);
    }),
    { numRuns: 60 },
  );
  expect(foams).toBeGreaterThan(5);
});

test('copies are a group of motions, and the flight goes with them', () => {
  for (const u of [lens(7, 2), poincare(), quaternions(), ring()]) {
    const x = u.tidy([0.3, -0.5, 0.2, 0.7].slice(0, u.dimensions));
    const same = (a: readonly number[], b: readonly number[]) =>
      a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 10));
    for (const [g, h] of [
      [1, 2],
      [3, 5],
      [2, 2],
    ]) {
      const [a, b] = [g % u.copies, h % u.copies];
      same(u.copy(a, u.copy(b, x)), u.copy(u.times(a, b), x));
      same(u.copy(u.inverse(a), u.copy(a, x)), x);
      same(u.fly(u.copy(a, x), 0.13), u.copy(a, u.fly(x, 0.13)));
    }
    same(u.find(light(shown(u.show(x)))), x);
    // A bubble that just appears at y is as near to y as the others.
    const [y, q] = [u.show(x), u.nearness(u.copy(1, x), 1)];
    expect(value(u.nearness(x, u.bud(x, value(q, y))), y)).toBeCloseTo(value(q, y), 10);
  }
  // Round a sphere one comes home; round S² × S¹ one comes to the next copy.
  poincare()
    .fly([1, 0, 0, 0], 1)
    .forEach((v, i) => expect(v).toBeCloseTo(Number(i === 0), 12));
});
