/** Threads of light in hyperbolic space above the table: geodesics, which are half circles that stand on it. */
import type { Vec3 } from '../../kernel/types';

/** The place at the hyperbolic distance s from p in the direction n, which has the length 1 in the measure of flat space. */
export function along(p: Vec3, n: Vec3, s: number): Vec3 {
  const up = Math.exp(s);
  const down = 1 / up;
  // cosh s − n_z sinh s, without a difference of large numbers.
  const d = 0.5 * ((1 - n[2]) * up + (1 + n[2]) * down);
  const way = (0.5 * p[2] * (up - down)) / d;
  return [p[0] + way * n[0], p[1] + way * n[1], p[2] / d];
}

/**
 * How closely the threads run at the distance s from a film of least area that they cross at right angles, by how
 * closely they may: 1 on the film. Its curvatures ±k let a piece of it grow as (cosh s + k sinh s)(cosh s − k sinh s).
 */
export function crowd(k: number, s: number): number {
  const up = Math.exp(s);
  const h = 0.5 * (up - 1 / up);
  return 1 / Math.max(0.05, 1 + (1 - k * k) * h * h);
}

/** The radius of a region between two of its spokes that are a step apart, at the share u of the way: a cubic spline. */
export function spoke(
  a: number,
  b: number,
  p: number,
  q: number,
  u: number,
  width: number,
): number {
  const v = 1 - u;
  return v * a + u * b + ((width * width) / 6) * ((v * v * v - v) * p + (u * u * u - u) * q);
}
