/**
 * Two-dimensional anti-de Sitter space as a hyperboloid, a^2 + b^2 - c^2 = 1, with a towards the eye, time b
 * upwards and space c to the right (Maldacena, Stanford and Yang 1704.05333, section 3). Its light rays are
 * straight lines that lie on it. With the angles T (time) and x (space) its places are
 *
 *     a = cos T / cos x,   b = sin T / cos x,   c = tan x,
 *
 * and light runs along T + x or T - x. The two ends of the wormhole move where planes cut the hyperboloid:
 * a = C before the kick, and cos(K) a + sin(K) b = C cos(K) after it, at the time T = 0.
 */
import type { Vec2, Vec3 } from '../../kernel/types';

export function angles(a: number, b: number, c: number): Vec2 {
  return [Math.atan2(b, a), Math.atan(c)];
}
export function place(T: number, x: number): Vec3 {
  return [Math.cos(T) / Math.cos(x), Math.sin(T) / Math.cos(x), Math.tan(x)];
}
/** How far a place lies inside the ends: positive in the part of spacetime that is kept. */
export function kept(a: number, b: number, C: number, K: number): number {
  return b < 0 ? C - a : C * Math.cos(K) - Math.cos(K) * a - Math.sin(K) * b;
}
/** The angle x of an end at the time T, at the right; or a quarter turn, if it has left for infinity. */
export function end(T: number, C: number, K: number): number {
  const cosine = T < 0 ? Math.cos(T) / C : Math.cos(T - K) / (C * Math.cos(K));
  return Math.acos(Math.min(1, Math.max(0, cosine)));
}
