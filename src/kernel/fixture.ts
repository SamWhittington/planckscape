/** Not physics: every feature of the kernel language once, for the tests of the generator. */
import { table, type Int, type Vec2, type Vec3, type Vec4 } from './types';
import { twice } from './fixture-part';

/** A named tuple, and one that holds another. */
export type Step = readonly [Vec4, Vec3, number, Int];
export type Pair = readonly [Step, Vec2];

const RATE = 0.25;
const STEPS: Int = 3 * 4;
export const masses = table(4);

export function powers(x: number, y: number): Vec4 {
  return [x ** 2 - -3, (x - y) ** 3, (x * y + 1) ** 4, twice(x) - y ** 2 / 2];
}

export function branches(x: number, n: Int): Vec2 {
  let s = 0;
  let k: Int = 0;
  for (let i = 0; i < n; i++) {
    if (i % 3 === 1 && x > 0) continue;
    else if (i > 9 || s > 40) break;
    else s += RATE * i;
    k += 2;
    s += (i + 0.5) / 100;
  }
  let guard = 1.5;
  while (guard < 20) guard *= 1.7;
  const flag = !(s > 3) || x === 0;
  return [flag ? s : -guard, k + (x < 0 ? 1 : 0.5)];
}

function start(x: number): Step {
  return [[x, 2 * x, 3, 4], [Math.sin(x), Math.cos(x), 1], 0.5, 7];
}

export function tuples(x: number): Vec4 {
  let s = start(x);
  for (let i = 0; i < STEPS; i++) {
    const [y, v, h, n] = s;
    const next: Step = [
      [y[0] + h * v[0], y[1], y[2] * 0.9, y[3]],
      [v[1], v[2], v[0]],
      h / 2,
      n + 1,
    ];
    if (x > 100) s = start(x);
    else s = next;
  }
  const both: Pair = [s, [Math.hypot(x, 3, 4), Math.max(x, 1, 2)]];
  const [last, lengths] = both;
  const [y, , h, n] = last;
  const [a, b] = lengths;
  return [y[0] + y[2], h * 1000, n, a - b];
}

export function pull(x: number, y: number): number {
  let sum = 0;
  for (let i = 0; i < 4; i++) {
    const m = masses[i];
    sum += m[3] / Math.sqrt((x - m[0]) ** 2 + (y - m[1]) ** 2 + masses[i][2] ** 2);
  }
  return sum;
}

export function functions(x: number): Vec4 {
  const p = Math.abs(x) + 0.1;
  return [
    Math.atan2(x, p) + Math.exp(-p) + Math.log(p),
    Math.pow(p, 0.3) * Math.sign(x) + Math.PI,
    Math.asinh(x) + Math.tanh(x) + Math.cosh(x / 9),
    Math.min(x, 0.5, 0.2) + Math.floor(x) + Math.trunc(x) + 1e-7,
  ];
}
