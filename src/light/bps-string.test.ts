import { describe, expect, test } from 'vitest';
import gold from '../../oracles/fuzzball.json';
import { js32 } from '../kernel/js32';
import type { Vec3 } from '../kernel/types';
import * as string from './bps-string';

const { corners, far, near, travel } = string;
/** Lays a polygon of the reference, each side in two equal parts: the same profile. */
const lay = (name: string) => {
  const X = gold.curves[name as keyof typeof gold.curves];
  X.forEach((p, i) => {
    const q = X[(i + 1) % X.length];
    corners[2 * i] = [p[0], p[1], p[2], 0];
    corners[2 * i + 1] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, 0];
  });
};
/** The reference sums over points: right next to the string, or where light is chaotic, it cannot say. */
const sure = gold.rays.filter((r) => r.near > 0.003 && r.grows < 2e4);
const ways = (fine: number) =>
  sure.map((r) => {
    lay(r.curve);
    const [to, delay] = travel(r.eye as never, r.look as never, 1, 1e4, 0, fine, 20000);
    return { r, to, delay, off: Math.hypot(...r.to.map((x, k) => x - to[k])) };
  });

test('light goes where the metric in six dimensions sends it, and needs as long (oracles/fuzzball.py)', () => {
  expect(sure.length).toBeGreaterThan(20);
  for (const { r, to, delay, off } of ways(6)) {
    expect(to[3]).toBe(1);
    expect(off, JSON.stringify(r)).toBeLessThan(4e-4);
    expect(Math.abs(delay - r.delay), JSON.stringify(r)).toBeLessThan(0.03);
  }
});

test('with the usual step the error stays a small part of what the light is scattered by', () => {
  const errors = ways(1).map(({ off, r }) => off / Math.max(1, r.grows));
  errors.sort((a, b) => a - b);
  expect(errors[errors.length >> 1]).toBeLessThan(2e-4);
});

describe('the split into a near and a far part', () => {
  const R = 0.13;
  const places = [0.004, 0.02, 0.07, 0.12, 0.2, 0.6].map((d): Vec3 => {
    lay('wavy');
    const [x, y, z] = corners[17];
    return [x + 0.6 * d, y - 0.64 * d, z + 0.48 * d];
  });

  test('loses nothing', () => {
    for (const x of places) {
      const [whole, a, b] = [near(x, 1e6), near(x, R), far(x, R, true)];
      const size = Math.hypot(...whole[0].slice(0, 3));
      whole[0].forEach((v, i) => expect(Math.abs(a[0][i] + b[0][i] - v) / size).toBeLessThan(3e-3));
      [0, 1, 2].forEach((i) =>
        expect(Math.abs(a[1][i] + b[1][i] - whole[1][i]) / size).toBeLessThan(3e-3),
      );
    }
  });

  test('outside, the field turned inside out is the same field', () => {
    for (const x of [
      [1.5, -0.4, 0.3],
      [0.2, 5, -9],
    ] as unknown as Vec3[]) {
      const r2 = x[0] ** 2 + x[1] ** 2 + x[2] ** 2;
      const [whole, out] = [near(x, 1e6), far([x[0] / r2, x[1] / r2, x[2] / r2], 1, false)];
      whole[0].forEach((v, i) => expect(out[0][i] / r2 / v).toBeCloseTo(1, 4));
      whole[2].forEach((v, i) => expect(out[2][i] / r2).toBeCloseTo(v, 4));
    }
  });

  test('survives 32 bits', () => {
    const single = js32<typeof string>('src/light/bps-string.ts');
    corners.forEach((c, i) => (single.corners[i] = c));
    for (const x of places) {
      const [a, b] = [near(x, R), single.near(x, R)];
      const size = Math.hypot(...a[0].slice(0, 3)) + 1;
      a[0].forEach((v, i) => expect(Math.abs(b[0][i] - v) / size).toBeLessThan(1e-4));
    }
  });
});

test('the curl is that of the drag, and the slope that of h', () => {
  lay('wavy');
  const [x, e]: [Vec3, number] = [[0.3, -0.5, 0.2], 1e-5];
  const move = (k: number, by: number) =>
    near(x.map((v, i) => v + (i === k ? by : 0)) as never, 1e6);
  const d = [0, 1, 2].map((k) => {
    const [a, b] = [move(k, e), move(k, -e)];
    return { h: (a[0][3] - b[0][3]) / 2 / e, w: a[2].map((v, i) => (v - b[2][i]) / 2 / e) };
  });
  const [slope, curl] = near(x, 1e6);
  d.forEach(({ h }, k) => expect(h / slope[k]).toBeCloseTo(1, 5));
  [0, 1, 2].forEach((k) => {
    const [i, j] = [(k + 1) % 3, (k + 2) % 3];
    expect((d[i].w[j] - d[j].w[i]) / curl[k]).toBeCloseTo(1, 5);
  });
  // Without charge at infinity the drag has no source.
  expect(d[0].w[0] + d[1].w[1] + d[2].w[2]).toBeCloseTo(0, 3);
});
