/** Gravitational waves from the string of loop.ts: what one piece of a curve adds in one direction. */
import type { Vec2, Vec4 } from '../../kernel/types';

/**
 * The share of the piece between two places of a, where a' is constant, in the integral
 * (1/L) of a' exp(2 pi i m (u - n.a) / L): its complex factor, to be multiplied by a'. `u` is the
 * middle of the piece and `a.n` that of a, both by L; `d` is the length of the piece by L.
 */
export function phase(m: number, u: number, an: number, slope: number, d: number): Vec2 {
  const f = 2 * Math.PI * m * (u - an);
  // The phase runs evenly along the piece: exactly a sine over its argument.
  const x = Math.PI * m * d * (1 - slope);
  const w = Math.abs(x) < 1e-3 ? d * (1 - (x * x) / 6) : (d * Math.sin(x)) / x;
  return [w * Math.cos(f), w * Math.sin(f)];
}

/**
 * The power in one harmonic m and one direction, by G mu^2 (energy) and by solid angle, from the integrals for
 * both curves in two directions across: U and V, each as (first real, first imaginary, second ...).
 */
export function power(m: number, U: Vec4, V: Vec4): number {
  const u2 = U[0] * U[0] + U[1] * U[1] + U[2] * U[2] + U[3] * U[3];
  const v2 = V[0] * V[0] + V[1] * V[1] + V[2] * V[2] + V[3] * V[3];
  // U.V and U*.V.
  const a = U[0] * V[0] - U[1] * V[1] + U[2] * V[2] - U[3] * V[3];
  const b = U[0] * V[1] + U[1] * V[0] + U[2] * V[3] + U[3] * V[2];
  const c = U[0] * V[0] + U[1] * V[1] + U[2] * V[2] + U[3] * V[3];
  const d = U[0] * V[1] - U[1] * V[0] + U[2] * V[3] - U[3] * V[2];
  return 8 * Math.PI * m * m * (u2 * v2 + c * c + d * d - a * a - b * b);
}
