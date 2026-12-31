import { expect, test } from 'vitest';
import type { Vec3 } from '../../kernel/types';
import { profile } from './curve';

const list = (n: number, f: (t: number) => Vec3) =>
  Array.from({ length: n }, (_, i) => f((2 * Math.PI * i) / n)).flat();
const length = (X: Vec3[]) =>
  X.reduce((s, p, i) => s + Math.hypot(...p.map((x, k) => x - X[(i + 1) % X.length][k])), 0);

test('every drawing gets the length that the charges allow, in equal parts', () => {
  for (const size of [0.1, 1, 17]) {
    const c = profile(
      list(30, (t) => [size * Math.cos(t) + 5, size * Math.sin(2 * t), size * Math.cos(3 * t)]),
    );
    expect(length(c.corners)).toBeCloseTo(2 * Math.PI, 9);
    const parts = c.corners.map((p, i) =>
      Math.hypot(...p.map((x, k) => x - c.corners[(i + 1) % 64][k])),
    );
    expect(Math.max(...parts) / Math.min(...parts)).toBeLessThan(1.12);
    [0, 1, 2].forEach((k) => expect(c.corners.reduce((s, p) => s + p[k], 0)).toBeCloseTo(0, 9));
  }
});

test('the circle has the most angular momentum, a figure of eight none', () => {
  const circle = profile(list(20, (t) => [3 * Math.cos(t), 3 * Math.sin(t), 0]));
  expect(circle.spin).toBeGreaterThan(0.998);
  expect(circle.spin).toBeLessThanOrEqual(1);
  expect(circle.size).toBeCloseTo(1, 2);
  expect(profile(list(32, (t) => [Math.sin(t), Math.sin(2 * t), 0])).spin).toBeLessThan(1e-6);
});

test('a drawing of a single point does no harm', () => {
  const c = profile(Array<number>(24).fill(1));
  expect(c.corners.flat().every(Number.isFinite)).toBe(true);
});
