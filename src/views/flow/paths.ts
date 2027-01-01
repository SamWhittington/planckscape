import type { Vec2 } from '../../kernel/types';
import { follow } from '../../maths/ode';
import { first, flow, second } from './kernel';

/** A way to cut off what fluctuates more slowly than the scale k, and the matter: numbers of fields without mass. */
export interface Model {
  kind: number;
  scalars: number;
  /** Dirac fermions. */
  fermions: number;
  vectors: number;
}
/** What the matter adds to A₁ and B₁: 16π times the coefficients of 0805.2909, section 3, for a cutoff of type II. */
export const matter = ({ scalars: s, fermions: f, vectors: v }: Model): Vec2 => [
  (s - 4 * f + 2 * v) / (2 * Math.PI),
  (s + 2 * f - 4 * v) / (6 * Math.PI),
];
/** The cosmological constant times Newton's, as both are measured today. */
export const OURS = 2.89e-122;
const PLANCK = 1.616255e-35;
/** Beyond this nothing is drawn or told. */
const FAR = 200;

/** (dl/dt, dg/dt) in a unit, and how far the place is from where the flow breaks down. */
export function rate(model: Model, [l, g]: Vec2, unit = 1): [number, number, number] {
  const [dl, dg, whole] = flow(l, g, unit, model.kind, ...matter(model));
  return [dl / whole, dg / whole, whole];
}
/** Whether the flow still holds at a place. */
export const holds = (model: Model, [l, g]: Vec2, unit = 1): boolean =>
  (model.kind === 3 || unit * l < 0.4995) && flow(l, g, unit, model.kind, 0, 0)[2] > 2e-3;

export interface Fixed {
  at: Vec2;
  /** The critical exponents: re ± i im, or two real numbers re ± im. */
  re: number;
  im: number;
  turns: boolean;
}
/** The fixed point with gravity: η = −2 there, and so g = −2/(B₁ + 2B₂), and l is the root of one equation. */
export function fixedPoint(model: Model): Fixed | null {
  const [bosons, fields] = matter(model);
  const strength = (l: number) => {
    const B = second(l, model.kind);
    return -2 / (B[0] + fields + 2 * B[1]);
  };
  const miss = (l: number) => {
    const A = first(l, model.kind);
    return 8 * l - strength(l) * (A[0] + bosons + 2 * A[1]);
  };
  // From small cosmological constants outwards: the one that is connected to the theory without gravity.
  const top = model.kind === 3 ? 2 : 0.499;
  for (let a = top, b; a > -40; a = b) {
    b = a - 0.002 * (1 + 4 * Math.max(0, -a));
    if (strength(a) > 0 && strength(b) > 0 && miss(a) > 0 !== miss(b) > 0) {
      let [low, high] = [b, a];
      const sign = Math.sign(miss(low));
      for (let k = 0; k < 80; k++) {
        const middle = (low + high) / 2;
        if (Math.sign(miss(middle)) === sign) low = middle;
        else high = middle;
      }
      const at: Vec2 = [low, strength(low)];
      if (!holds(model, at)) continue;
      const h = 1e-5;
      const [p, q, r, s] = [
        rate(model, [at[0] + h, at[1]]),
        rate(model, [at[0] - h, at[1]]),
        rate(model, [at[0], at[1] + h]),
        rate(model, [at[0], at[1] - h]),
      ];
      const M = [p[0] - q[0], r[0] - s[0], p[1] - q[1], r[1] - s[1]].map((x) => x / (2 * h));
      const [half, det] = [(M[0] + M[3]) / 2, M[0] * M[3] - M[1] * M[2]];
      const root = half * half - det;
      return { at, re: -half, im: Math.sqrt(Math.abs(root)), turns: root < 0 };
    }
  }
  return null;
}

/** A theory on its way: t = ln k, and its place. */
export type Track = (readonly [t: number, l: number, g: number])[];
/** A theory followed to other scales, in a unit, until it leaves what `inside` allows or the flow breaks down. */
export function track(
  model: Model,
  from: Vec2,
  to: number,
  unit = 1,
  inside: (at: Vec2) => boolean = () => true,
): Track {
  const out: Track = [[0, ...from]];
  if (!holds(model, from, unit)) return out;
  const f = (_: number, [l, g]: readonly number[]) => {
    const [dl, dg, whole] = rate(model, [l, g], unit);
    return whole > 1e-4 ? [dl, dg] : [0, 0];
  };
  follow(f, 0, [...from], to, { tolerance: 1e-9, step: 0.01, most: 0.06 }, (t, [l, g]) => {
    if (!holds(model, [l, g], unit)) return true;
    out.push([t, l, g]);
    const [dl, dg] = rate(model, [l, g], unit);
    const size = Math.hypot(l, g);
    // It has come to the fixed point, or gone so far that nothing here holds.
    return !inside([l, g]) || unit * size > FAR || Math.hypot(dl, dg) < 1e-5 * size;
  });
  return out;
}

/** Close to no gravity l = c/g + a g: both parts of this law, where c = ΛG is what classical physics measures. */
export const slant = (model: Model): number => (1 / Math.PI + matter(model)[0]) / 8;
export const classical = (model: Model, [l, g]: Vec2): number => (l - slant(model) * g) * g;

/** The one theory that runs from the fixed point to no gravity without a cosmological constant. */
export function separatrix(model: Model): Track {
  const g = 1e-3;
  return track(model, [slant(model) * g, g], 14);
}
/** Where the line of our universe turns: g and l there, and the length 1/k in metres. Nowhere if it does not. */
export function turning(model: Model): { at: Vec2; length: number } | null {
  const a = slant(model);
  if (a <= 0) return null;
  const g = Math.sqrt(OURS / a);
  return { at: [2 * a * g, g], length: PLANCK / Math.sqrt(g) };
}
