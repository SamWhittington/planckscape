import type { Vec3 } from '../kernel/types';

export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** a + k b. */
export const plus = (a: Vec3, b: Vec3, k = 1): Vec3 => [
  a[0] + k * b[0],
  a[1] + k * b[1],
  a[2] + k * b[2],
];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const NONE: Vec3 = [0, 0, 0];
export const unit = (a: Vec3): Vec3 => plus(NONE, a, 1 / (Math.hypot(...a) || 1));
/** x, turned about an axis of length 1. */
export const turned = (x: Vec3, axis: Vec3, angle: number): Vec3 => {
  const c = Math.cos(angle);
  const along = plus(NONE, axis, dot(axis, x) * (1 - c));
  return plus(plus(along, x, c), cross(axis, x), Math.sin(angle));
};

/**
 * How somebody moves in a space of spheres. They are in the direction n; J = s n × V, with the speed sideways V,
 * stays the same in a free fall. E is the energy and p = dr/dτ. Both are finite at every horizon, where the usual
 * time is not.
 */
export interface Motion {
  n: Vec3;
  J: Vec3;
  E: number;
  p: number;
}

/** No traveller is read with a speed sideways above this, times its Lorentz factor. */
const FAST = 1e3;
/** The two directions of a traveller from the last six of their numbers, whatever those are. */
export function headed(list: readonly number[], s: number): Pick<Motion, 'n' | 'J'> {
  const [out, turn] = [list.slice(6, 9), list.slice(9, 12)] as unknown as [Vec3, Vec3];
  const n: Vec3 = Math.hypot(...out) > 1e-3 ? unit(out) : [1, 0, 0];
  const J = plus(turn, n, -dot(turn, n));
  return { n, J: plus(NONE, J, Math.min(1, (FAST * s) / (Math.hypot(...J) || 1))) };
}

/**
 * The frame of somebody who moves with them, but not sideways: w = √(1 + V²), and E and p in that frame. Its own
 * direction outwards has the components (p, E) where its time has (E, p).
 */
export function upright(m: Motion, s: number): { V: Vec3; w: number; E: number; p: number } {
  const V = plus(NONE, cross(m.J, m.n), 1 / s);
  const w = Math.sqrt(1 + dot(V, V));
  return { V, w, E: m.E / w, p: m.p / w };
}

/** The engine pushes for a time h with the acceleration a, as the traveller measures it. */
export function push(m: Motion, a: Vec3, h: number, s: number): void {
  const { V, w, E, p } = upright(m, s);
  const along = dot(a, V);
  // From the traveller's frame to the upright one: (w − 1)/V² is 1/(1 + w).
  const b = plus(a, V, along / (1 + w));
  const out = dot(b, m.n);
  m.E += h * (along * E + out * p);
  m.p += h * (along * p + out * E);
  m.J = plus(m.J, cross(m.n, plus(b, m.n, -out)), s * h);
}

/** The same place, and a speed that differs by a rapidity upwards. */
export function boost(m: Motion, chi: number): void {
  const [c, s] = [Math.cosh(chi), Math.sinh(chi)];
  [m.E, m.p] = [c * m.E + s * m.p, c * m.p + s * m.E];
}
/** Makes of a place and a speed v (times its Lorentz factor) a movement round the axis z. */
export function orbit(m: Motion, v: number, s: number): void {
  const up: Vec3 = Math.abs(m.n[2]) > 0.95 ? [0, 1, 0] : [0, 0, 1];
  const side = unit(cross(up, m.n));
  m.J = plus(NONE, cross(m.n, side), s * v);
  m.p = 0;
}
