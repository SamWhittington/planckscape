import type { Vec3, Vec4 } from '../../kernel/types';
import { beyond, drop, rate } from './kernel';

/** Half the width of the square that is computed, and points along its side. */
export const HALF = 12;
export const POINTS = 192;
/** So near its border the region is about to be left. */
const RIM = 1.2;
/** Steps in time, as a share of the square of the distance of points: stable up to about 0.35. */
export const PACE = 0.2;

/** The state at the start on n x n points: ln m, V and nothing, by rows. */
export function begin(holes: readonly Vec4[], spin: number, n = POINTS, half = HALF): Float32Array {
  const d = (2 * half) / n;
  const out = new Float32Array(4 * n * n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const drops = holes.map((h) => drop((i + 0.5) * d - half, (j + 0.5) * d - half, h, spin));
      const most = Math.max(...drops.map((r) => r[0]));
      const shares = drops.map((r) => Math.exp(r[0] - most));
      const all = shares.reduce((s, x) => s + x, 0);
      const mean = (k: number) => drops.reduce((s, r, q) => s + shares[q] * r[k], 0) / all;
      out.set([most + Math.log(all), mean(1), mean(2)], 4 * (j * n + i));
    }
  return out;
}

/** One step of the classical method of order 4 in 64 bits: the reference for the card, which does the same. */
export function advance(state: Float64Array, n: number, d: number, dt: number): Float64Array {
  const at = (s: Float64Array, i: number, j: number): Vec3 => {
    const k = 4 * (j * n + i);
    return [s[k], s[k + 1], s[k + 2]];
  };
  const get = (s: Float64Array, i: number, j: number, di: number, dj: number): Vec3 => {
    const [a, b] = [i + di, j + dj];
    if (a >= 0 && b >= 0 && a < n && b < n) return at(s, a, b);
    return beyond(at(s, i, j), at(s, i - di, j - dj), at(s, i - 2 * di, j - 2 * dj), d);
  };
  const rates = (s: Float64Array): Float64Array => {
    const out = new Float64Array(s.length);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++)
        out.set(
          rate(
            at(s, i, j),
            get(s, i, j, 1, 0),
            get(s, i, j, -1, 0),
            get(s, i, j, 0, 1),
            get(s, i, j, 0, -1),
            d,
          ),
          4 * (j * n + i),
        );
    return out;
  };
  const plus = (k: Float64Array, h: number) => state.map((x, i) => x + h * k[i]);
  const k1 = rates(state);
  const k2 = rates(plus(k1, dt / 2));
  const k3 = rates(plus(k2, dt / 2));
  const k4 = rates(plus(k3, dt));
  return state.map((x, i) => x + (dt / 6) * (k1[i] + 2 * (k2[i] + k3[i]) + k4[i]));
}

/** What can be read off a state. */
export interface Sums {
  mass: number;
  /** The share of the mass that is about to leave the region: near its rim nothing is true any more. */
  leaving: number;
  /** Angular momentum by mass, and how fast a rigid body with the same would turn. */
  spin: number;
  turn: number;
  /** ln m at the middle. */
  middle: number;
  /** The two axes of the mean square of distances from the centre of mass, the greater first. */
  axes: [number, number];
}
export function sums(state: ArrayLike<number>, n = POINTS, half = HALF): Sums {
  const d = (2 * half) / n;
  let [m, mx, my, xx, yy, xy, j, px, py, rim] = new Array(10).fill(0);
  for (let k = 0; k < n * n; k++) {
    const [x, y] = [((k % n) + 0.5) * d - half, (Math.floor(k / n) + 0.5) * d - half];
    const w = Math.exp(state[4 * k]) * d * d;
    const [p, q] = [w * state[4 * k + 1], w * state[4 * k + 2]];
    m += w;
    if (Math.max(Math.abs(x), Math.abs(y)) > half - RIM) rim += w;
    mx += w * x;
    my += w * y;
    xx += w * x * x;
    yy += w * y * y;
    xy += w * x * y;
    px += p;
    py += q;
    j += x * q - y * p;
  }
  const [X, Y] = [mx / m, my / m];
  const [a, b, c] = [xx / m - X * X, yy / m - Y * Y, xy / m - X * Y];
  const own = j / m - (X * py - Y * px) / m;
  const root = Math.hypot((a - b) / 2, c);
  const h = n / 2;
  return {
    mass: m,
    leaving: rim / m,
    spin: own,
    turn: own / (a + b),
    middle:
      (state[4 * (h * n + h)] +
        state[4 * (h * n + h - 1)] +
        state[4 * ((h - 1) * n + h)] +
        state[4 * ((h - 1) * n + h - 1)]) /
      4,
    axes: [(a + b) / 2 + root, (a + b) / 2 - root],
  };
}
