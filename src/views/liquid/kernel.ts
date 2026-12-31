/**
 * Black holes in very many dimensions D, to leading order in 1/D: Einstein's equations become those of
 * a fluid on a plane (Emparan, Suzuki and Tanabe 1506.06772; Andrade, Emparan, Licht and Luna
 * 1908.03424). With m the density of mass and p that of momentum, here written for R = ln m and V = p/m:
 *
 *     R' = lap R + grad R . (grad R - V) - div V
 *     V' = lap V + (2 grad R - V) . grad V + grad R.
 *
 * Nothing is divided, and the differences below are exact for every rotating drop and bar.
 */
import type { Vec2, Vec3, Vec4 } from '../../kernel/types';

/** The rates at a place from its value and those of its neighbours to the east, west, north and south. */
export function rate(c: Vec3, e: Vec3, w: Vec3, n: Vec3, s: Vec3, d: number): Vec3 {
  const x: Vec3 = [(e[0] - w[0]) / (2 * d), (e[1] - w[1]) / (2 * d), (e[2] - w[2]) / (2 * d)];
  const y: Vec3 = [(n[0] - s[0]) / (2 * d), (n[1] - s[1]) / (2 * d), (n[2] - s[2]) / (2 * d)];
  const lap: Vec3 = [
    (e[0] + w[0] + n[0] + s[0] - 4 * c[0]) / (d * d),
    (e[1] + w[1] + n[1] + s[1] - 4 * c[1]) / (d * d),
    (e[2] + w[2] + n[2] + s[2] - 4 * c[2]) / (d * d),
  ];
  const q: Vec2 = [2 * x[0] - c[1], 2 * y[0] - c[2]];
  return [
    lap[0] + x[0] * (x[0] - c[1]) + y[0] * (y[0] - c[2]) - x[1] - y[2],
    lap[1] + q[0] * x[1] + q[1] * y[1] + x[0],
    lap[2] + q[0] * x[2] + q[1] * y[2] + y[0],
  ];
}

/** The value beyond the rim, from the last three before it: as in a drop, but never a valley between two. */
export function beyond(a: Vec3, b: Vec3, c: Vec3, d: number): Vec3 {
  const bend = Math.min(0, Math.max(-1.3 * d * d, a[0] - 2 * b[0] + c[0]));
  const most = 1.5 * d;
  return [
    2 * a[0] - b[0] + bend,
    a[1] + Math.min(most, Math.max(-most, a[1] - b[1])),
    a[2] + Math.min(most, Math.max(-most, a[2] - b[2])),
  ];
}

/** ln m and V of a drop of mass 1 at rest at h.xy or flying with h.zw, whose spin a is its J/2M. */
export function drop(x: number, y: number, h: Vec4, a: number): Vec3 {
  const w = 1 + a * a;
  const [u, v]: Vec2 = [x - h[0], y - h[1]];
  // V = v + grad R, with the drop turning rigidly at the rate a / (1 + a^2).
  return [-(u * u + v * v) / (2 * w), h[2] - (a * v + u) / w, h[3] + (a * u - v) / w];
}

/** The horizon stands at the height z where z^2 = n + 2 ln m: a ball for a hole at rest. */
export function height(R: number, n: number): number {
  return Math.sqrt(Math.max(0, n + 2 * R));
}
