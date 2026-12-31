/**
 * Light in the universe of universe.ts. A ray is a place p and a direction d, both rows of four, with
 * the length s along it: cos_k(s) p + sin_k(s) d. Where it meets a wall is a quotient, tan_k(s); there
 * it comes in again through the partner. The same formulas serve curved and flat space.
 */
import { table, type Int, type Vec2, type Vec4 } from '../../kernel/types';

export const walls = table(12);
/** What each wall does to those who pass it: four rows each. */
export const moves = table(48);
export const lines = table(4);

export type Ray = readonly [Vec4, Vec4];
/** tan_k of the distance, and what is met there. */
export type Reach = readonly [number, Int];
export const NOTHING = 1e30;

export function along(a: Vec4, b: Vec4): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
}
export function sine(k: number, s: number): number {
  const q = Math.sqrt(Math.abs(k));
  if (q * s < 0.01) return s * (1 - (k * s * s) / 6);
  return k > 0 ? Math.sin(q * s) / q : Math.sinh(q * s) / q;
}
export function cosine(k: number, s: number): number {
  const q = Math.sqrt(Math.abs(k));
  return k > 0 ? Math.cos(q * s) : Math.cosh(q * s);
}
/** The distance whose tan_k is T. */
export function reach(k: number, T: number): number {
  const q = Math.sqrt(Math.abs(k));
  if (Math.abs(q * T) < 0.01) return T * (1 - (k * T * T) / 3);
  if (k > 0) return (T < 0 ? Math.PI + Math.atan(q * T) : Math.atan(q * T)) / q;
  return Math.atanh(Math.min(q * T, 0.999999)) / q;
}

/** The wall through which a ray leaves the solid. */
export function leaves(p: Vec4, d: Vec4): Reach {
  let T = NOTHING;
  let which: Int = 0;
  for (let i: Int = 0; i < 12; i++) {
    const e = along(walls[i], d);
    if (e < 1e-7) continue;
    const here = Math.max(-along(walls[i], p), 0) / e;
    if (here < T) {
      T = here;
      which = i;
    }
  }
  return [T, which];
}

/** Where a ray meets the particle, a tube round its line with r = sin_k of its radius. */
export function strikes(k: number, p: Vec4, d: Vec4, r: number): Reach {
  let T = NOTHING;
  let which: Int = 0;
  for (let i: Int = 0; i < 2; i++) {
    const a: Vec2 = [along(lines[2 * i], p), along(lines[2 * i + 1], p)];
    const b: Vec2 = [along(lines[2 * i], d), along(lines[2 * i + 1], d)];
    const A = b[0] * b[0] + b[1] * b[1] - k * r * r;
    const B = a[0] * b[0] + a[1] * b[1];
    const C = a[0] * a[0] + a[1] * a[1] - r * r;
    const D = B * B - A * C;
    if (D < 0 || C < 0) continue;
    const here = C / (-B + Math.sqrt(D));
    if (B < 0 && here < T) {
      T = here;
      which = i;
    }
  }
  return [T, which];
}

/** The ray after the length s. */
export function onwards(k: number, p: Vec4, d: Vec4, s: number): Ray {
  const c = cosine(k, s);
  const n = sine(k, s);
  const m = -k * n;
  return [
    [c * p[0] + n * d[0], c * p[1] + n * d[1], c * p[2] + n * d[2], c * p[3] + n * d[3]],
    [m * p[0] + c * d[0], m * p[1] + c * d[1], m * p[2] + c * d[2], m * p[3] + c * d[3]],
  ];
}

/** Makes p a place and d a direction there again, of length 1, against rounding. */
export function tidy(k: number, p: Vec4, d: Vec4): Ray {
  const a = 1 / Math.sqrt(k * (p[0] * p[0] + p[1] * p[1] + p[2] * p[2]) + p[3] * p[3]);
  const q: Vec4 = [a * p[0], a * p[1], a * p[2], a * p[3]];
  const e = k * (q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) + q[3] * d[3];
  const f: Vec4 = [d[0] - e * q[0], d[1] - e * q[1], d[2] - e * q[2], d[3] - e * q[3]];
  // The last part follows from the others; so the length has no quotient by k.
  const g = (q[0] * f[0] + q[1] * f[1] + q[2] * f[2]) / q[3];
  const b = 1 / Math.sqrt(f[0] * f[0] + f[1] * f[1] + f[2] * f[2] + k * g * g);
  return [q, [b * f[0], b * f[1], b * f[2], -k * b * g]];
}

/** In again through the partner of the wall i. */
export function enters(k: number, p: Vec4, d: Vec4, i: Int): Ray {
  const a = moves[4 * i];
  const b = moves[4 * i + 1];
  const c = moves[4 * i + 2];
  const e = moves[4 * i + 3];
  return tidy(
    k,
    [along(a, p), along(b, p), along(c, p), along(e, p)],
    [along(a, d), along(b, d), along(c, d), along(e, d)],
  );
}
