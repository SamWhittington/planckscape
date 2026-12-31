/**
 * A ball of dust that collapses and bounces, and the space around it: the quantum Oppenheimer-Snyder model
 * (Lewandowski, Ma, Yang and Zhang 2210.02253). Outside, ds² = -f dt² + dr²/f + r² dΩ² with
 * f = 1 - 2/r + a/r⁴, in units of the mass M; a = α/M² in Planck units. Inside, space is flat and grows and
 * shrinks as a whole. G = c = ħ = 1.
 *
 * Space falls like a river: in the time τ of dust that falls from rest far away, space is flat at each
 * moment and flows with the speed ∓√(1 - f). There is one such chart for the way in and one for the way
 * out. They share the region inside the inner horizon, and there dτ(in) - dτ(out) = 2√(1 - f)/f dr.
 */
import { zero } from '../../maths/hermite';
import { table, type Int, type Vec3, type Vec4 } from '../../kernel/types';

/** The speed of the river at 1/r. Its surface is where the star turns, and the speed there is 0. */
export function river(w: number, a: number): number {
  return Math.sqrt(Math.max(0, 2 * w - a * w * w * w * w));
}
/** The radius of what turned, or will turn, at the time 0: of the star itself, and of all dust that falls with it. */
export function radius(time: number, a: number): number {
  return Math.pow(a / 2 + 4.5 * time * time, 1 / 3);
}
/** How long the way from the turning point to the radius r takes. */
export function falling(r: number, a: number): number {
  return Math.sqrt(Math.max(0, (2 * r * r * r - a) / 9));
}

/**
 * The difference of the two times, τ(in) - τ(out), as a function of the radius. `lags` holds its smooth part
 * as a series of Chebyshev's polynomials of the root of the share of the way from the star's least
 * radius to the end. `ends` is that least radius, the end, and what stands before the logarithm that is
 * left over at a horizon.
 */
export const lags = table(40);

export function lag(r: number, ends: Vec3): number {
  const share = Math.min(0.9999999, Math.max(0, (r - ends[0]) / (ends[1] - ends[0])));
  const x = 2 * Math.sqrt(share) - 1;
  // Clenshaw's sum.
  let b = 0;
  let c = 0;
  for (let i = 39; i > 0; i--) {
    const d = 2 * x * b - c + lags[i][0];
    c = b;
    b = d;
  }
  return x * b - c + lags[0][0] - ends[2] * Math.log(1 - share);
}

/** The time at which light left a place in the star, if it came the way `far` (in units of the star's radius) until `time`. */
export function earlier(time: number, far: number, a: number, steps: Int): number {
  let t = time;
  const h = far / steps;
  for (let i = 0; i < steps; i++) {
    const k = radius(t, a);
    const m = radius(t - (h / 2) * k, a);
    const n = radius(t - (h / 2) * m, a);
    t -= (h / 6) * (k + 2 * m + 2 * n + radius(t - h * n, a));
  }
  return t;
}

/** How light bends: the second rate of 1/r, along a parameter in which the azimuth changes by L. */
export function pull(w: number, L: number, a: number): number {
  const w2 = w * w;
  return L * L * (3 * w2 - w - 3 * a * w2 * w2 * w);
}
/** The energy of light as the dust sees it that falls (`rising` false) or rises (true) there; p is the rate of 1/r. */
export function met(
  w: number,
  p: number,
  E: number,
  L: number,
  a: number,
  rising: boolean,
): number {
  const v = rising ? river(w, a) : -river(w, a);
  const x = v * p;
  if (x > 0) return (E * E + v * v * L * L * w * w) / (E + x);
  return (E - x) / (1 - v * v);
}

/**
 * Light that somebody on the surface of the star sees at `time` in a direction whose cosine with the outward
 * one is c > 0, followed back to its source. The answer: the angle between the source and the observer as
 * seen from the middle, the energy with which it left if it arrives with 1, the radius of the star where
 * it left it, and the kind of source: 0 nothing that this model knows, 1 the sky on this side, 2 that on
 * the other side, 3 the star itself.
 */
export function source(
  c: number,
  time: number,
  a: number,
  ends: Vec3,
  holes: boolean,
  steps: Int,
): Vec4 {
  const start = radius(time, a);
  const after = time > 0;
  let w = 1 / start;
  let p = (after ? river(w, a) : -river(w, a)) - c;
  const E = after ? 1 - river(w, a) * c : 1 + river(w, a) * c;
  const L = start * Math.sqrt(Math.max(0, 1 - c * c));
  if (E <= 0) return [0, E, 0, 0];
  let rising = after;
  let clock = time;
  let turn = 0;
  let missed = 1e9;
  for (let i = 0; i < steps; i++) {
    // Light that turns back does so inside the inner horizon, or outside the outer one: nowhere between.
    const inside = !holes || w > 2 / 3;
    if (rising && inside && p <= 1e-4 * L) {
      rising = false;
      clock += lag(1 / w, ends);
    }
    const w2 = w * w;
    let h = 0.14 / Math.sqrt(E * E + L * L * (1 + 6 * w + 15 * a * w2 * w2));
    // Runge and Kutta, for an equation of the second order.
    const k1 = pull(w, L, a);
    // Light that is slow at the horizon spends its time there.
    if (after) h = Math.min(h, (0.5 * (E + Math.abs(p))) / Math.abs(k1));
    // The time is changed at the turning point itself.
    if (rising && inside && p + h * k1 < 0) h = -p / k1;
    const wm = w + (h / 2) * p + ((h * h) / 8) * k1;
    const k2 = pull(wm, L, a);
    const k3 = pull(w + h * p + ((h * h) / 2) * k2, L, a);
    const w1 = w + h * p + ((h * h) / 6) * (k1 + 2 * k2);
    const p1 = p + (h / 6) * (k1 + 4 * k2 + k3);
    if (w1 <= 0) {
      return [turn + L * h * zero(h, w, w1, p, p1), E, 0, rising && holes ? 2 : 1];
    }
    // The clock of the dust that light passes, by Simpson's rule.
    const pm = p + (h / 24) * (5 * k1 + 8 * k2 - k3);
    clock -=
      (h / 6) *
      (met(w, p, E, L, a, rising) / w2 +
        (4 * met(wm, pm, E, L, a, rising)) / (wm * wm) +
        met(w1, p1, E, L, a, rising) / (w1 * w1));
    // Has it met the star, which came in before? By how much time it has missed it tells where. Light that
    // is on its way out at 6 is ahead of the star for good.
    const r = 1 / w1;
    if (after && w1 > 0.15 && (!rising || r < ends[1])) {
      const miss = (rising ? clock + lag(r, ends) : clock) + falling(r, a);
      if (r <= ends[0] || miss < 0) {
        const t = missed < 1e8 ? missed / (missed - Math.min(miss, -1e-9)) : 1;
        const there = w + t * (w1 - w);
        return [turn + t * L * h, met(there, p + t * (p1 - p), E, L, a, false), 1 / there, 3];
      }
      missed = miss;
    }
    turn += L * h;
    w = w1;
    p = p1;
  }
  return [turn, E, 0, 0];
}
