/**
 * Gibbons-Hawking space ds² = (dτ + ω)²/V + V dx², V = ε + Σ 1/|x − xᵢ|, with τ of period 4π. Over the
 * straight line between two centres the circles of τ make a sphere; this is its true shape.
 */
import type { Vec3 } from '../../kernel/types';

export interface Bubble {
  /** Between its centres, in x. */
  distance: number;
  /** From pole to pole: straight through flat space where it is embedded, and along the sphere. */
  height: number;
  length: number;
  /** Its greatest radius. */
  widest: number;
  /** KNOTS + 1 places from pole to pole, at the heights ½(1 − cos(πk/KNOTS)) of the whole. */
  knots: Knot[];
}
export interface Knot {
  /** Height above the first pole, and distance in x from the first centre. */
  z: number;
  l: number;
  /** The square of the radius, how it changes with z, and its value half way to the next knot. */
  square: number;
  slope: number;
  middle: number;
  /** Gauss curvature. */
  curvature: number;
}
export const KNOTS = 48;
const STEPS = 480;
/** Gauss and Legendre's four places in an interval of length 1, and their weights. */
const PLACES = [0.0694318442029737, 0.3300094782075719, 0.6699905217924281, 0.9305681557970263];
const WEIGHTS = [0.1739274225687269, 0.3260725774312731, 0.3260725774312731, 0.1739274225687269];

/** What V owes to all but the two ends, with its first two derivatives along the line. */
type Rest = (l: number) => Vec3;

/** The sphere over the line from one centre to another, or nothing where they are the same. */
export function bubble(
  a: Vec3,
  b: Vec3,
  others: readonly Vec3[],
  constant: number,
): Bubble | undefined {
  const line = b.map((x, k) => x - a[k]);
  const d = Math.hypot(...line);
  if (d < 1e-9) return undefined;
  // Each other centre by its place along the line and its distance from it.
  const near = others.map((c) => {
    const e = c.map((x, k) => x - a[k]);
    const at = e.reduce((s, x, k) => s + (x * line[k]) / d, 0);
    return [at, Math.max(1e-6 * d, Math.sqrt(Math.max(0, Math.hypot(...e) ** 2 - at * at)))];
  });
  const rest: Rest = (l) => {
    const sum: [number, number, number] = [constant, 0, 0];
    for (const [at, off] of near) {
      const [x, r] = [l - at, Math.hypot(l - at, off)];
      sum[0] += 1 / r;
      sum[1] -= x / r ** 3;
      sum[2] += (3 * x * x - r * r) / r ** 5;
    }
    return sum;
  };
  // With l = d sin²(u/2) all is smooth in u, the poles too.
  const step = Math.PI / STEPS;
  const over = (u: number, wide: number, f: (l: number) => number) =>
    wide * PLACES.reduce((s, p, i) => s + WEIGHTS[i] * f(d * Math.sin((u + wide * p) / 2) ** 2), 0);
  const rise = (l: number) => shape(d, l, rest).rise;
  const heights = [0];
  let length = 0;
  for (let i = 0; i < STEPS; i++) {
    heights.push(heights[i] + over(i * step, step, rise));
    length += over(i * step, step, (l) => shape(d, l, rest).stretch);
  }
  const height = heights[STEPS];
  let i = 0;
  /** The place at the height z, by Newton's method; asked for from below upwards. */
  const at = (z: number) => {
    while (i < STEPS - 1 && heights[i + 1] < z) i++;
    let u = ((z - heights[i]) / (heights[i + 1] - heights[i])) * step;
    if (z > 0 && z < height)
      for (let k = 0; k < 3; k++)
        u +=
          (z - heights[i] - over(i * step, u, rise)) / rise(d * Math.sin((i * step + u) / 2) ** 2);
    const l = d * Math.sin((i * step + u) / 2) ** 2;
    return { l, ...shape(d, l, rest) };
  };
  const level = (k: number) => (height * (1 - Math.cos((Math.PI * k) / KNOTS))) / 2;
  const knots = Array.from({ length: KNOTS + 1 }, (_, k): Knot => {
    const { l, square, slope, curvature } = at(level(k));
    const middle = k < KNOTS ? at((level(k) + level(k + 1)) / 2).square : 0;
    return { z: level(k), l, square, slope, middle, curvature };
  });
  const widest = Math.sqrt(Math.max(...knots.flatMap((k) => [k.square, k.middle])));
  return { distance: d, height, length, widest, knots };
}

/**
 * The sphere at one place: with g = 1/V its radius is 2√g, and g′ is how fast the radius grows along
 * it. Near the poles V has no bound, so the ends are taken out: V = W + d/q with q = l(d − l), and every
 * difference is written out.
 */
function shape(d: number, l: number, rest: Rest) {
  const [W, W1, W2] = rest(l);
  const q = l * (d - l);
  const p = d - 2 * l;
  const N = d + q * W;
  const both = 2 * d * q * W + (q * W) ** 2;
  // (1 − g′)N² and (1 + g′)N²: neither is ever negative.
  const less = Math.max(0, 2 * l * d + both + q * q * W1);
  const more = Math.max(0, 2 * (d - l) * d + both - q * q * W1);
  const top = p * d - q * q * W1;
  const second = ((-2 * d - 2 * q * p * W1 - q * q * W2) * N - 2 * top * (p * W + q * W1)) / N ** 3;
  const steep = Math.sqrt(less * more);
  return {
    square: (4 * q) / N,
    // At a pole the ratio has a limit, which is found just beside it: 2/√K, or 0 where the other end of
    // another bubble has shrunk away and leaves a cone.
    slope: steep > 0 ? (4 * top * Math.sqrt(q / N)) / steep : Math.sign(p) * poleSlope(d, l, rest),
    curvature: -second / 2,
    /** dz/du and ds/du. */
    rise: (steep / N ** 2) * Math.sqrt(N),
    stretch: Math.sqrt(N),
  };
}
const poleSlope = (d: number, l: number, rest: Rest): number =>
  Math.abs(shape(d, l < d / 2 ? 1e-5 * d : (1 - 1e-5) * d, rest).slope);

/** The area of the surface of revolution that is drawn, from its outline alone. */
export function area({ knots }: Bubble): number {
  const fine = 40;
  let sum = 0;
  for (let k = 0; k < KNOTS; k++) {
    const [{ z, square: p, middle: m }, { z: next, square: q }] = [knots[k], knots[k + 1]];
    for (let i = 0; i < fine; i++) {
      // The parabola through three values of r², and its slope: the area is 2π ∫ √(r² + (r r′)²) dz.
      const f = (i + 0.5) / fine;
      const square = p * (1 - f) * (1 - 2 * f) + 4 * m * f * (1 - f) + q * f * (2 * f - 1);
      const slope = (p * (4 * f - 3) + 4 * m * (1 - 2 * f) + q * (4 * f - 1)) / (next - z);
      sum += (2 * Math.PI * Math.sqrt(square + (slope / 2) ** 2) * (next - z)) / fine;
    }
  }
  return sum;
}

/** The most beads there can be, and how far out each coordinate may go. */
export const MOST = 6;
export const REACH = 3;

/** Places from their numbers, one after the other. */
export const places = (list: readonly number[]): Vec3[] =>
  Array.from({ length: Math.floor(list.length / 3) }, (_, i) => [
    list[3 * i],
    list[3 * i + 1],
    list[3 * i + 2],
  ]);

/** The same centres with those that lie in one place next to each other in the chain. */
export function gathered(centres: readonly Vec3[]): Vec3[] {
  const out: Vec3[] = [];
  for (const c of centres) {
    const same = out.findLastIndex((x) => x.every((y, k) => y === c[k]));
    out.splice(same < 0 ? out.length : same + 1, 0, c);
  }
  return out;
}

/** The spheres that are drawn: along the chain of centres, or over every pair. */
export const pairs = (n: number, every: boolean): [number, number][] =>
  Array.from({ length: n }, (_, i) => i).flatMap((i) =>
    Array.from({ length: every ? n - 1 - i : Math.min(1, n - 1 - i) }, (_, k): [number, number] => [
      i,
      i + 1 + k,
    ]),
  );

/** How many centres lie in each place, in the order of the chain. */
export function clusters(centres: readonly Vec3[]): number[] {
  const seen: { at: Vec3; count: number }[] = [];
  for (const c of centres) {
    const same = seen.find(({ at }) => at.every((x, k) => x === c[k]));
    if (same) same.count++;
    else seen.push({ at: c, count: 1 });
  }
  return seen.map((s) => s.count);
}

/** The gauge algebra of M-theory on this space: with ε = 0 a common factor u(1) is missing. */
export function algebra(centres: readonly Vec3[], constant: number): string {
  const places = clusters(centres);
  const single = places.length - (constant > 0 ? 0 : 1);
  const parts = places.filter((k) => k > 1).map((k) => `su(${k})`);
  if (single) parts.push(single > 1 ? `u(1)${'⁰¹²³⁴⁵⁶'[single]}` : 'u(1)');
  return parts.join(' ⊕ ');
}
