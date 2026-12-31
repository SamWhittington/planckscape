import { expect, test } from 'vitest';
import type { Vec4 } from '../../kernel/types';
import { advance, begin, PACE, sums } from './solver';

const run = (state: Float64Array, n: number, half: number, time: number) => {
  const d = (2 * half) / n;
  const steps = Math.ceil(time / (PACE * d * d));
  for (let i = 0; i < steps; i++) state = advance(state, n, d, time / steps);
  return state;
};
const fill = (n: number, half: number, f: (x: number, y: number) => readonly number[]) => {
  const d = (2 * half) / n;
  const out = new Float64Array(4 * n * n);
  for (let k = 0; k < n * n; k++)
    out.set(f(((k % n) + 0.5) * d - half, (Math.floor(k / n) + 0.5) * d - half), 4 * k);
  return out;
};
const furthest = (a: Float64Array, b: Float64Array) =>
  a.reduce((s, x, i) => Math.max(s, i % 4 === 0 ? Math.abs(x - b[i]) : 0), 0);

test('a flying, turning drop keeps its form: the solution of Myers and Perry', () => {
  const [a, n, half] = [0.7, 40, 5];
  const from = Float64Array.from(begin([[-1, 0.5, 0.8, -0.3]], a, n, half));
  const now = run(from, n, half, 2);
  const then = Float64Array.from(begin([[-1 + 1.6, 0.5 - 0.6, 0.8, -0.3]], a, n, half));
  expect(furthest(now, then)).toBeLessThan(1e-5);
});

/** The rotating bar (1908.03424, eq. 3.13) at the angle f. */
const bar = (turn: number, f: number) => (x: number, y: number) => {
  const e = Math.sqrt(1 - 4 * turn * turn);
  const [c, s] = [Math.cos(2 * f), Math.sin(2 * f)];
  const R = 1 - (x * x + y * y + e * ((x * x - y * y) * c + 2 * x * y * s)) / 4;
  const [gx, gy] = [-(x + e * (x * c + y * s)) / 2, -(y + e * (x * s - y * c)) / 2];
  return [R, -turn * y + gx, turn * x + gy];
};
test('a bar turns rigidly', () => {
  const [turn, n, half, time] = [0.45, 48, 5, 2.5];
  const now = run(fill(n, half, bar(turn, 0)), n, half, time);
  expect(furthest(now, fill(n, half, bar(turn, turn * time)))).toBeLessThan(2e-5);
  const { spin, turn: seen } = sums(fill(96, 14, bar(turn, 0.3)), 96, 14);
  expect(spin).toBeCloseTo(1 / turn, 3);
  expect(seen).toBeCloseTo(turn, 3);
});

test('a flat horizon is unstable as Gregory and Laflamme say', () => {
  // Far from the rim a wave of number k grows like exp((k - k^2) t).
  const [n, half] = [64, 8];
  const wave = (k: number, time: number) => {
    const s = run(
      fill(n, half, (x) => [1e-6 * Math.cos(k * x), 0, 0]),
      n,
      half,
      time,
    );
    return s[4 * ((n / 2) * n + n / 2)] / (1e-6 * Math.cos((k * half) / n));
  };
  const k = 0.8;
  const t = 1.5;
  expect(wave(k, t) / (Math.cosh(k * t) * Math.exp(-k * k * t))).toBeCloseTo(1, 1);
});

test('two drops: mass and angular momentum are kept', () => {
  const holes: Vec4[] = [
    [-2.5, -0.8, 1.2, 0],
    [2.5, 0.8, -1.2, 0],
  ];
  const [n, half] = [64, 8];
  const from = Float64Array.from(begin(holes, 0.5, n, half));
  const [a, b] = [sums(from, n, half), sums(run(from, n, half, 1.5), n, half)];
  // J / M = 2 a + u b / 2.
  expect(a.spin).toBeCloseTo(2 * 0.5 + (1.2 * 1.6) / 2, 4);
  expect(b.spin).toBeCloseTo(a.spin, 2);
  // The rim is near here, and lets a little pass.
  expect(Math.abs(b.mass / a.mass - 1)).toBeLessThan(0.01);
});
