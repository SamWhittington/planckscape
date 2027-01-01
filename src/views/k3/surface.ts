import type { Quartic } from './metric';

/** The real points of the quartic with w = 1, in space. */
export const height = ({ a, b, c }: Quartic, x: number, y: number, z: number): number => {
  const [X, Y, Z] = [x * x, y * y, z * z];
  return X * X + Y * Y + Z * Z + a * (X * Y + Y * Z + Z * X) + b * (X + Y + Z) + c;
};
export const gradient = (
  { a, b }: Quartic,
  x: number,
  y: number,
  z: number,
): [number, number, number] => {
  const s = x * x + y * y + z * z;
  const f = (v: number) => 4 * v ** 3 + 2 * a * v * (s - v * v) + 2 * b * v;
  return [f(x), f(y), f(z)];
};

/** Directions with 1, 2 and 3 coordinates of equal size: r⁴ is multiplied by this, where the quartic is r⁴ A + r² b + c. */
const share = ({ a }: Quartic) => [1, (2 + a) / 4, (1 + a) / 3];
/** How far out the surface reaches; 0 if there is none. */
export function reach(q: Quartic): number {
  const A = Math.min(...share(q));
  const inside = q.b * q.b - 4 * A * q.c;
  if (inside < 0) return 0;
  const square = (-q.b + Math.sqrt(inside)) / (2 * A);
  return square > 0 ? Math.sqrt(square) : 0;
}

/** Where quartics of this family have nodes: how many spheres shrink to nothing there, and by how much which number must change. */
export interface Node {
  count: number;
  by: 'a' | 'b' | 'c';
  change: number;
}
/**
 * All nodes, the nearest first. With 1, 2 or 3 coordinates of equal squares and the others 0 they lie at b² = 4 A c, 6, 12
 * and 8 of them (real ones for b < 0); one lies in the middle at c = 0; and four at infinity at a = -1.
 */
export const nodes = (q: Quartic): Node[] =>
  [
    { count: 1, by: 'c' as const, change: -q.c },
    { count: 4, by: 'a' as const, change: -1 - q.a },
    ...share(q).flatMap((A, i) =>
      [-1, 1].flatMap((sign) =>
        q.c > 0
          ? [
              {
                count: [6, 12, 8][i],
                by: 'b' as const,
                change: sign * 2 * Math.sqrt(A * q.c) - q.b,
              },
            ]
          : [],
      ),
    ),
  ].sort((x, y) => Math.abs(x.change) - Math.abs(y.change));

/** Moves a point to the surface, along the slope. */
export function onto(q: Quartic, p: readonly number[], times = 12): [number, number, number] {
  let [x, y, z] = p;
  for (let k = 0; k < times; k++) {
    const h = height(q, x, y, z);
    const [u, v, w] = gradient(q, x, y, z);
    const n = u * u + v * v + w * w;
    if (n < 1e-24) break;
    // Not so far that one lands on another sheet.
    const t = Math.max(-0.2 / Math.sqrt(n), Math.min(0.2 / Math.sqrt(n), h / n));
    [x, y, z] = [x - t * u, y - t * v, z - t * w];
    if (Math.abs(t) * Math.sqrt(n) < 1e-14) break;
  }
  return [x, y, z];
}

export interface Mesh {
  places: Float64Array;
  index: Uint32Array;
  /** Corners less edges plus triangles: 2 for each sphere, less 2 for each handle. */
  euler: number;
}
/**
 * The surface as triangles, their corners on it: one in every cell of a grid that it passes, joined over the edges on
 * which the sign changes (Gibson 1998), and then moved onto it.
 */
export function mesh(q: Quartic, cells: number): Mesh {
  const R = reach(q) * 1.02;
  if (!R) return { places: new Float64Array(0), index: new Uint32Array(0), euler: 0 };
  const n = cells + 1;
  const step = (2 * R) / cells;
  const values = new Float64Array(n * n * n);
  const line = Float64Array.from({ length: n }, (_, i) => (-R + i * step) ** 2);
  for (let i = 0, at = 0; i < n; i++)
    for (let j = 0; j < n; j++)
      for (let k = 0; k < n; k++, at++) {
        const [X, Y, Z] = [line[i], line[j], line[k]];
        const s = X + Y + Z;
        // s² + (a − 2)(XY + YZ + ZX) + b s + c
        values[at] = s * s + (q.a - 2) * (X * Y + Y * Z + Z * X) + q.b * s + q.c;
      }
  const cell = new Int32Array(n * n * n).fill(-1);
  const places: number[] = [];
  const strides = [n * n, n, 1];
  const at = (i: number, j: number, k: number) => (i * n + j) * n + k;
  for (let i = 0; i < cells; i++)
    for (let j = 0; j < cells; j++)
      for (let k = 0; k < cells; k++) {
        const o = at(i, j, k);
        let inside = 0;
        for (let v = 0; v < 8; v++)
          if (values[o + (v & 4 ? n * n : 0) + (v & 2 ? n : 0) + (v & 1)] < 0) inside++;
        if (inside === 0 || inside === 8) continue;
        // The mean of the places where the sign changes along the edges.
        const sum = [0, 0, 0];
        let count = 0;
        for (let v = 0; v < 8; v++)
          for (let a = 0; a < 3; a++) {
            const bit = 4 >> a;
            if (v & bit) continue;
            const p = o + (v & 4 ? n * n : 0) + (v & 2 ? n : 0) + (v & 1);
            const [f, g] = [values[p], values[p + strides[a]]];
            if (f < 0 === g < 0) continue;
            const t = f / (f - g);
            const x = [v >> 2, (v >> 1) & 1, v & 1];
            x[a] = t;
            for (let d = 0; d < 3; d++) sum[d] += x[d];
            count++;
          }
        const start = [i, j, k].map((x, d) => -R + (x + sum[d] / count) * step);
        const end = onto(q, start, 6);
        const far = Math.hypot(end[0] - start[0], end[1] - start[1], end[2] - start[2]);
        cell[o] = places.length / 3;
        places.push(...(far < step ? end : start));
      }
  const index: number[] = [];
  let quads = 0;
  for (let i = 1; i < cells; i++)
    for (let j = 1; j < cells; j++)
      for (let k = 1; k < cells; k++) {
        const o = at(i, j, k);
        for (let a = 0; a < 3; a++) {
          const [f, g] = [values[o], values[o + strides[a]]];
          if (f < 0 === g < 0) continue;
          const [u, v] = [strides[(a + 1) % 3], strides[(a + 2) % 3]];
          const four = [cell[o - u - v], cell[o - v], cell[o], cell[o - u]];
          if (f >= 0) four.reverse();
          quads++;
          // Across the shorter diagonal.
          const d = (p: number, r: number) => Math.hypot(...[0, 1, 2].map((c) => places[3 * four[p] + c] - places[3 * four[r] + c])); // prettier-ignore
          if (d(0, 2) < d(1, 3)) index.push(four[0], four[1], four[2], four[0], four[2], four[3]);
          else index.push(four[0], four[1], four[3], four[1], four[2], four[3]);
        }
      }
  // Every quadrilateral has four edges, each shared by two.
  return {
    places: Float64Array.from(places),
    index: Uint32Array.from(index),
    euler: places.length / 3 - quads,
  };
}

/** Nearer to c = 0 than this the fit does not follow the sphere that vanishes in the middle. */
const MIDDLE = 0.05;
export const beside = (c: number) => (Math.abs(c) < MIDDLE ? (c < 0 ? -MIDDLE : MIDDLE) : c);

/** The least and the greatest value of a, b and c. */
export type Limits = readonly (readonly [number, number])[];
/**
 * The quartic nearest to q that passes through p: a, b and c change as little as they can, each by its own measure and
 * within its limits. All of them change in the same sense, so what one cannot do the others share.
 */
export function through(q: Quartic, p: readonly number[], limits?: Limits): Quartic {
  const [X, Y, Z] = p.map((x) => x * x);
  const slope = [X * Y + Y * Z + Z * X, X + Y + Z, 1];
  const measure = [0.6, 1, 1];
  const now = [q.a, q.b, q.c];
  let free = [0, 1, 2];
  let h = height(q, p[0], p[1], p[2]);
  for (;;) {
    const n = free.reduce((s, i) => s + (slope[i] * measure[i]) ** 2, 0);
    // On an axis a changes nothing.
    if (!n) break;
    const wanted = now.map((x, i) => x - (h * slope[i] * measure[i] ** 2) / n);
    const end = (i: number) => limits ? Math.min(limits[i][1], Math.max(limits[i][0], wanted[i])) : wanted[i]; // prettier-ignore
    const stopped = free.filter((i) => end(i) !== wanted[i]);
    for (const i of stopped.length ? stopped : free) {
      h += slope[i] * (end(i) - now[i]);
      now[i] = end(i);
    }
    if (!stopped.length) break;
    free = free.filter((i) => !stopped.includes(i));
  }
  return { a: now[0], b: now[1], c: now[2] };
}
