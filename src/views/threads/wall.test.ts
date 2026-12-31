import { expect, test } from 'vitest';
import oracle from '../../../oracles/threads.json';
import type { Vec2 } from '../../kernel/types';
import { spectrum } from './spectrum';
import { wall } from './wall';

test('the wall crosses the middle where the closed form puts it', () => {
  const [arc] = wall([[0, 0], [1, 0], [0.4, 0.9]], 2, 9); // prettier-ignore
  const i = arc.findIndex(([x]) => x > 0.5);
  const [[x, y], [u, v]] = [arc[i - 1], arc[i]];
  expect(y + ((0.5 - x) / (u - x)) * (v - y)).toBeCloseTo(oracle.wall, 4);
});

test('on one side of the wall there are two particles, on the other three', () => {
  for (const zeros of [
    [
      [0, 0],
      [1, 0],
      [2, 2],
    ],
    [
      [-0.4, 0.3],
      [0.9, 1.1],
      [0.2, -1],
    ],
  ] as unknown as Vec2[][])
    // prettier-ignore
    for (const k of [0, 1, 2]) {
      let checked = 0;
      for (const piece of wall(zeros, k, 6))
        for (let i = 2; i < piece.length - 2; i += 3) {
          const [p, q] = [piece[i - 1], piece[i + 1]];
          const m = Math.hypot(q[0] - p[0], q[1] - p[1]);
          const count = (side: number) => {
            const d = (0.02 * m * side) / m;
            const moved: Vec2 = [piece[i][0] - (q[1] - p[1]) * d, piece[i][1] + (q[0] - p[0]) * d];
            return spectrum(zeros.map((z, j) => (j === k ? moved : z))).length;
          };
          expect([count(1), count(-1)].sort(), `${k}: ${piece[i]}`).toEqual([2, 3]);
          checked++;
        }
      expect(checked).toBeGreaterThan(20);
    }
});
