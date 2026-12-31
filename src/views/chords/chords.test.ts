import { expect, test } from 'vitest';
import { between, classical, crossings, curved, dice, mean, Thrower } from './chords';

test('a few chords are joined with the right frequencies', () => {
  // For k chords the crossings are weighed by 2 + q; 5 + 6q + 3q^2 + q^3 (Touchard and Riordan).
  const q = 0.6;
  const thrower = new Thrower({ lambda: -Math.log(q), beta: 1.6 });
  const chance = dice(4);
  const seen: Record<number, Record<number, number>> = { 2: {}, 3: {} };
  for (let i = 0; i < 60000; i++) {
    const c = thrower.throw(chance);
    if (c.length === 2 || c.length === 3) {
      const x = crossings(c);
      seen[c.length][x] = (seen[c.length][x] ?? 0) + 1;
    }
  }
  for (const [k, weights] of [
    [2, [2, q]],
    [3, [5, 6 * q, 3 * q * q, q ** 3]],
  ] as const) {
    const all = weights.reduce((a, b) => a + b);
    const count = Object.values(seen[k]).reduce((a, b) => a + b);
    weights.forEach((w, i) =>
      expect(Math.abs((seen[k][i] ?? 0) / count - w / all)).toBeLessThan(
        4 * Math.sqrt((w / all) * (1 / count)) + 1e-3,
      ),
    );
  }
});

test('the number of chords has the law of the partition function', () => {
  // Z = sum of (beta^2 / lambda)^k m_2k / (2k)!, with m = 1, 1, 2 + q, 5 + 6q + 3q^2 + q^3, ...
  const [q, beta] = [0.4, 1.1];
  const x = beta ** 2 / -Math.log(q);
  const weights = [
    1,
    x / 2,
    (x ** 2 * (2 + q)) / 24,
    (x ** 3 * (5 + 6 * q + 3 * q * q + q ** 3)) / 720,
  ];
  const chance = dice(9);
  const thrower = new Thrower({ lambda: -Math.log(q), beta });
  const count = [0, 0, 0, 0];
  for (let i = 0; i < 80000; i++) {
    const k = thrower.throw(chance).length;
    if (k < 4) count[k]++;
  }
  for (let k = 1; k < 4; k++) {
    const ratio = count[k] / count[0] / (weights[k] / weights[0]);
    // Within four times the error of counting.
    expect(Math.abs(ratio - 1)).toBeLessThan(4 / Math.sqrt(count[k]));
  }
});

test('exact means, as another program finds them, and the classical length for small lambda', () => {
  for (const [lambda, beta, half, quarter] of [
    [0.05, 5, 1.6413, 1.3115],
    [0.02, 10, 2.7001, 2.2358],
    [0.01, 20, 3.909, 3.346],
  ]) {
    const m = mean({ lambda, beta }, 4);
    expect(m[2]).toBeCloseTo(half, 3);
    expect(m[1]).toBeCloseTo(quarter, 3);
    expect(m[0]).toBeCloseTo(0, 12);
    const v = classical(beta);
    expect(Math.abs(curved(v, 0.5) - half)).toBeLessThan(2 * lambda);
  }
  expect(classical(10)).toBeCloseTo(0.8317, 4);
});

test('the throws have this mean, and look the same from everywhere', () => {
  const heat = { lambda: 0.05, beta: 5 };
  const thrower = new Thrower(heat);
  const chance = dice(2);
  const n = 1500;
  let [a, b, c] = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const chords = thrower.throw(chance);
    a += between(chords, 0.1, 0.6);
    b += between(chords, 0.45, 0.95);
    c += between(chords, 0.8, 0.05);
  }
  const m = mean(heat, 4);
  expect(Math.abs((heat.lambda * a) / n - m[2])).toBeLessThan(0.03);
  expect(Math.abs((heat.lambda * b) / n - m[2])).toBeLessThan(0.03);
  expect(Math.abs((heat.lambda * c) / n - m[1])).toBeLessThan(0.03);
});
