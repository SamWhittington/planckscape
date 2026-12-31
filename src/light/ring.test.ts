import { describe, expect, test } from 'vitest';
import gold from '../../oracles/ring.json';
import { js32 } from '../kernel/js32';
import * as kerr from './kerr';
import { echo } from './orbits';
import * as exact from './ring';

const single = js32<typeof exact>('src/light/ring.ts');
const turn = (x: number) => Math.abs(Math.atan2(Math.sin(x), Math.cos(x)));
type Case = (typeof gold)[number];
const follow = (k: typeof exact, c: Case, fine: number) =>
  k.ring(
    c.r,
    c.th,
    c.a,
    c.q2,
    c.c,
    c.side,
    c.off as never,
    1 / kerr.horizon(c.a, c.q2),
    1e9,
    fine,
    6000,
  );

/** How far a ray is from the reference: worst error of 1/r and azimuth of the last passages, and of the direction. */
const compare = (light: kerr.Light, c: Case) => {
  const last = c.passages.slice(-4).reverse();
  let worst = 0;
  last.forEach(([r, phi], i) => {
    worst = Math.max(worst, Math.abs(1 / light[0][i] - 1 / r), turn(light[1][i] - phi) / 10);
  });
  const far = c.far ? Math.hypot(...c.far.map((x, k) => x - light[2][k])) : 0;
  return { fate: light[2][3], count: light[3], worst, far };
};

describe('against 40 digits (oracles/ring.wls)', () => {
  test('in 64 bits, down to a distance of 1e-13 from the ring', () => {
    for (const c of gold) {
      const got = compare(follow(exact, c, 8), c);
      expect(got.fate, JSON.stringify(c)).toBe(c.far ? 1 : 0);
      expect(got.count).toBe(c.passages.length);
      expect(got.worst, JSON.stringify(c)).toBeLessThan(1e-6);
      expect(got.far, JSON.stringify(c)).toBeLessThan(1e-6);
    }
  });

  test('in 32 bits, with the usual step', () => {
    for (const c of gold) {
      const got = compare(follow(single, c, 1), c);
      expect(got.fate, JSON.stringify(c)).toBe(c.far ? 1 : 0);
      expect(got.count).toBe(c.passages.length);
      expect(got.worst, JSON.stringify(c)).toBeLessThan(2e-3);
      expect(got.far, JSON.stringify(c)).toBeLessThan(4e-3);
    }
  });
});

test('far from the ring it is the ordinary ray', () => {
  const [r, th, a, q2, c] = [26, 1.2, 0.9, 0.1, 2.8];
  const [x, y] = exact.rim(r, th, a, q2, c, 1);
  for (const off of [
    [0.05, 0.02],
    [-0.03, 0.04],
    [0.001, -0.02],
  ] as const) {
    const [u, v] = [x + off[0], y + off[1]];
    const m = Math.hypot(1, u, v);
    const ray = kerr.eye(r, th, a, q2, [-1 / m, -v / m, u / m], false);
    const usual = kerr.trace(ray, a, q2, 1, 1e9, false, false, 16, 9000);
    const near = exact.ring(r, th, a, q2, c, 1, off, 1, 1e9, 16, 9000);
    expect(near[3]).toBe(usual[3]);
    expect(near[2][3]).toBe(usual[2][3]);
    if (usual[2][3] === 1) near[2].forEach((x, k) => expect(x).toBeCloseTo(usual[2][k], 6));
  }
});

test('the rays wind as the theory of the echoes says', () => {
  const [a, c] = [0.94, 2.35];
  const { growth, turn: angle } = echo(c, a, 0);
  // The same passage, one half turn later, belongs to a sight exp(growth) closer to the ring.
  const at = (off: number) => exact.ring(26, 0.3, a, 0, c, 1, [0, off], 1, 1e9, 4, 6000);
  const near = at(1e-8);
  const nearer = at(1e-8 * Math.exp(-growth));
  // After one more half turn north and south are exchanged, so compare after two.
  const nearest = at(1e-8 * Math.exp(-2 * growth));
  expect(nearer[3]).toBe(near[3] + 1);
  expect(nearest[3]).toBe(near[3] + 2);
  expect(nearest[0][0]).toBeCloseTo(near[0][0], 5);
  // Followed back, the light turns the other way.
  expect(turn(nearest[1][0] - near[1][0] + 2 * angle)).toBeLessThan(1e-5);
});
