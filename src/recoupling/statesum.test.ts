import { expect, test } from 'vitest';
import gold from '../../oracles/foam.json';
import { drawSpins, plainSum, turaevViro, type Foam } from './statesum';
import { lens, plumbing, POINCARE } from './surgery';

const SURGERY = {
  sphere: [1],
  poincare: POINCARE,
  lens: lens(7, 1),
  twin: lens(7, 2),
  RP3: lens(2, 1),
  'L(5, 2)': lens(5, 2),
  ring: [0],
} as const;

test('the sum over all spins is that of Regina, for every space, level and root (oracles/foam.py)', () => {
  for (const f of gold.foams)
    for (const [r, root, value] of f.values) {
      expect(turaevViro(f as Foam, r, root), `${f.space} ${r} ${root}`).toBeCloseTo(value, 11);
      // The long way, without the theorem that splits the sum.
      if (r < 6) expect(plainSum(f as Foam, r, root)).toBeCloseTo(value, 11);
    }
});

test('and the square of what surgery on unknots gives, which knows of no foam', () => {
  for (const f of gold.foams)
    for (const r of [3, 4, 5, 6, 7])
      expect(plumbing(SURGERY[f.space as keyof typeof SURGERY] as never, r)).toBeCloseTo(
        turaevViro(f as Foam, r),
        11,
      );
});

test('spins are drawn as often as they should be: (2j + 1)² for one film, and they fit at each border', () => {
  const f = gold.foams[0] as unknown as Foam;
  let x = 7;
  const random = () => (x = (x * 16807) % 2147483647) / 2147483647;
  const count = [0, 0, 0, 0];
  const N = 4000;
  for (let n = 0; n < N; n++) {
    const colours = drawSpins(f, 5, random);
    count[colours[3]]++;
    for (const b of f.borders) {
      const [i, j, k] = b.map((film) => colours[film]).sort((p, q) => p - q);
      expect((i + j + k) % 2 === 0 && k <= i + j && i + j + k <= 6).toBe(true);
    }
  }
  const square = ((1 + Math.sqrt(5)) / 2) ** 2;
  [1, square, square, 1].forEach((w, i) =>
    expect(Math.abs(count[i] / N - w / (2 + 2 * square))).toBeLessThan(0.03),
  );
});
