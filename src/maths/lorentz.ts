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
  if (from instanceof Float64Array && to instanceof Float64Array) {
    moveMany(m, from, to);
    return to;
  }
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
/** The same for arrays of one kind only: an engine that has seen others here too is sixteen times as slow. */
function moveMany(m: Lorentz, from: Float64Array, to: Float64Array): void {
  const [a, b, c, d, e, f, g, h, i, j, k, l, n, o, p, q] = m;
  for (let s = 0; s < from.length; s += 3) {
    const x = from[s];
    const y = from[s + 1];
    const z = from[s + 2];
    const t = 1 / (a + b * x + c * y + d * z);
    to[s] = (e + f * x + g * y + h * z) * t;
    to[s + 1] = (i + j * x + k * y + l * z) * t;
    to[s + 2] = (n + o * x + p * y + q * z) * t;
  }
}

/**
 * The conformal map that takes one point to another, and all others the less, the further away they are: the point
 * opposite to the first stays (a null rotation, or a shift of the plane on which one sees the sphere from there).
 */
export function drawn(from: Vec3, to: Vec3): Lorentz {
  const dot = from[0] * to[0] + from[1] * to[1] + from[2] * to[2];
  // A tangent at the first point, as long as the tangent of half the angle between them.
  const v = [0, ...from.map((x, i) => (dot * x - to[i]) / Math.max(1e-9, 1 + dot))];
  const square = v.reduce((s, x) => s + x * x, 0);
  const k = [1, -from[0], -from[1], -from[2]];
  return Array.from({ length: 16 }, (_, e) => {
    const [i, j] = [e >> 2, e & 3];
    const [low, lowV] = [j ? k[j] : -k[j], v[j]];
    return Number(i === j) + v[i] * low - k[i] * lowV - (square / 2) * k[i] * low;
  });
}

/** Of a stronger boost than this (the cosh of it) 64 bits no longer tell where it takes a point. */
const STRONG = 1e6;
/** As near to the middle a mean counts as found if it comes no nearer: the digits end there. */
const FOUND = 1e-4;

/**
 * The boost after which the points have their mean in the middle of the ball. There is exactly one, unless
 * half of them coincide (Douady and Earle 1986): then, and where it is too strong, there is none here. Found by Newton's
 * method, from one that is nearly it if there is such, until the mean is as near as `least`.
 */
export function centring(
  points: Float64Array,
  start = boost([0, 0, 0]),
  least = 1e-13,
): Lorentz | null {
  let m = start;
  let before = Infinity;
  const now = move(m, points, new Float64Array(points.length));
  const n = points.length / 3;
  for (let step = 0; step < 60; step++) {
    let [mx, my, mz, xx, xy, xz, yy, yz, zz] = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let s = 0; s < now.length; s += 3) {
      const x = now[s];
      const y = now[s + 1];
      const z = now[s + 2];
      mx += x;
      my += y;
      mz += z;
      xx += x * x;
      xy += x * y;
      xz += x * z;
      yy += y * y;
      yz += y * z;
      zz += z * z;
    }
    const mean = [mx / n, my / n, mz / n];
    const C = [1 - xx / n, -xy / n, -xz / n, -xy / n, 1 - yy / n, -yz / n, -xz / n, -yz / n, 1 - zz / n]; // prettier-ignore
    const off = Math.hypot(...mean);
    if (off < least || (off < FOUND && off >= before)) return m;
    before = off;
    const v = solve3(C, mean);
    const long = Math.hypot(...v);
    const back = -Math.min(1, 1.5 / long);
    m = times(boost([v[0] * back, v[1] * back, v[2] * back]), m);
    if (!(m[0] < STRONG)) return null;
    move(m, points, now);
  }
  return before < FOUND ? m : null;
}
export const centred = (points: Float64Array): Lorentz => centring(points) ?? boost([0, 0, 0]);

/** Whether more than half of the points lie at one place, or nearly so (found by the vote of Boyer and Moore). */
export function crowded(points: Float64Array, near = 1e-6): boolean {
  let [at, votes] = [0, 0];
  const same = (i: number) =>
    Math.abs(points[i] - points[at]) < near &&
    Math.abs(points[i + 1] - points[at + 1]) < near &&
    Math.abs(points[i + 2] - points[at + 2]) < near;
  for (let i = 0; i < points.length; i += 3) {
    if (!votes) at = i;
    votes += same(i) ? 1 : -1;
  }
  let count = 0;
  for (let i = 0; i < points.length; i += 3) if (same(i)) count++;
  return 6 * count > points.length;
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
