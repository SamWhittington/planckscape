import { expect, test } from 'vitest';
import { before, cloud, empty, lattice, links, seen } from './cloud';
import { FREEZE, Order, weight } from './order';

test('the cloud is a Poisson process: as dense as it should be, and as uneven', () => {
  const n = Array.from(
    { length: 900 },
    (_, i) =>
      cloud(7 * (i % 30), 7 * (i % 30) + 5, 7 * Math.floor(i / 30), 7 * Math.floor(i / 30) + 5)
        .length,
  );
  const mean = n.reduce((a, b) => a + b) / n.length;
  const spread = n.reduce((a, b) => a + (b - mean) ** 2, 0) / n.length;
  expect(Math.abs(mean - 25)).toBeLessThan(0.7);
  expect(Math.abs(spread - 25)).toBeLessThan(3.6);
});

test('a boost brings atoms back, and the lattice is as dense as the cloud', () => {
  const there = seen(cloud, 2.3, 8).map(([u, v]) => [u / Math.exp(2.3), v * Math.exp(2.3)]);
  const all = new Set(cloud(-1, 1, -90, 90).map(([u, v]) => `${u.toFixed(9)},${v.toFixed(9)}`));
  for (const [u, v] of there) expect(all.has(`${u.toFixed(9)},${v.toFixed(9)}`)).toBe(true);
  for (const r of [0, 1.1])
    expect(Math.abs(seen(lattice, r, 12).length / 576 - 1)).toBeLessThan(0.08);
});

test('empty diamonds: many more and more for a lattice, always the same few for the cloud', () => {
  // The lattice by counting along its rows, in a separate program with 10^6 diamonds of the area 3.
  for (const [r, share] of [
    [0, 0],
    [1, 0.102],
    [2, 0.665],
    [3, 0.882],
  ])
    expect(Math.abs(empty(lattice, r, 3) - share)).toBeLessThan(0.02);
  for (const r of [0, 1, 2.5])
    expect(Math.abs(empty(cloud, r, 3, 6000) - Math.exp(-3))).toBeLessThan(0.012);
});

test('links have nothing in between', () => {
  const all = seen(cloud, 0.4, 7);
  const p = all[Math.floor(all.length / 2)];
  const near = links(p, all);
  expect(near.length).toBeGreaterThan(3);
  for (const q of near) {
    const [a, b] = before(p, q) ? [p, q] : [q, p];
    expect(before(a, b)).toBe(true);
    expect(all.some((r) => before(a, r) && before(r, b))).toBe(false);
  }
});

test('an atom of the lattice has six links: a row up and down, and light both ways', () => {
  const all = seen(lattice, 0, 6);
  const p = all.reduce((a, b) => (Math.hypot(...b) < Math.hypot(...a) ? b : a));
  expect(links(p, all).length).toBe(6);
});

test('the action counts intervals as Benincasa and Dowker do', () => {
  // With no smearing: 4 (N - 2 N1 + 4 N2 - 2 N3), N_i the intervals with i - 1 atoms inside (1001.2725).
  const order = new Order(3, 0, 30, 0.999999);
  const { u, v } = order;
  const count = [0, 0, 0];
  for (let i = 0; i < 30; i++)
    for (let j = 0; j < 30; j++) {
      if (!(u[i] < u[j] && v[i] < v[j])) continue;
      let k = 0;
      for (let m = 0; m < 30; m++)
        if (u[i] < u[m] && u[m] < u[j] && v[i] < v[m] && v[m] < v[j]) k++;
      if (k < 3) count[k]++;
    }
  expect(order.action / (4 * (30 - 2 * count[0] + 4 * count[1] - 2 * count[2]))).toBeCloseTo(1, 3);
  expect([0, 1, 2].map((n) => weight(n, 1 - 1e-9))).toEqual([
    1,
    expect.closeTo(-2, 5),
    expect.closeTo(1, 5),
  ]);
});

test('the averages of 1110.6244 for N = 50, eps = 0.12, beta = 0.1', () => {
  const order = new Order(5, 0.1, 50, 0.12);
  order.move(40000);
  const sum = [0, 0, 0];
  const n = 500;
  for (let i = 0; i < n; i++) {
    order.move(700);
    sum[0] += order.related();
    sum[1] += Math.max(...order.layers()) - 1;
    sum[2] += order.action;
  }
  // Published, the height by the links of the longest chain: 0.499, 10.232 +- 0.014 and 3.846 +- 0.013.
  expect(sum[0] / n).toBeCloseTo(0.499, 1);
  expect(Math.abs(sum[1] / n - 10.232)).toBeLessThan(0.25);
  expect(Math.abs(sum[2] / n - 3.846)).toBeLessThan(0.45);
});

test('hot orders stay tall, cold ones freeze into three layers', () => {
  const hot = new Order(1, 0.4 * FREEZE);
  hot.move(200000);
  expect(Math.max(...hot.layers())).toBeGreaterThan(6);
  const cold = new Order(1, 2 * FREEZE);
  cold.move(450000);
  expect(Math.max(...cold.layers())).toBeLessThan(5);
  expect(cold.action).toBeLessThan(-700);
});
