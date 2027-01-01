import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import gold from '../../../oracles/k3.json';
import { gauss, localAt, square } from './curvature';
import { miss, basisOf, sample, solve, type Metric, type Quartic } from './metric';
import { geodesic, shaped } from './shape';
import { gradient, height, mesh, nodes, onto, reach, through } from './surface';

const asQuartic = ([a, b, c]: number[]): Quartic => ({ a, b, c });
const at = (p: readonly number[]) => [p[0], 0, p[1], 0, p[2], 0, 1, 0];
const fits = new Map<string, Metric>();
const fit = (q: Quartic, k: number, lines: number): Metric => {
  const key = JSON.stringify([q, k]);
  if (!fits.has(key)) fits.set(key, solve(q, k, sample(q, lines)));
  return fits.get(key)!;
};

test('as many forms as Headrick and Nassar’s count for a basis would give', () => {
  // Monomials without w⁴: C(k + 3, 3) − C(k − 1, 3), the sections of O(k) on a quartic, 2k² + 2.
  for (const k of [2, 4, 6, 8]) expect(basisOf(k).monomials).toBe(2 * k * k + 2);
});

test('curvature agrees with another program that differentiates by differences (oracles/k3.py)', () => {
  for (const { q, sigma, points } of gold.cases) {
    const quartic = asQuartic(q);
    const metric = fit(quartic, 6, 1200);
    expect(metric.sigma / sigma).toBeGreaterThan(0.8);
    expect(metric.sigma / sigma).toBeLessThan(1.25);
    for (const [x, y, z, k] of points) {
      expect(height(quartic, x, y, z)).toBeCloseTo(0, 9);
      // Two samples of points give metrics that differ by about σ, and curvatures by some tens of it.
      expect(Math.abs(gauss(localAt(quartic, metric, at([x, y, z]), true, true)) - k)).toBeLessThan(0.03 + 40 * sigma); // prettier-ignore
    }
  }
});

test('the mean of |R|² is the Euler number of K3', () => {
  for (const c of [1, -1]) {
    const q = { a: 0, b: 0, c };
    const metric = fit(q, 4, 500);
    const s = sample(q, 1500, 9);
    let sum = 0;
    s.weight.forEach((w, n) => (sum += w * square(localAt(q, metric, s.points.subarray(8 * n, 8 * n + 8), false, true)))); // prettier-ignore
    expect(Math.abs(sum - 24)).toBeLessThan(0.6);
  }
});

test('the error falls by a factor from degree to degree', () => {
  const q = { a: 0, b: 0, c: 1 };
  const [a, b, c] = [2, 4, 6].map((k) => fit(q, k, k === 6 ? 1200 : 500).sigma);
  expect(a / b).toBeGreaterThan(7);
  expect(b / c).toBeGreaterThan(7);
});

test('areas: 2π for x⁴ + y⁴ + z⁴ = 1, and everywhere what |Ω| says', () => {
  for (const { q, eta } of gold.cases) {
    const quartic = asQuartic(q);
    const surface = mesh(quartic, 90);
    const { area, bend } = shaped(quartic, fit(quartic, 6, 1200), surface);
    // In space Ω is dA over the slope of the quartic.
    let omega = 0;
    const { places: P, index: T } = surface;
    for (let t = 0; t < T.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => [...P.subarray(3 * T[t + k], 3 * T[t + k] + 3)]);
      const [u, v] = [b, c].map((x) => x.map((y, k) => y - a[k]));
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const slope = [a, b, c].map((x) => 1 / Math.hypot(...gradient(quartic, x[0], x[1], x[2])));
      omega += (Math.hypot(...n) / 6) * (slope[0] + slope[1] + slope[2]);
    }
    expect(area / (Math.sqrt(eta) * omega)).toBeCloseTo(1, 2);
    expect(bend / (2 * Math.PI)).toBeCloseTo(surface.euler, 1);
    if (q[2] < 0) expect(area / gold.fermat.area).toBeCloseTo(1, 3);
  }
});

test('the surface has the shape that the nodes say', () => {
  for (const [q, euler] of [
    [{ a: 0, b: 0, c: -1 }, 2],
    [{ a: 0.6, b: -1.8, c: 1 }, -8],
    [{ a: 0, b: -1.39, c: 1 }, 16],
    [{ a: 0, b: -2.05, c: 1 }, 4],
  ] as const) {
    const m = mesh(q, 60);
    expect(m.euler).toBe(euler);
    for (let i = 0; i < m.places.length; i += 3)
      expect(Math.abs(height(q, m.places[i], m.places[i + 1], m.places[i + 2]))).toBeLessThan(1e-6);
  }
  // Between b = −2 and −√2 twelve necks join eight corners.
  const [first] = nodes({ a: 0, b: -1.45, c: 1 });
  expect(first).toMatchObject({ count: 12, by: 'b' });
  expect(first.change).toBeCloseTo(1.45 - Math.SQRT2, 12);
  // Nodes need not be real: those for b > 0 count too, and below c = 0 only that in the middle is left.
  expect(nodes({ a: 0, b: 1.6, c: 2 })[0]).toMatchObject({ count: 8, by: 'b' });
  expect(nodes({ a: 0, b: 1.6, c: 2 })[0].change).toBeCloseTo(4 / Math.sqrt(6) - 1.6, 12);
  expect(nodes({ a: 0.5, b: 1, c: -0.3 })[0]).toMatchObject({ count: 1, by: 'c', change: 0.3 });
});

test('geodesics: of fourth order, and in a mirror of the surface they stay', () => {
  const q = { a: 0.6, b: -1.8, c: 1 };
  const metric = fit(q, 4, 500);
  const from = onto(q, [0.4, 0.3, 1]);
  const end = (step: number) => geodesic(q, metric, from, [1, 0.2, -0.3], 2, step).slice(-3);
  const [a, b, c] = [end(0.1), end(0.05), end(0.0125)];
  const off = (x: Float64Array) => Math.hypot(...x.map((v, k) => v - c[k]));
  expect(off(a) / off(b)).toBeGreaterThan(8);
  const p = onto(q, [0.9, 0.9, 0.5]);
  const [u, , w] = gradient(q, ...p);
  // The steps are taken in y and z, or in x and z, and so leave the mirror x = y a little.
  const leaves = (step: number) => {
    const [x, y] = geodesic(q, metric, p, [w, w, -2 * u], 4, step).slice(-3);
    return Math.abs(x - y);
  };
  expect(leaves(0.05) / leaves(0.0125)).toBeGreaterThan(100);
  expect(leaves(0.0125)).toBeLessThan(1e-4);
});

test('a pull takes the surface to the hand by the least change', async () => {
  const inside = fc.double({ min: -1.2, max: 1.2, noNaN: true });
  await fc.assert(
    fc.property(inside, inside, inside, (x, y, z) => {
      const q = { a: 0.3, b: -1.6, c: 0.9 };
      const now = through(q, [x, y, z]);
      expect(height(now, x, y, z)).toBeCloseTo(0, 10);
      expect(through(now, [x, y, z]).b).toBeCloseTo(now.b, 10);
    }),
  );
  expect(reach({ a: 0, b: 0, c: 1 })).toBe(0);
});

test('a pull stays within the limits, comes as near to the hand as they allow, and leaves a surface', async () => {
  const limits = [[-0.85, 1.8], [-4, 1], [-2, 4]] as const; // prettier-ignore
  const from = fc.constantFrom(
    { a: 0, b: -1.5, c: 1 },
    { a: 0.6, b: -1.8, c: 1 },
    { a: 0, b: 0, c: -1 },
    { a: -0.85, b: -0.8, c: 0.52 },
  );
  const far = fc.double({ min: -6, max: 6, noNaN: true });
  await fc.assert(
    fc.property(from, fc.tuple(far, far, far), (q, p) => {
      // In the very middle there is only a point left: the picture does not go there.
      fc.pre(Math.hypot(...p) > 0.1);
      const now = through(q, p, limits);
      [now.a, now.b, now.c].forEach((x, i) => {
        expect(x).toBeGreaterThanOrEqual(limits[i][0] - 1e-12);
        expect(x).toBeLessThanOrEqual(limits[i][1] + 1e-12);
      });
      expect(reach(now)).toBeGreaterThan(0);
      // It reaches the hand, or all that could still bring it nearer stands at its limit.
      const off = height(now, ...p);
      if (Math.abs(off) > 1e-7 * (1 + Math.hypot(...p) ** 4)) {
        const end = off > 0 ? 0 : 1;
        expect(now.b).toBeCloseTo(limits[1][end], 10);
        expect(now.c).toBeCloseTo(limits[2][end], 10);
      }
      // A hand that stays where it is changes nothing more.
      const again = through(now, p, limits);
      expect(Math.abs(again.a - now.a) + Math.abs(again.b - now.b) + Math.abs(again.c - now.c)).toBeLessThan(1e-7); // prettier-ignore
    }),
    { numRuns: 2000, examples: [[{ a: 0, b: -1.5, c: 1 }, [6, 0, 0]]] },
  );
});

test('where the fit is no metric the geodesic ends, and never leaves the surface', () => {
  for (const q of [
    { a: -0.85, b: -4, c: 0.5 },
    { a: -0.85, b: -2.61, c: -2 },
    { a: 1.8, b: -3.89, c: 4 },
  ]) {
    const metric = solve(q, 4, sample(q, 200));
    const from = onto(q, [...mesh(q, 20).places.subarray(0, 3)]);
    const [u, v] = gradient(q, ...from);
    const line = geodesic(q, metric, from, [v, -u, 0].map((x) => x / Math.hypot(u, v)), 14, 0.025); // prettier-ignore
    expect(line.every(Number.isFinite)).toBe(true);
    for (let i = 0; i < line.length; i += 3) {
      const p = [...line.subarray(i, i + 3)] as [number, number, number];
      expect(Math.hypot(...p)).toBeLessThan(1.01 * Math.sqrt(3) * reach(q));
      expect(Math.abs(height(q, ...p))).toBeLessThan(1e-5 * (1 + reach(q) ** 4));
    }
  }
});

test('σ at other points than those of the fit is about the same where the surface is smooth, and no less', () => {
  for (const [q, most] of [
    [{ a: 0, b: 0, c: -1 }, 1.3],
    [{ a: 0, b: -1.5, c: 1 }, 1.6],
  ] as const) {
    // prettier-ignore
    const metric = fit(q, 4, 500);
    const there = miss(q, metric, sample(q, 1000, 2));
    expect(there / metric.sigma).toBeGreaterThan(0.9);
    expect(there / metric.sigma).toBeLessThan(most);
  }
});
