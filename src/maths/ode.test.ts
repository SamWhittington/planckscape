import { expect, test } from 'vitest';
import { follow } from './ode';

test('a planet comes back after one year, to the error that was asked for', () => {
  const e = 0.6;
  const start = [1 - e, 0, 0, Math.sqrt((1 + e) / (1 - e))];
  const planet = (_: number, [x, y, u, v]: readonly number[]) => {
    const r3 = Math.hypot(x, y) ** 3;
    return [u, v, -x / r3, -y / r3];
  };
  for (const tolerance of [1e-8, 1e-12]) {
    const end = follow(planet, 0, start, 2 * Math.PI, { tolerance });
    end.forEach((x, i) => expect(Math.abs(x - start[i])).toBeLessThan(2000 * tolerance));
  }
});

test('it can go back, and stop on the way', () => {
  expect(follow((_, [y]) => [y], 1, [Math.E], 0, { tolerance: 1e-12 })[0]).toBeCloseTo(1, 10);
  const seen: number[] = [];
  follow(
    (_, [y]) => [y],
    0,
    [1],
    5,
    { most: 0.1 },
    (t, [y]) => {
      seen.push(t);
      return y > 2;
    },
  );
  expect(seen.at(-1)).toBeGreaterThan(Math.log(2));
  expect(seen.at(-1)).toBeLessThan(Math.log(2) + 0.1);
});
