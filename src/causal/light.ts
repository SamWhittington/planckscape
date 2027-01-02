/**
 * Light in spaces that do not change: −f dt² + dr²/f + s² dΩ² with s² = r² + throat². In all of them
 *
 *     f = 1 − 2M s²/(s³ + g) + q/s² + A/s⁴ − growth s²
 *
 * with the law (M, g, q, A): q is the charge squared, g makes a smooth core, A is the effect of loops, and
 * growth is Λ/3. Along a ray only f/s² counts: r″ = −½ ℓ² (f/s²)′, which is finite at every horizon. So one
 * equation carries a ray through all of them, from universe to universe.
 */
import type { Int, Vec4 } from '../kernel/types';

/**
 * Where a ray came from: its fate (0 not known, 1 a singularity, 2 the sky, 3 the sky at r = −∞), the angle that it
 * swept, and the tile of the diagram that it came from; then the radii at which it passed the plane of the gas while
 * it was in the tile (0, 0), and 0 where it did not; then the angles at which it passed the
 * first four horizons, or −1.
 */
export type Origin = readonly [Vec4, Vec4, Vec4];

/** The radius of the sphere at r. */
export function around(r: number, throat: number): number {
  return throat > 0 ? Math.sqrt(r * r + throat * throat) : Math.abs(r);
}

/** f at a sphere of radius s. */
export function lapse(s: number, law: Vec4, growth: number): number {
  const s2 = s * s;
  const mass = (2 * law[0] * s2) / (s2 * s + law[1]);
  return 1 - mass + law[2] / s2 + law[3] / (s2 * s2) - growth * s2;
}

/** Its slope df/ds. */
export function steepness(s: number, law: Vec4, growth: number): number {
  const s2 = s * s;
  const c = s2 * s + law[1];
  const mass = (-2 * law[0] * s * (2 * c - 3 * s2 * s)) / (c * c);
  return mass - (2 * law[2]) / (s2 * s) - (4 * law[3]) / (s2 * s2 * s) - 2 * growth * s;
}

/** The slope of f/s² in r: all that bends light. Growth drops out. */
export function bend(r: number, law: Vec4, throat: number): number {
  const s = around(r, throat);
  const s2 = s * s;
  const s3 = s2 * s;
  const c = s3 + law[1];
  const mass = (6 * law[0] * s2) / (c * c);
  const slope = mass - (2 + (4 * law[2]) / s2 + (6 * law[3]) / (s2 * s2)) / s3;
  return throat > 0 ? (slope * r) / s : slope;
}

/** Whether a horizon lies between two radii, as a number. */
export function between(h: number, a: number, b: number): Int {
  return (h - a) * (h - b) < 0 ? 1 : 0;
}
/** How many of them do. */
export function crossed(a: number, b: number, horizons: Vec4): Int {
  return (
    between(horizons[0], a, b) +
    between(horizons[1], a, b) +
    between(horizons[2], a, b) +
    between(horizons[3], a, b)
  );
}

/** Between a and b, which it leaves and reaches with these slopes, the cubic at a share t of the way. */
export function bow(a: number, da: number, b: number, db: number, t: number): number {
  const u = 1 - t;
  return u * u * ((1 + 2 * t) * a + t * da) + t * t * ((1 + 2 * u) * b - u * db);
}
/** At which share of a step from a to b the horizon between them is passed. */
export function gate(a: number, da: number, b: number, db: number, horizons: Vec4): number {
  const x = between(horizons[0], a, b) * horizons[0];
  const y = between(horizons[1], a, b) * horizons[1];
  const z = between(horizons[2], a, b) * horizons[2];
  const w = between(horizons[3], a, b) * horizons[3];
  const at = x + y + z + w;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 16; i++) {
    const middle = (low + high) / 2;
    if (bow(a, da, b, db, middle) > at === b > a) high = middle;
    else low = middle;
  }
  return (low + high) / 2;
}

/**
 * Follows light back to where it came from. It is at r, which changes at this rate backwards in time; E and l are
 * its energy and angular momentum. The tile (a, b) is where the eye is. `middle` tells what r = 0 is: 0 a singularity,
 * 1 a centre like any other place, 2 a throat or a ring to go through. Beyond `far` rays are straight enough.
 * `cut` is the angle at which the ray first meets the plane of the gas; `fine` divides the usual step.
 */
export function follow(
  start: number,
  rate: number,
  E: number,
  l: number,
  law: Vec4,
  growth: number,
  throat: number,
  horizons: Vec4,
  middle: Int,
  size: number,
  far: number,
  left: Int,
  right: Int,
  cut: number,
  fine: number,
  steps: Int,
): Origin {
  const pull = -0.5 * l * l;
  let r = start;
  let p = rate;
  let angle = 0;
  let a = left;
  let b = right;
  let next = cut;
  let radii: Vec4 = [0, 0, 0, 0];
  let gates: Vec4 = [-1, -1, -1, -1];
  for (let i = 0; i < steps; i++) {
    const s = around(r, throat);
    const turn = (0.11 * s * s) / Math.max(l, 1e-9);
    const h = Math.min(turn, (0.13 * s + 1e-4 * size) / Math.max(Math.abs(p), 1e-9)) / fine;
    // Runge and Kutta, for (r, p) and the angle, whose rate is l/s².
    const k1 = pull * bend(r, law, throat);
    const r2 = r + (h / 2) * p;
    const p2 = p + (h / 2) * k1;
    const k2 = pull * bend(r2, law, throat);
    const r3 = r + (h / 2) * p2;
    const p3 = p + (h / 2) * k2;
    const k3 = pull * bend(r3, law, throat);
    const r4 = r + h * p3;
    const p4 = p + h * k3;
    const k4 = pull * bend(r4, law, throat);
    const s2 = around(r2, throat);
    const s3 = around(r3, throat);
    const s4 = around(r4, throat);
    const was = r;
    const old = angle;
    const before = p;
    r += (h / 6) * (p + 2 * p2 + 2 * p3 + p4);
    p += (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
    angle += ((l * h) / 6) * (1 / (s * s) + 2 / (s2 * s2) + 2 / (s3 * s3) + 1 / (s4 * s4));
    if (angle > next) {
      const at = was + ((r - was) * (next - old)) / (angle - old);
      const here = a === 0 && b === 0 ? at : 0;
      if (radii[0] === 0) radii = [here, radii[1], radii[2], radii[3]];
      else if (radii[1] === 0) radii = [radii[0], here, radii[2], radii[3]];
      else if (radii[2] === 0) radii = [radii[0], radii[1], here, radii[3]];
      else if (radii[3] === 0) radii = [radii[0], radii[1], radii[2], here];
      next += Math.PI;
    }
    // Backwards in time a ray leaves a tile on one side or on the other.
    const n = crossed(was, r, horizons);
    if (r > was === E > 0) a -= n;
    else b -= n;
    if (n > 0) {
      const end = around(r, throat);
      const share = gate(was, before * h, r, p * h, horizons);
      const there = bow(old, (l * h) / (s * s), angle, (l * h) / (end * end), share);
      if (gates[0] < 0) gates = [there, -1, -1, -1];
      else if (gates[1] < 0) gates = [gates[0], there, -1, -1];
      else if (gates[2] < 0) gates = [gates[0], gates[1], there, -1];
      else if (gates[3] < 0) gates = [gates[0], gates[1], gates[2], there];
    }
    // Nothing turns where r is time: a ray that seems to has been behind the horizon and back within the step.
    if (before * p < 0 && n === 0 && lapse(around(r, throat), law, growth) < 0) {
      a -= 1;
      b -= 1;
      if (gates[0] < 0) gates = [angle, angle, -1, -1];
    }
    // Light with hardly any energy is thrown to and fro between two horizons, and comes from ever earlier worlds.
    if (Math.abs(a - left) + Math.abs(b - right) > 8) break;
    if (middle === 1 && r < 0) {
      r = -r;
      p = -p;
      angle += Math.PI;
    }
    if (middle === 0 && r < 0.004 * size) return [[1, angle, a, b], radii, gates];
    if (Math.abs(r) > far && r * p > 0)
      return [[r > 0 ? 2 : 3, angle + Math.atan2(l, Math.abs(r * p)), a, b], radii, gates];
  }
  return [[0, angle, a, b], radii, gates];
}

/** The number of the world whose sky belongs to a tile: 0 is ours, and neighbours have other numbers. */
export function worldAt(a: Int, b: Int, other: boolean): Int {
  if (a === 0 && b === 0 && !other) return 0;
  const more: Int = other ? 5 : 0;
  // The remainder of a negative number differs between languages: 7000 is a multiple of 7.
  const k: Int = (3 * a + 2 * b + more + 7000) % 7;
  return k === 0 ? 6 : k;
}
