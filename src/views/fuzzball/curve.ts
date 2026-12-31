/** From a drawing to a profile: smoothed, closed, and shrunk to the length that the charges allow. */
import type { Vec3 } from '../../kernel/types';
import { corners } from '../../light/bps-string';

/** Parts of the polygon. */
const N = 64;
const LENGTH = 2 * Math.PI;
const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [
  a[0] + t * (b[0] - a[0]),
  a[1] + t * (b[1] - a[1]),
  a[2] + t * (b[2] - a[2]),
];
const between = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** N places at equal distances along a closed polygon. */
export function evenly(points: readonly Vec3[], n: number): Vec3[] {
  const next = (i: number) => points[(i + 1) % points.length];
  const sizes = points.map((p, i) => between(p, next(i)));
  const all = sizes.reduce((a, b) => a + b);
  let [i, before] = [0, 0];
  return Array.from({ length: n }, (_, k) => {
    const s = (k * all) / n;
    while (i < points.length - 1 && before + sizes[i] <= s) before += sizes[i++];
    return mix(points[i], next(i), sizes[i] ? (s - before) / sizes[i] : 0);
  });
}

export interface Curve {
  corners: Vec3[];
  /** Middle and size of the drawing: a place X of the profile was drawn at middle + X / scale. */
  middle: Vec3;
  scale: number;
  /** Greatest distance from the middle. */
  size: number;
  /** Angular momentum over the most that the charges allow: the area over that of the circle. */
  spin: number;
}

/** The smooth closed curve through the points (x, y, z, x, y, z, …), as a profile. */
export function profile(list: readonly number[]): Curve {
  const n = Math.floor(list.length / 3);
  const at = (i: number) => list.slice(3 * ((i + n) % n), 3 * ((i + n) % n) + 3);
  const fine = Array.from({ length: n * 12 }, (_, j): Vec3 => {
    const [i, t] = [Math.floor(j / 12), (j % 12) / 12];
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    // The cubic through b and c whose slopes there are those from a to c and from b to d.
    const value = (k: number) =>
      b[k] +
      (t / 2) *
        (c[k] -
          a[k] +
          t * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + t * (3 * (b[k] - c[k]) + d[k] - a[k])));
    return [value(0), value(1), value(2)];
  });
  // Equal parts of the arc make chords of nearly equal length; once more, and they are.
  const even = evenly(evenly(fine, N), N);
  const sum = even.reduce((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]] as const);
  const middle: Vec3 = [sum[0] / N, sum[1] / N, sum[2] / N];
  const long = even.reduce((s, p, i) => s + between(p, even[(i + 1) % N]), 0);
  const scale = LENGTH / Math.max(long, 1e-9);
  const X = even.map((p): Vec3 => [0, 1, 2].map((k) => scale * (p[k] - middle[k])) as never);
  const area = [0, 1, 2].map((a) => {
    const [i, j] = [(a + 1) % 3, (a + 2) % 3];
    return X.reduce((s, p, k) => s + p[i] * X[(k + 1) % N][j] - p[j] * X[(k + 1) % N][i], 0) / 2;
  });
  return {
    corners: X,
    middle,
    scale,
    size: Math.max(...X.map((p) => Math.hypot(...p))),
    spin: Math.hypot(...area) / Math.PI,
  };
}

/** Sets a curve into the table of the kernel. */
export function lay({ corners: X }: Curve): void {
  X.forEach((p, i) => (corners[i] = [...p, 0]));
}
