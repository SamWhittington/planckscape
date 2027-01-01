/**
 * All shapes of a tetrahedron whose four faces have given areas A, B, C, D form a sphere (Kapovich
 * and Millson). In the coordinates P = |A1 + A2|^2, S = |A2 + A3|^2 and the height
 * q = A1 · (A2 × A3) it is a real cubic surface, q^2 = Gram determinant of A1, A2, A3.
 *
 * With a cosmological constant the area vectors become rotations whose product is 1, and the surface
 * the cubic of Fricke. If P, S and the squared areas are read as squares of chords, in a sphere of
 * radius 1/sqrt(e), only one term is added to q^2: that of Ptolemy. It is e times.
 */
import type { Vec2, Vec3, Vec4 } from '../kernel/types';

/** A polynomial of degree four, the constant first. */
export type Quartic = readonly [number, number, number, number, number];

/** q^2 along the line (P, S) = from + t way, as a polynomial of t. `areas` holds the four squares. */
export function along(from: Vec2, way: Vec2, areas: Vec4, e: number): Quartic {
  const [A, B, C, D] = areas;
  // The products A1 · A2, A2 · A3 and A1 · A3.
  const x = (from[0] - A - B) / 2;
  const y = (from[1] - B - C) / 2;
  const z = (B + D - from[0] - from[1]) / 2;
  const X = way[0] / 2;
  const Y = way[1] / 2;
  const Z = -X - Y;
  // Ptolemy: the product of the diagonals against those of opposite sides.
  const p = from[0] * from[1] - A * C - B * D;
  const v = from[0] * way[1] + from[1] * way[0];
  const w = way[0] * way[1];
  const k = e / 16;
  return [
    A * B * C + 2 * x * y * z - A * y * y - B * z * z - C * x * x + k * (p * p - 4 * A * B * C * D),
    2 * (X * y * z + x * Y * z + x * y * Z - A * y * Y - B * z * Z - C * x * X + k * p * v),
    2 * (X * Y * z + X * y * Z + x * Y * Z) -
      A * Y * Y -
      B * Z * Z -
      C * X * X +
      k * (v * v + 2 * p * w),
    2 * (X * Y * Z + k * v * w),
    k * w * w,
  ];
}

/** q^2 at one place, and how it changes with P and S. */
export function square(P: number, S: number, areas: Vec4, e: number): Vec3 {
  const p = along([P, S], [1, 0], areas, e);
  const s = along([P, S], [0, 1], areas, e);
  return [p[0], p[1], s[1]];
}

/** The least and the greatest P of the four squared areas: at most a sum, at least a difference. */
export function range(areas: Vec4, e: number): Vec2 {
  const [a, b] = ends(areas[0], areas[1], e);
  const [c, d] = ends(areas[2], areas[3], e);
  return [Math.max(a, c), Math.min(b, d)];
}
/** Squared chords of the difference and of the sum of two arcs, whose own squared chords are given. */
function ends(A: number, B: number, e: number): Vec2 {
  const mean = A + B - (e * A * B) / 2;
  const root = 2 * Math.sqrt(A * B * (1 - (e * A) / 4) * (1 - (e * B) / 4));
  return [mean - root, mean + root];
}

/**
 * Where the line from + t way, in the coordinates (P, S, q), enters the surface and leaves it, for t
 * within a distance `far` of 0; the first is greater than the second if it passes by. The body is
 * convex, and within the range of P nothing else of the cubic is near.
 */
export function pierce(from: Vec3, way: Vec3, areas: Vec4, e: number, far: number): Vec2 {
  const miss: Vec2 = [1, -1];
  const [least, most] = range(areas, e);
  let low = -far;
  let high = far;
  if (Math.abs(way[0]) > 1e-9) {
    const a = (least - from[0]) / way[0];
    const b = (most - from[0]) / way[0];
    low = Math.max(low, Math.min(a, b));
    high = Math.min(high, Math.max(a, b));
  } else if (from[0] < least || from[0] > most) return miss;
  if (low >= high) return miss;
  const g = along([from[0], from[1]], [way[0], way[1]], areas, e);
  const f: Quartic = [
    g[0] - from[2] * from[2],
    g[1] - 2 * from[2] * way[2],
    g[2] - way[2] * way[2],
    g[3],
    g[4],
  ];
  // A place inside: the highest point, which is known for a cubic. Where space is curved the best of
  // some places comes near it, and Newton's steps reach it, for lines that hardly touch the body.
  const root = Math.sqrt(Math.max(0, f[2] * f[2] - 3 * f[1] * f[3]));
  let top = f[2] > 0 ? (-f[2] - root) / (3 * f[3]) : f[1] / (root - f[2]);
  if (!(top > low && top < high)) top = (low + high) / 2;
  if (e > 0) {
    for (let i = 1; i < 8; i++) {
      const t = low + ((high - low) * i) / 8;
      if (at(f, t) > at(f, top)) top = t;
    }
    for (let i = 0; i < 4; i++) {
      const bend = 2 * f[2] + top * (6 * f[3] + 12 * top * f[4]);
      const t = top - (f[1] + top * (2 * f[2] + top * (3 * f[3] + 4 * top * f[4]))) / bend;
      if (t > low && t < high && at(f, t) > at(f, top)) top = t;
    }
  }
  if (at(f, top) <= 0) return miss;
  return [edge(f, top, low), edge(f, top, high)];
}

function at(f: Quartic, t: number): number {
  return f[0] + t * (f[1] + t * (f[2] + t * (f[3] + t * f[4])));
}

/** The zero of f between a place where it is positive and one where it is not. */
function edge(f: Quartic, inside: number, outside: number): number {
  let good = inside;
  let bad = outside;
  const bend = -(f[2] + inside * (3 * f[3] + 6 * inside * f[4]));
  let t = inside + Math.sign(outside - inside) * Math.sqrt(at(f, inside) / Math.max(bend, 1e-9));
  for (let i = 0; i < 12; i++) {
    if ((t - good) * (t - bad) > 0) t = (good + bad) / 2;
    const y = at(f, t);
    if (y > 0) good = t;
    else bad = t;
    t -= y / (f[1] + t * (2 * f[2] + t * (3 * f[3] + 4 * t * f[4])));
  }
  return Math.min(Math.max(t, Math.min(good, bad)), Math.max(good, bad));
}
