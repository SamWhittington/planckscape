import { expect, test } from 'vitest';
import oracle from '../../oracles/dyons.json';
import { coefficient, genus, half } from './igusa';

type Row = [n: number, m: number, l: number, value: string];

test('the elliptic genus of K3 and the powers of η', () => {
  const c = genus(28);
  for (const [D, value] of oracle.genus) expect(c[D + 1]).toBe(BigInt(value));
  oracle.half.forEach((x, k) => expect(half(k - 1)).toBe(BigInt(x)));
  expect(half(-2)).toBe(0n);
});

test('the coefficients of 1/Φ₁₀, from an expansion by brute force', () => {
  for (const [n, m, l, d] of [...oracle.small, ...oracle.large] as unknown as Row[])
    expect(coefficient(n, m, l), `${n} ${m} ${l}`).toBe(BigInt(d));
});

test('the coefficients as published by Sen and by Rosselló', () => {
  for (const [q2, p2, l, d] of oracle.senTile as unknown as Row[])
    expect(coefficient(q2 / 2, p2 / 2, l), `${q2} ${p2} ${l}`).toBe(BigInt(d));
  expect(coefficient(1, 10, 6)).toBe(-1393564656n);
});
