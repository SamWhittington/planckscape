import { expect, test } from 'vitest';
import { angles, end, kept, place } from './kernel';
import { angleOf, arrival, latest, ray } from './message';

test('places lie on the hyperboloid, and light runs along straight lines on it', () => {
  for (let i = 0; i < 50; i++) {
    const [T, x] = [2.5 * Math.sin(i), 1.4 * Math.sin(2.3 * i + 1)];
    const [a, b, c] = place(T, x);
    expect(a * a + b * b - c * c).toBeCloseTo(1, 9);
    angles(a, b, c).forEach((v, k) => expect(v).toBeCloseTo([T, x][k], 9));
    // Three places with the same T + x lie on one line in space.
    const u = T + x;
    const [p, q, r] = [-0.9, 0.1, 0.8].map((y) => place(u - y, y));
    const d = p.map((v, k) => q[k] - v);
    const e = p.map((v, k) => r[k] - v);
    expect(
      Math.hypot(d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]),
    ).toBeLessThan(1e-9);
  }
});

test('the ends are where the planes cut, and do not jump at the kick', () => {
  for (const K of [0, 0.2, 0.6]) {
    for (const T of [-1.2, -0.4, 0.3, 1.3]) {
      const [a, b] = place(T, end(T, 3, K));
      expect(kept(a, b, 3, K)).toBeCloseTo(0, 9);
    }
    expect(end(-1e-9, 3, K)).toBeCloseTo(end(1e-9, 3, K), 7);
  }
});

test('nothing passes the wormhole without a kick, or with one that repels', () => {
  for (const K of [0, -0.1, -0.4])
    for (const t of [0.1, 1, 3, 8]) expect(arrival(-angleOf(t, 50), 50, K)).toBeNull();
});

test('with a kick a message passes if it is sent early enough', () => {
  // From separate programs that follow rays between the planes.
  for (const [K, C, t] of [
    [0.02, 1e4, 4.605037],
    [0.1, 1e4, 2.994798],
    [0.3, 1e4, 1.88948],
    [0.3, 2.5, 1.465931],
    [0.5, 2.5, 0.941503],
    [0.5, 1.5, 0.560433],
  ]) {
    expect(latest(K, C)).toBeCloseTo(t, 5);
    let [a, b] = [0, 10];
    for (let i = 0; i < 50; i++) {
      const m = (a + b) / 2;
      if (arrival(-angleOf(m, C), C, K) === null) a = m;
      else b = m;
    }
    expect(a).toBeCloseTo(t, 5);
  }
});

test('the clock of an end is its proper time', () => {
  // Steps of the clock against the length of the cut: sqrt(C^2 - 1) for each unit.
  const C = 2.5;
  const at = (t: number) => place(angleOf(t, C), end(angleOf(t, C), C, 0));
  for (const t of [-1.7, -0.6, 0.4]) {
    const d = at(t + 1e-4).map((x, i) => (x - at(t - 1e-4)[i]) / 2e-4);
    expect(d[0] ** 2 + d[1] ** 2 - d[2] ** 2).toBeCloseTo(C * C - 1, 5);
  }
});

test('what arrives has kept to its ray', () => {
  const [C, K, T] = [2.6, 0.5, -1.1];
  const there = arrival(T, C, K)!;
  expect(there).toBeGreaterThan(0);
  expect(there - end(there, C, K)).toBeCloseTo(ray(T, C), 9);
});
