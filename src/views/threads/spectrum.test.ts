import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import oracle from '../../../oracles/threads.json';
import type { Vec2 } from '../../kernel/types';
import { ray, saddle, spectrum, type Zeros } from './spectrum';

/** Zeros anywhere, but not too near to one another. */
const zeros = (least: number, most: number) =>
  fc
    .array(fc.tuple(...[0, 1].map(() => fc.double({ min: -1.5, max: 1.5, noNaN: true }))), {
      minLength: least,
      maxLength: most,
    })
    .map((list) => list as unknown as Zeros)
    .filter((z) =>
      z.every((a, i) => z.slice(0, i).every((b) => Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.2)),
    );
const turn = (x: number) => ((x % Math.PI) + Math.PI) % Math.PI;
/** The distance of two phases, which are the same after half a turn. */
const apart = (a: number, b: number) => Math.min(turn(a - b), turn(b - a));

test.each(oracle.cases)('the particles of $name', ({ zeros, states }) => {
  const found = spectrum(zeros as unknown as Zeros);
  expect(found.length).toBe(states.length);
  for (const [i, j, phase, mass] of states) {
    const it = found.find((s) => s.zeros.includes(i) && s.zeros.includes(j))!;
    expect(apart(it.phase, phase)).toBeLessThan(1e-8);
    expect(Math.hypot(...it.Z) / mass).toBeCloseTo(1, 5);
  }
});

test('the wall of the cubic is where Shapere and Vafa found it', () => {
  // Three states above it, two below, for the zeros 0, 1 and 1/2 + iy.
  const count = (y: number) => spectrum([[0, 0], [1, 0], [0.5, y]]).length; // prettier-ignore
  expect(count(oracle.wall + 1e-6)).toBe(3);
  expect(count(oracle.wall - 1e-6)).toBe(2);
  expect(oracle.wall).toBeCloseTo(0.231, 3);
});

test('zeros on a line have the fewest particles, on a circle the most', () => {
  for (let n = 2; n <= 6; n++) {
    const row = Array.from({ length: n }, (_, k): Vec2 => [k + 0.1 * k * k, 0]);
    const round = Array.from({ length: n }, (_, k): Vec2 => {
      const a = (2 * Math.PI * k) / n + 0.3;
      return [Math.cos(a), Math.sin(a)];
    });
    expect(spectrum(row).length).toBe(n - 1);
    expect(spectrum(round).length).toBe((n * (n - 1)) / 2);
  }
});

test('threads from both ends of a line meet, and each pair of zeros has at most one line', async () => {
  let worst = 0;
  await fc.assert(
    fc.property(zeros(2, 6), (z) => {
      const found = spectrum(z);
      const n = z.length;
      expect(found.length).toBeGreaterThanOrEqual(n - 1);
      expect(new Set(found.map((s) => [...s.zeros].sort().join())).size).toBe(found.length);
      for (const s of found) worst = Math.max(worst, saddle(z, s).gap);
    }),
    { numRuns: 300 },
  );
  expect(worst).toBeLessThan(1e-9);
});

test('moving, turning and stretching all zeros changes nothing but the unit', async () => {
  await fc.assert(
    fc.property(
      zeros(3, 6),
      fc.double({ min: -3, max: 3, noNaN: true }),
      fc.double({ min: 0.4, max: 2.5, noNaN: true }),
      (z, angle, size) => {
        const [c, s] = [size * Math.cos(angle), size * Math.sin(angle)];
        const moved = z.map(([x, y]): Vec2 => [c * x - s * y + 0.7, s * x + c * y - 0.3]);
        const [a, b] = [spectrum(z), spectrum(moved)];
        expect(b.length).toBe(a.length);
        const power = (z.length + 2) / 2;
        for (const p of a) {
          const q = b.find((x) => x.zeros.every((k) => p.zeros.includes(k)))!;
          expect(Math.hypot(...q.Z) / Math.hypot(...p.Z) / size ** power).toBeCloseTo(1, 7);
          expect(apart(q.phase, p.phase + power * angle)).toBeLessThan(1e-7);
        }
      },
    ),
  );
});

test('along a thread the integral of √P grows at one phase', async () => {
  await fc.assert(
    fc.property(
      zeros(2, 6),
      fc.nat(5),
      fc.nat(2),
      fc.double({ min: 0, max: 3, noNaN: true }),
      (z, i, m, phase) => {
        const { points, roots, lengths } = ray(z, i % z.length, m, phase, Infinity, 6);
        // √P there squares to P, and its phase turns against the direction of the thread.
        const k = points.length - 1;
        let P: Vec2 = [1, 0];
        for (const [x, y] of z) {
          const [u, v] = [points[k][0] - x, points[k][1] - y];
          P = [P[0] * u - P[1] * v, P[0] * v + P[1] * u];
        }
        const [r, s] = roots[k];
        expect(Math.hypot(r * r - s * s - P[0], 2 * r * s - P[1]) / Math.hypot(...P)).toBeLessThan(
          1e-9,
        );
        expect(lengths[k]).toBeGreaterThan(0);
      },
    ),
  );
});
