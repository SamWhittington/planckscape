/**
 * States of a quantum tetrahedron seen on the space of its shapes, for the card: how likely a state is
 * found as the coherent state of a shape. See coherent.ts, which fills the two tables.
 */
import { table, type Int, type Vec2, type Vec4 } from '../kernel/types';

/** Steps from one part of the coherent state to the next: c[k + 1] = (x Z + y) c[k] + z c[k - 1]. */
export const ladder = table(64);
/** Two states, by their parts in the basis of J1 + J2: real and imaginary part of each. */
export const states = table(64);

/** The cross-ratio of the normals of the shape at (P, S, q), whose faces have these areas. */
export function ratio(P: number, S: number, q: number, areas: Vec4): Vec2 {
  const [a, b, c, d] = areas;
  const U = a * a + b * b + c * c + d * d - P - S;
  const one = Math.max(((a + b) ** 2 - P) * ((c + d) ** 2 - P), 1e-6);
  const near = ((a + d) ** 2 - S) * ((b + c) ** 2 - S);
  const far = ((a + c) ** 2 - U) * ((b + d) ** 2 - U);
  return [(one + near - far) / (2 * one), (-2 * (a + b + c + d) * q) / one];
}

/** The part of a coherent state for the spin k + 1, from those for k and k - 1. */
export function climb(Z: Vec2, c: Vec2, last: Vec2, by: Vec4): Vec2 {
  const x = by[0] * Z[0] + by[1];
  const y = by[0] * Z[1];
  return [x * c[0] - y * c[1] + by[2] * last[0], x * c[1] + y * c[0] + by[2] * last[1]];
}

/** How likely each of the two states is found as the coherent state of cross-ratio Z. */
export function likeness(Z: Vec2, count: Int): Vec2 {
  let last: Vec2 = [0, 0];
  let c: Vec2 = [1, 0];
  let size = 0;
  let one: Vec2 = [0, 0];
  let two: Vec2 = [0, 0];
  for (let k = 0; k < count; k++) {
    const s = states[k];
    one = [one[0] + s[0] * c[0] + s[1] * c[1], one[1] + s[0] * c[1] - s[1] * c[0]];
    two = [two[0] + s[2] * c[0] + s[3] * c[1], two[1] + s[2] * c[1] - s[3] * c[0]];
    size += c[0] * c[0] + c[1] * c[1];
    const next = climb(Z, c, last, ladder[k]);
    last = c;
    c = next;
    // Only ratios count, and 32 bits do not reach far.
    if (size > 1e12) {
      size *= 1e-20;
      last = [last[0] * 1e-10, last[1] * 1e-10];
      c = [c[0] * 1e-10, c[1] * 1e-10];
      one = [one[0] * 1e-10, one[1] * 1e-10];
      two = [two[0] * 1e-10, two[1] * 1e-10];
    }
  }
  return [(one[0] * one[0] + one[1] * one[1]) / size, (two[0] * two[0] + two[1] * two[1]) / size];
}
