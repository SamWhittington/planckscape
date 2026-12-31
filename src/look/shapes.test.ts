import { expect, test } from 'vitest';
import type { Shape } from './bodies';
import { ball, together, tube } from './shapes';

/** The volume inside a closed surface, positive if its triangles face outwards. */
function volume({ places: p, index }: Shape): number {
  let sum = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => [0, 1, 2].map((m) => p[3 * index[i + k] + m]));
    sum +=
      a[0] * (b[1] * c[2] - b[2] * c[1]) +
      a[1] * (b[2] * c[0] - b[0] * c[2]) +
      a[2] * (b[0] * c[1] - b[1] * c[0]);
  }
  return sum / 6;
}
/** Every normal has length 1 and points to the side from which the triangles look right. */
function wellTurned({ places: p, normals: n, index }: Shape): boolean {
  for (let i = 0; i < index.length; i += 3) {
    const v = [0, 1, 2].map((k) => [0, 1, 2].map((m) => p[3 * index[i + k] + m]));
    const [e, f] = [1, 2].map((k) => v[k].map((x, m) => x - v[0][m]));
    const face = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    if (Math.hypot(...face) < 1e-12) continue;
    for (let k = 0; k < 3; k++) {
      const m = 3 * index[i + k];
      if (Math.abs(Math.hypot(n[m], n[m + 1], n[m + 2]) - 1) > 1e-5) return false;
      if (face[0] * n[m] + face[1] * n[m + 1] + face[2] * n[m + 2] <= 0) return false;
    }
  }
  return true;
}
const circle = (n: number, wobble = 0) =>
  Array.from({ length: n }, (_, i) => {
    const t = (2 * Math.PI * i) / n;
    return [3 * Math.cos(t), 3 * Math.sin(t), wobble * Math.sin(3 * t)];
  });

test('a ball', () => {
  const b = ball([1, 2, 3], 0.5, 48);
  expect(volume(b)).toBeCloseTo((4 / 3) * Math.PI * 0.125, 2);
  expect(wellTurned(b)).toBe(true);
});

test('a ring, flat or not, meets itself without a seam', () => {
  for (const wobble of [0, 0.8]) {
    const t = tube(circle(200, wobble), 0.25, true, 32);
    expect(wellTurned(t)).toBe(true);
    if (!wobble) expect(volume(t)).toBeCloseTo(2 * Math.PI ** 2 * 3 * 0.0625, 1);
    const last = t.places.slice(-3 * 32);
    t.places.slice(0, 3 * 32).forEach((x, i) => expect(last[i]).toBeCloseTo(x, 5));
  }
});

test('an open tube has round ends', () => {
  const t = tube(
    [
      [0, 0, 0],
      [0, 0, 1],
      [0, 0, 2],
    ],
    0.5,
    false,
    48,
  );
  expect(volume(t)).toBeCloseTo(Math.PI * 0.25 * 2 + (4 / 3) * Math.PI * 0.125, 1);
  expect(wellTurned(t)).toBe(true);
});

test('shapes together keep their triangles', () => {
  const both = together([ball([0, 0, 0], 1), ball([5, 0, 0], 1)]);
  expect(volume(both)).toBeCloseTo(2 * volume(ball([0, 0, 0], 1)), 5);
});
