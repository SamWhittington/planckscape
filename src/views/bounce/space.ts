/** What the picture needs to know of the bouncing star before a ray is drawn: kernel.ts has the equations. */
import type { Vec2, Vec3, Vec4 } from '../../kernel/types';
import { river } from './kernel';

/** α = 16 √3 π γ³ in Planck units, for the Barbero-Immirzi parameter γ = 0.2375. */
export const ALPHA = 16 * Math.sqrt(3) * Math.PI * 0.2375 ** 3;

export interface Space {
  a: number;
  /** The least radius of the star. */
  turn: number;
  /** The horizons, inner and outer, if there are any. */
  horizons: Vec2 | null;
  ends: Vec3;
  lags: Vec4[];
  /** How large the star is at the ends of the slider. */
  far: number;
}

/** Where f r⁴ = r⁴ - 2 r³ + a changes its sign between two radii. */
function root(a: number, lo: number, hi: number): number {
  const sign = Math.sign(lo ** 4 - 2 * lo ** 3 + a);
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2;
    if (Math.sign(m ** 4 - 2 * m ** 3 + a) === sign) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}
export const metric = (r: number, a: number) => 1 - 2 / r + a / r ** 4;
const slope = (r: number, a: number) => 2 / r ** 2 - (4 * a) / r ** 5;

/** The integral from 0 of a function on (0, 1), as a series of Chebyshev's polynomials of 2x - 1. */
function integral(f: (x: number) => number, terms: number): number[] {
  const n = 96;
  const at = Array.from({ length: n }, (_, i) => (Math.PI * (i + 0.5)) / n);
  const values = at.map((t) => f((1 + Math.cos(t)) / 2));
  const c = Array.from({ length: terms + 1 }, (_, k) =>
    values.reduce((s, v, i) => s + (2 / n) * v * Math.cos(k * at[i]), 0),
  );
  const sum = Array.from({ length: terms }, (_, k) => (k ? (c[k - 1] - c[k + 1]) / (4 * k) : 0));
  // It begins at 0.
  sum[0] = -sum.reduce((s, x, k) => s + (k % 2 ? -x : x), 0);
  return sum;
}

/** The space round a star of this mass (in Planck units); all lengths are in units of the mass. */
export function space(mass: number, alpha = ALPHA): Space {
  const a = alpha / mass ** 2;
  const turn = (a / 2) ** (1 / 3);
  // f r⁴ is least at 3/2.
  const horizons: Vec2 | null = a < 27 / 16 ? [root(a, turn, 1.5), root(a, 1.5, 2.5)] : null;
  const end = horizons ? horizons[0] : 9;
  const log = horizons ? 2 / Math.abs(slope(end, a)) : 0;
  const wide = end - turn;
  /** The slope of the difference of the two times, without its logarithm, by the root q of the share of the way. */
  const rate = (q: number): number => {
    const r = turn + wide * q * q;
    const v = river(1 / r, a);
    if (!horizons) return (4 * wide * q * v) / metric(r, a);
    // f without its zero at the inner horizon.
    const [low, high] = horizons;
    const rest = ((high - r) * (r * r + (low + high - 2) * r + a / (low * high))) / r ** 4;
    return (2 * q * ((2 * v) / rest - log)) / (1 - q * q);
  };
  const lags = integral(rate, 40).map((c): Vec4 => [c, 0, 0, 0]);
  return { a, turn, horizons, ends: [turn, end, log], lags, far: 2.4 * (horizons?.[1] ?? 2) };
}

/** The time that belongs to a place of the slider from -1 to 1: the star grows evenly to both sides. */
export const timeAt = (s: number, { a, turn, far }: Space): number =>
  (Math.sqrt(a) / 3) * Math.sinh(s * Math.acosh((far / turn) ** 1.5));
/** And back, for a radius of the star. */
export const placeOf = (r: number, { turn, far }: Space): number =>
  Math.acosh(Math.max(1, r / turn) ** 1.5) / Math.acosh((far / turn) ** 1.5);
