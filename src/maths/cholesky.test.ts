import { expect, test } from 'vitest';
import { dissect, factored, solve } from './cholesky';
import { Heap } from './heap';
import { chance } from './random';

test('a grid of wires, taken apart once, answers every question as it should', () => {
  const [wide, die] = [23, chance(5)];
  const n = wide * wide;
  const near = (i: number) =>
    [i % wide ? i - 1 : -1, i % wide < wide - 1 ? i + 1 : -1, i - wide, i + wide].filter((j) => j >= 0 && j < n); // prettier-ignore
  const places = Float64Array.from({ length: 3 * n }, (_, i) => [Math.floor(i / 3) % wide, Math.floor(i / 3 / wide), 0][i % 3]); // prettier-ignore
  const order = dissect(n, (i, hear) => near(i).forEach(hear), places);
  expect([...order].sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i));
  const rank = new Int32Array(n);
  order.forEach((v, i) => (rank[v] = i));
  // The Laplacian, and one more on the diagonal.
  const columns = Array.from(order, (v) => near(v).map((w) => rank[w]).filter((w) => w < rank[v])); // prettier-ignore
  const start = Int32Array.from({ length: n + 1 }, (_, k) => columns.slice(0, k).flat().length);
  const row = Int32Array.from(columns.flat());
  const D = Float64Array.from(order, (v) => near(v).length + 1);
  const factors = factored(n, start, row, new Float64Array(row.length).fill(-1), D);
  // Nested halves keep it sparse: a matrix in rows would fill n × wide / 2 numbers and more.
  expect(factors.L.length).toBeLessThan(0.6 * n * wide);
  for (let k = 0; k < 3; k++) {
    const x = Float64Array.from({ length: n }, () => die.normal());
    const b = x.slice();
    for (let v = 0; v < n; v++)
      b[rank[v]] = (near(v).length + 1) * x[rank[v]] - near(v).reduce((s, w) => s + x[rank[w]], 0);
    solve(factors, b);
    b.forEach((y, i) => expect(y).toBeCloseTo(x[i], 11));
  }
});

test('the greatest comes first', () => {
  const [heap, die] = [new Heap(), chance(2)];
  const worth = Array.from({ length: 300 }, () => die.uniform());
  worth.forEach((w, i) => heap.add(i, w));
  const out = worth.map(() => worth[heap.take()]);
  expect(out).toEqual([...worth].sort((a, b) => b - a));
  expect(heap.take()).toBe(-1);
});
