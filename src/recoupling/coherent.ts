/**
 * The coherent state of Livine and Speziale (0705.0674) is as sharp in shape as a quantum tetrahedron
 * can be: four spins that point along the normals of its faces, made invariant under rotations. It
 * depends only on the cross-ratio Z of the normals, seen as points of the Riemann sphere, and its
 * parts in the basis of J1 + J2 are Jacobi polynomials of Z (Freidel, Krasnov and Livine, 0905.3627).
 */
import type { Vec2, Vec4 } from '../kernel/types';
import { climb, ladder, likeness, ratio, states } from './likeness';
import { height, mode, type Four } from './node';
import type { Shapes } from './space';

/** The same tetrahedron read from another corner, so that c - d is at least |a - b|. */
function ordered([a, b, c, d]: Four): Four {
  if (Math.abs(c - d) < Math.abs(a - b)) return ordered([c, d, a, b]);
  return c >= d ? [a, b, c, d] : [b, a, d, c];
}

/** The steps for the spins of a node, of which J1 + J2 has `count`. */
export function steps(node: Four, count: number): Vec4[] {
  const [a, b, c, d] = ordered(node);
  const [m, n] = [a - b, c - d];
  /** The weight of the spin k, squared, over that of k - 1. */
  const weight = (k: number) =>
    ((2 * k + 1) * (k * k - n * n) * (a + b + 1 - k) * (c + d + 1 - k)) /
    ((2 * k - 1) * (k * k - m * m) * (a + b + 1 + k) * (c + d + 1 + k));
  return Array.from({ length: count }, (_, i) => {
    const k = n + i + 1;
    const w = Math.sqrt(Math.max(0, weight(k)));
    if (i === 0) return [-2 * w * (n + 1), w * (n - m + 1), 0, 0];
    const f = (w * (2 * k - 1)) / ((k * k - n * n) * (k - 1));
    const back = w * Math.sqrt(weight(k - 1)) * ((k - 1) ** 2 - m * m) * k;
    return [
      -2 * f * k * (k - 1),
      f * (k * (k - 1) - m * n),
      -back / ((k * k - n * n) * (k - 1)),
      0,
    ];
  });
}

/** The parts of the coherent state of cross-ratio Z, as a vector of length 1. */
export function amplitudes(Z: Vec2, by: Vec4[]): Vec2[] {
  const c: Vec2[] = [[1, 0]];
  for (let k = 0; k + 1 < by.length; k++) c.push(climb(Z, c[k], c[k - 1] ?? [0, 0], by[k]));
  const size = Math.hypot(...c.flat());
  return c.map(([x, y]) => [x / size, y / size]);
}

/** The state in which the height, and so the volume, is sharp: its parts in the basis of J1 + J2. */
export const levelState = (node: Four, q: number): Vec2[] =>
  // An eigenstate of i times a real matrix turns by a quarter from one part to the next.
  Array.from(mode(height(node), q), (v, n): Vec2 => [
    v * [1, 0, -1, 0][n % 4],
    v * [0, 1, 0, -1][n % 4],
  ]);

/** Lays two states of a node into the tables of likeness.ts, and says how likely their likeliest shapes are. */
export function show(node: Four, shapes: Shapes, one: Vec2[], two: Vec2[]): Vec2 {
  ladder.splice(0, ladder.length, ...steps(node, one.length));
  states.splice(0, states.length, ...one.map((c, n): Vec4 => [...c, ...(two[n] ?? [0, 0])]));
  const [low, high] = shapes.ends;
  let most: Vec2 = [1e-9, 1e-9];
  for (let i = 0; i < 24; i++)
    for (let k = 0; k < 48; k++) {
      const x = shapes.place(low + ((high - low) * (i + 0.5)) / 24, (k / 24) * Math.PI);
      const [a, b] = likeness(ratio(...x, shapes.areas as unknown as Vec4), one.length);
      most = [Math.max(most[0], a), Math.max(most[1], b)];
    }
  return most;
}
