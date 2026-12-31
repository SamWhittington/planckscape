/**
 * The conformal maps of the sphere, which are the motions of hyperbolic space whose edge it is: Lorentz
 * matrices, by rows, that act on (1, p) for a point p of the sphere.
 */
import type { Vec3 } from '../kernel/types';

export type Lorentz = readonly number[];

export const times = (a: Lorentz, b: Lorentz): Lorentz =>
  Array.from({ length: 16 }, (_, i) => {
    const [r, c] = [i & 12, i & 3];
    return a[r] * b[c] + a[r + 1] * b[c + 4] + a[r + 2] * b[c + 8] + a[r + 3] * b[c + 12];
  });

/** Draws all points towards the direction of v; the scale grows by exp |v| at the opposite point. */
export function boost(v: Vec3): Lorentz {
  const r = Math.hypot(...v);
  const n = r ? v.map((x) => x / r) : [0, 0, 0];
  const [c, s] = [2 * Math.sinh(r / 2) ** 2, Math.sinh(r)];
  return Array.from({ length: 16 }, (_, k) => {
    const [i, j] = [k >> 2, k & 3];
    if (!i || !j) return i === j ? 1 + c : s * n[i + j - 1];
    return (i === j ? 1 : 0) + c * n[i - 1] * n[j - 1];
  });
}

/** The rotation of a quaternion, whose length does not matter. */
export function rotation([x, y, z, w]: readonly number[]): Lorentz {
  const s = 2 / (x * x + y * y + z * z + w * w);
  // prettier-ignore
  return [
    1, 0, 0, 0,
    0, 1 - s * (y * y + z * z), s * (x * y - z * w), s * (x * z + y * w),
    0, s * (x * y + z * w), 1 - s * (x * x + z * z), s * (y * z - x * w),
    0, s * (x * z - y * w), s * (y * z + x * w), 1 - s * (x * x + y * y),
  ];
}

/** Round an axis of length 1. */
export const about = ([x, y, z]: Vec3, angle: number): Lorentz => {
  const s = Math.sin(angle / 2);
  return rotation([s * x, s * y, s * z, Math.cos(angle / 2)]);
};

/** Every map is a boost and then a rotation: its quaternion and the vector of the boost. */
export function parts(m: Lorentz): number[] {
  const s = Math.hypot(m[1], m[2], m[3]);
  const r = Math.asinh(s);
  const b = [m[1], m[2], m[3]].map((x) => (s ? (x / s) * r : 0)) as unknown as Vec3;
  const t = times(m, boost([-b[0], -b[1], -b[2]]));
  // The largest of the four is found first (Shepperd 1978).
  const [a, e, i] = [t[5], t[10], t[15]];
  const squares = [1 + a - e - i, 1 - a + e - i, 1 - a - e + i, 1 + a + e + i];
  const k = squares.indexOf(Math.max(...squares));
  const [yz, zx, xy] = [t[14] + t[11], t[3 + 4] + t[13], t[6] + t[9]];
  const [wx, wy, wz] = [t[14] - t[11], t[7] - t[13], t[9] - t[6]];
  const q = [
    [squares[0], xy, zx, wx],
    [xy, squares[1], yz, wy],
    [zx, yz, squares[2], wz],
    [wx, wy, wz, squares[3]],
  ][k];
  const size = Math.hypot(...q) * (q[3] < 0 ? -1 : 1);
  return [...q.map((x) => x / size), ...b];
}
export const whole = (p: readonly number[]): Lorentz =>
  times(rotation(p), boost([p[4], p[5], p[6]]));

export const inverse = (m: Lorentz): Lorentz =>
  m.map((_, i) => m[4 * (i & 3) + (i >> 2)] * (!(i & 3) === i < 4 ? 1 : -1));

/** The same numbers with a quaternion of length 1 and as many digits as an address keeps. */
export function tidy(p: readonly number[]): number[] {
  const size = Math.hypot(...p.slice(0, 4));
  if (!(size > 1e-3)) return [0, 0, 0, 1, 0, 0, 0];
  return p.map((x, i) => Number((i < 4 ? x / size : x).toPrecision(5)));
}

/** Moves points of the sphere, three numbers each. */
export function move<T extends Float32Array | Float64Array | number[]>(
  m: Lorentz,
  from: ArrayLike<number>,
  to: T,
): T {
  const [a, b, c, d, e, f, g, h, i, j, k, l, n, o, p, q] = m;
  for (let s = 0; s < from.length; s += 3) {
    const [x, y, z] = [from[s], from[s + 1], from[s + 2]];
    const t = 1 / (a + b * x + c * y + d * z);
    to[s] = (e + f * x + g * y + h * z) * t;
    to[s + 1] = (i + j * x + k * y + l * z) * t;
    to[s + 2] = (n + o * x + p * y + q * z) * t;
  }
  return to;
}

/**
 * The boost after which the points have their mean in the middle of the ball. There is exactly one, unless
 * half of them coincide (Douady and Earle 1986); found by Newton's method.
 */
export function centred(points: Float64Array): Lorentz {
  let m = boost([0, 0, 0]);
  const now = Float64Array.from(points);
  const n = points.length / 3;
  for (let step = 0; step < 60; step++) {
    const mean = [0, 0, 0];
    const C = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    for (let s = 0; s < now.length; s += 3)
      for (let i = 0; i < 3; i++) {
        mean[i] += now[s + i] / n;
        for (let j = 0; j < 3; j++) C[3 * i + j] -= (now[s + i] * now[s + j]) / n;
      }
    if (Math.hypot(...mean) < 1e-13) break;
    const v = solve3(C, mean);
    const long = Math.hypot(...v);
    const back = -Math.min(1, 1.5 / long);
    m = times(boost([v[0] * back, v[1] * back, v[2] * back]), m);
    move(m, points, now);
  }
  return m;
}

/** Cramer's rule. */
function solve3(a: readonly number[], b: readonly number[]): Vec3 {
  const det = (u: readonly number[], v: readonly number[], w: readonly number[]) =>
    u[0] * (v[1] * w[2] - v[2] * w[1]) -
    u[1] * (v[0] * w[2] - v[2] * w[0]) +
    u[2] * (v[0] * w[1] - v[1] * w[0]);
  const columns = [0, 1, 2].map((j) => [a[j], a[3 + j], a[6 + j]]);
  const d = det(columns[0], columns[1], columns[2]);
  return [
    det(b, columns[1], columns[2]) / d,
    det(columns[0], b, columns[2]) / d,
    det(columns[0], columns[1], b) / d,
  ];
}
