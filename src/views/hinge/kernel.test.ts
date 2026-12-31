import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import gold from '../../../oracles/hinge.json';
import { around, regular, shape, sixj, turned } from './kernel';

const most = (l: readonly number[]) => l.reduce((m, x) => Math.max(m, Math.abs(x)), 0);

describe('against a contraction of coherent tetrahedra without 6j symbols (oracles/hinge.py)', () => {
  test.each(gold.rings)('every bar: $n atoms, spin $j, bent by $delta', (c) => {
    const { terms, sum } = around(c.n, c.j, c.delta);
    expect(terms.length).toBe(c.terms.length);
    // The common sign is a convention of each.
    const b = c.terms.findIndex((x) => Math.abs(x) === most(c.terms));
    const sign = Math.sign(c.terms[b] * terms[b]);
    c.terms.forEach((x, i) => expect(Math.abs((sign * x) / c.size - terms[i])).toBeLessThan(1e-13));
    expect(sum).toBeCloseTo(
      terms.reduce((x, y) => x + y, 0),
      14,
    );
    expect(shape(c.n, c.delta).area * c.j).toBeCloseTo(c.classical, 10);
  });

  test('one regular 4-simplex', () => {
    for (const c of gold.regular.filter((x) => x.j % 1 === 0))
      expect(regular(c.j) / c.exact).toBeCloseTo(1, 11);
  });
});

test('one 4-simplex approaches formula (44) of 1708.01727', () => {
  // The saddle point for the regular simplex: the cosine of the action of Regge, with its phase.
  const [a, b] = [1618200 / 177147, (-316712 * Math.sqrt(15)) / 177147];
  const saddle = (j: number) =>
    ((((2 * Math.PI) / j) ** 6 * 2 ** 5) / (4 * Math.PI) ** 8 / Math.hypot(a, b) ** 0.5) *
    Math.abs(Math.cos(10 * j * Math.acos(-0.25) - Math.atan2(b, a) / 2));
  const off = [5, 10, 14].map((j) => (1 - regular(j) / saddle(j)) * j);
  for (const x of off) expect(x).toBeCloseTo(1.2, 0);
  expect(1 - regular(14) / saddle(14)).toBeLessThan(0.09);
});

test('6j symbols: a value of the tables, and their orthogonality', async () => {
  expect(sixj(1, 1, 1, 1, 1, 1)).toBeCloseTo(1 / 6, 14);
  expect(sixj(2, 2, 2, 2, 2, 2)).toBeCloseTo(-3 / 70, 14);
  const spin = fc.integer({ min: 0, max: 20 });
  await fc.assert(
    fc.property(spin, spin, spin, spin, spin, spin, (a, b, c, d, p, q) => {
      const fits = (x: number, y: number, z: number) => z >= Math.abs(x - y) && z <= x + y;
      const good = (x: number) => fits(a, d, x) && fits(b, c, x);
      let sum = 0;
      for (let x = 0; x <= 40; x++)
        sum += (2 * x + 1) * (2 * p + 1) * sixj(a, b, x, c, d, p) * sixj(a, b, x, c, d, q);
      expect(sum).toBeCloseTo(p === q && good(p) ? 1 : 0, 8);
    }),
  );
});

test('three atoms: flat leaves much, and bending cancels it', () => {
  const left = [0, 1, 1.5, 2].map((d) => Math.abs(around(3, 20, d).sum));
  expect(left[0]).toBeCloseTo(0.389, 3);
  expect(left[1]).toBeCloseTo(0.0295, 4);
  expect(left[2]).toBeCloseTo(4.66e-4, 6);
  expect(left[3]).toBeCloseTo(3.73e-6, 8);
});

test('an even number of atoms: nothing ever cancels', () => {
  for (const n of [4, 6])
    for (let j = 2; j <= 12; j++)
      for (const d of [0, 0.6, 1.2, 1.8, 2.4]) expect(around(n, j, d).sum).toBeCloseTo(1, 10);
});

test('the bars that are left away are shorter than a hundredth of the longest', () => {
  for (const n of [3, 4, 5, 6])
    for (let j = 2; j <= 12; j++)
      for (let d = 0; d <= 2.4; d += 0.3) {
        const { terms } = around(n, j, d);
        expect(most(terms.slice(2 * j + 2)), `${n} ${j} ${d}`).toBeLessThan(0.01 * most(terms));
      }
});

test('the bars are the components of a wave, whose height at no turn is their sum', () => {
  const { terms, sum } = around(3, 8, 0.7);
  expect(turned(terms, 0)).toBeCloseTo(sum, 14);
  // Back by the orthogonality of the characters of SO(3).
  const n = 400;
  for (const b of [5, 10, 13]) {
    let back = 0;
    for (let i = 0; i < n; i++) {
      const t = ((i + 0.5) * Math.PI) / n;
      back += turned(terms, t) * Math.sin((b + 0.5) * t) * Math.sin(t / 2) * (2 / n);
    }
    expect(back * (2 * b + 1)).toBeCloseTo(terms[b], 10);
  }
});
