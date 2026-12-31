/**
 * The wall of the cubic: where a zero c stands on it, with the others at 0 and 1, the central charges of
 * the lines from 0 to c and from c to 1 have one phase, and the third particle falls apart into these two.
 */
import type { Vec2 } from '../../kernel/types';
import { over, root, times } from '../../maths/complex';
import type { Zeros } from './spectrum';

const NODES = 48;
/** ∫ √(x (x − 1) (x − c)) dx from 0 to c, up to a constant factor: c² ∫ √(t (1 − t)) √(1 − c t) dt. */
function period(c: Vec2): Vec2 {
  let [x, y] = [0, 0];
  for (let k = 1; k <= NODES; k++) {
    // Gauss and Chebyshev's rule of the second kind takes care of the ends.
    const a = (k * Math.PI) / (NODES + 1);
    const t = (1 + Math.cos(a)) / 2;
    const [p, q] = root([1 - c[0] * t, -c[1] * t]);
    x += Math.sin(a) ** 2 * p;
    y += Math.sin(a) ** 2 * q;
  }
  return times(times(c, c), [x, y]);
}

/** Zero on the wall between 0 and 1, positive outside: P → (1 − x) brings a factor i to the other line. */
const beyond = (c: Vec2): number => {
  const [x, y] = over(period(c), period([1 - c[0], -c[1]]));
  return Math.atan2(y, x) - Math.PI / 2;
};

/** The direction from 0 in which it stands above 1/2, at the height 0.23102639842704. */
const MIDDLE = Math.atan(2 * 0.23102639842704);
/** The part of the wall above the line from 0 to 1, as seen from 0 in even steps of the angle. */
const ARC: Vec2[] = (() => {
  const at = (angle: number): Vec2 => {
    let [low, high] = [1e-4, 0.99];
    for (let i = 0; i < 48; i++) {
      const r = (low + high) / 2;
      if (beyond([r * Math.cos(angle), r * Math.sin(angle)]) < 0) low = r;
      else high = r;
    }
    return [low * Math.cos(angle), low * Math.sin(angle)];
  };
  // It leaves 0 at an angle of 45° and is symmetric about 1/2.
  const half: Vec2[] = [[0, 0]];
  for (let k = 1; k <= 24; k++) half.push(at(MIDDLE + (1 - k / 24) * (Math.PI / 4 - MIDDLE)));
  return [...half, ...half.slice(0, -1).map(([x, y]): Vec2 => [1 - x, y]).reverse()]; // prettier-ignore
})();

/** The wall for the zero k of a cubic, in six pieces: any of the three may be the one in the middle. */
export function wall(zeros: Zeros, k: number, far: number): Vec2[][] {
  const [a, b] = zeros.filter((_, i) => i !== k);
  const one: Vec2 = [1, 0];
  const minus = ([x, y]: Vec2, [p, q]: Vec2): Vec2 => [x - p, y - q];
  const pieces = [ARC, ARC.slice(1).map((c) => over(one, c)), ARC.slice(1).map((c) => minus(one, over(one, c)))]; // prettier-ignore
  return pieces.flatMap((piece) =>
    [1, -1].map((side) =>
      piece
        .map(([x, y]): Vec2 => {
          const [p, q] = times([x, side * y], minus(b, a));
          return [a[0] + p, a[1] + q];
        })
        .filter(([x, y]) => Math.hypot(x, y) < far),
    ),
  );
}
