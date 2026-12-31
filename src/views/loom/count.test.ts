import { expect, test } from 'vitest';
import oracle from '../../../oracles/loom.json';
import * as count from './count';
import type { Group, Joins } from './count';

/** All ways in which a surface may be sewn from pants, up to the names of its cuffs: some of them. */
const SEWN: Record<string, Joins[]> = {
  '2,0': [
    [3, 4, 5, 0, 1, 2],
    [3, 2, 1, 0, 5, 4],
  ],
  '1,1': [[1, 0, -1]],
  '0,4': [[3, -1, -1, 0, -1, -1]],
  '1,2': [
    [3, 4, -1, 0, 1, -1],
    [3, -1, -1, 0, 5, 4],
  ],
  '2,1': [
    [1, 0, 3, 2, -1, 6, 5, 8, 7],
    [3, 4, 6, 0, 1, 7, 2, 5, -1],
  ],
  // The cube's corner cut from a tetrahedron, a ring of three with ears, and a chain.
  '3,0': [
    [3, 6, 9, 0, 7, 10, 1, 4, 11, 2, 5, 8],
    [1, 0, 3, 2, 6, 7, 4, 5, 9, 8, 11, 10],
  ],
};
const genus = (key: string) => key.split(',').map(Number);

test('homomorphisms: as many as one finds by counting, however the surface is cut', () => {
  for (const [name, list] of Object.entries(oracle.homomorphisms) as [Group, string[]][]) {
    list.forEach((expected, i) =>
      expect(String(count.frobenius(name, i + 1, 0)), name).toBe(expected),
    );
    for (const [key, ways] of Object.entries(SEWN)) {
      const [g, n] = genus(key);
      for (const joins of ways)
        expect(count.homomorphisms(name, joins), `${name} ${key}`).toBe(
          count.frobenius(name, g, n),
        );
    }
  }
});

test('conformal blocks: fusion over the seams, matrices and Verlinde agree', () => {
  for (const [k, spin, g, n, expected] of oracle.blocks as [
    number,
    number,
    number,
    number,
    string,
  ][]) {
    expect(count.verlinde(k, spin, g, n)).toBeCloseTo(Number(expected), 5);
    for (const joins of SEWN[`${g},${n}`] ?? [])
      expect(String(count.contract(count.blocks(k, spin), joins)), `${k} ${spin} ${g} ${n}`).toBe(
        expected,
      );
  }
});

test('volumes: the recursion for coefficients gives what the integrals give', () => {
  for (const [g, n, top, bottom, value] of oracle.volumes as [
    number,
    number,
    string,
    string,
    number,
  ][]) {
    expect(count.cusped(g, n).map(String), `${g}, ${n}`).toEqual([top, bottom]);
    expect(count.volume(g, oracle.lengths.slice(0, n)) / value).toBeCloseTo(1, 11);
  }
  const started = performance.now();
  expect(count.cusped(4, 0)[0]).toBeGreaterThan(0n);
  expect(count.volume(0, Array(8).fill(1))).toBeGreaterThan(0);
  expect(performance.now() - started).toBeLessThan(20_000);
});

test('volumes do not care in which order the ends are named, and obey the string equation', () => {
  const [a, b, c] = [0.5, 1.7, 2.9];
  expect(count.volume(1, [a, b, c])).toBeCloseTo(count.volume(1, [c, a, b]), 9);
  // V(0,4) = ½(4π² + ΣL²).
  expect(count.volume(0, [a, b, c, 1])).toBeCloseTo(
    (4 * Math.PI ** 2 + a * a + b * b + c * c + 1) / 2,
    10,
  );
});

test('the sum over all surfaces is a mean over dimensions', () => {
  for (const [q, n, top, bottom] of oracle.surfaces as [number, number, string, string][]) {
    const [p, r] = count.surfaces(q, n);
    expect([String(p), String(r)]).toEqual([top, bottom]);
    expect(count.poisson((q * q) / (q - 1), n) / (Number(p) / Number(r))).toBeCloseTo(1, 9);
  }
});
