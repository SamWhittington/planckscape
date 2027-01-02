import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import type { Vec3 } from '../kernel/types';
import {
  boost,
  centred,
  centring,
  crowded,
  drawn,
  inverse,
  move,
  parts,
  rotation,
  times,
  whole,
} from './lorentz';
import { chance } from './random';

const number = fc.double({ min: -2, max: 2, noNaN: true });
const map = fc
  .tuple(
    number,
    number,
    number,
    fc.double({ min: 0.1, max: 2, noNaN: true }),
    number,
    number,
    number,
  )
  .map(whole);
const cloud = (seed: number, n: number) => {
  const die = chance(seed);
  return Float64Array.from(
    Array.from({ length: n }, () => {
      const p = [die.normal(), die.normal(), die.normal() + 1];
      return p.map((x) => x / Math.hypot(...p));
    }).flat(),
  );
};

test('a map keeps the light cone, and its parts make it again', async () => {
  await fc.assert(
    fc.property(map, (m) => {
      const back = times(m, inverse(m));
      back.forEach((x, i) => expect(x).toBeCloseTo(Number(i % 5 === 0), 8));
      whole(parts(m)).forEach((x, i) => expect(x).toBeCloseTo(m[i], 7));
    }),
  );
});

test('points stay on the sphere, and their cross-ratios stay', async () => {
  const far = (p: ArrayLike<number>, i: number, j: number) =>
    Math.hypot(p[3 * i] - p[3 * j], p[3 * i + 1] - p[3 * j + 1], p[3 * i + 2] - p[3 * j + 2]);
  const ratio = (p: ArrayLike<number>) =>
    (far(p, 0, 1) * far(p, 2, 3)) / (far(p, 0, 2) * far(p, 1, 3));
  await fc.assert(
    fc.property(map, fc.nat(1e6), (m, seed) => {
      const p = cloud(seed, 4);
      const q = move(m, p, new Float64Array(12));
      for (let i = 0; i < 4; i++)
        expect(Math.hypot(...q.subarray(3 * i, 3 * i + 3))).toBeCloseTo(1, 9);
      expect(ratio(q) / ratio(p)).toBeCloseTo(1, 7);
    }),
  );
});

test('a boost magnifies by its exponential where it leads away from', () => {
  const p: Vec3 = [0.6, 0, 0.8];
  const m = boost([-1.2 * p[0], 0, -1.2 * p[2]]);
  const near = [p[0] + 0.8e-6, 0, p[2] - 0.6e-6];
  const [a, b] = [p, near].map((x) => move(m, x, [0, 0, 0]));
  expect(a[0]).toBeCloseTo(0.6, 9);
  expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 1e-6).toBeCloseTo(Math.exp(1.2), 4);
});

test('the middle of a cloud does not depend on how it was moved before', () => {
  const p = cloud(5, 200);
  const once = move(centred(p), p, new Float64Array(600));
  const other = move(times(boost([1, -2, 0.5]), rotation([1, 2, 3, 4])), p, new Float64Array(600));
  const twice = move(centred(other), other, new Float64Array(600));
  for (const q of [once, twice])
    for (const k of [0, 1, 2]) expect(q.reduce((s, x, i) => s + (i % 3 === k ? x : 0), 0)).toBeCloseTo(0, 9); // prettier-ignore
  // The same up to a rotation: all distances agree.
  for (let i = 0; i < 199; i++) {
    const d = (q: Float64Array) => Math.hypot(...[0, 1, 2].map((k) => q[3 * i + k] - q[3 * i + 3 + k])); // prettier-ignore
    expect(d(twice)).toBeCloseTo(d(once), 8);
  }
});

test('a point is drawn to another, the one opposite stays, and what is between goes the less the further away', () => {
  const points = cloud(8, 60);
  for (let i = 0; i < 20; i++) {
    const [a, b] = [0, 1].map((k) => [...points.subarray(6 * i + 3 * k, 6 * i + 3 * k + 3)] as unknown as Vec3); // prettier-ignore
    const near = a.map((x, k) => x + 0.1 * (b[k] - x));
    const to = near.map((x) => x / Math.hypot(...near)) as unknown as Vec3;
    const m = drawn(a, to);
    move(m, a, [0, 0, 0]).forEach((x, k) => expect(x).toBeCloseTo(to[k], 12));
    const other = a.map((x) => -x);
    move(m, other, [0, 0, 0]).forEach((x, k) => expect(x).toBeCloseTo(other[k], 12));
    const far = (p: readonly number[], q: readonly number[]) => Math.hypot(...p.map((x, k) => x - q[k])); // prettier-ignore
    for (let j = 0; j < 60; j++) {
      const p = [...points.subarray(3 * j, 3 * j + 3)];
      const q = move(m, p, [0, 0, 0]);
      expect(Math.hypot(...q)).toBeCloseTo(1, 12);
      // (1 + cos θ)/2 of the way at the first point, but for the square of that.
      const share = (1 + p[0] * a[0] + p[1] * a[1] + p[2] * a[2]) / 2;
      expect(far(p, q)).toBeLessThan(far(a, to) * (share + 2 * far(a, to)) + 1e-12);
    }
  }
});

test('the middle is found from nearby as from nowhere', () => {
  const points = cloud(3, 400);
  const m = centred(points);
  const again = centring(points, times(m, boost([0.01, 0, -0.02])))!;
  const mean = [0, 0, 0];
  move(again, points, new Float64Array(points.length)).forEach((x, i) => (mean[i % 3] += x / 400));
  expect(Math.hypot(...mean)).toBeLessThan(1e-12);
});

test('where half of the points coincide they have no middle, and that is said', () => {
  const die = chance(9);
  const points = (alike: number) => {
    const out = new Float64Array(3 * 400);
    const at = [0.6, 0, 0.8];
    for (let i = 0; i < 400; i++) {
      const v = [0, 1, 2].map(() => die.normal());
      const long = Math.hypot(...v);
      // In any order, and not quite at one place.
      const one = (i * 7919) % 400 < alike;
      const p = v.map((x, k) => (one ? at[k] + 1e-9 * x : x / long));
      for (let k = 0; k < 3; k++) out[3 * i + k] = p[k] / Math.hypot(...p);
    }
    return out;
  };
  for (const [alike, none] of [
    [0, false],
    [120, false],
    [190, false],
    [202, true],
    [399, true],
  ] as const) {
    const p = points(alike);
    expect(crowded(p), `${alike} of 400`).toBe(none);
    expect(centring(p) === null, `${alike} of 400`).toBe(none);
    expect(centred(p).every(Number.isFinite)).toBe(true);
  }
});
