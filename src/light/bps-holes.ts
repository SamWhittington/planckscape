/** Holes in balance: where they may stand, how near light may come to them, and where it circles for ever. */
import type { Vec3, Vec4 } from '../kernel/types';
import { angle, centres, fate, field, home, pace, start, stride } from './bps';

/** A black hole: its place and its charges q₁, q₂, p₁, p₂. */
export interface Hole {
  at: Vec3;
  charges: Vec4;
}
/** What `trace` wants to know of a company of holes; their places and charges are then in `centres`. */
export interface Company {
  far: Vec4;
  count: number;
  /** The middle, and the distance from which on they act as one. */
  whole: Vec4;
  one: number;
  two: number;
  /** At rest: nothing drags light along. */
  still: boolean;
}

/** The pairing of two charges: twice the angular momentum that they have together. */
export const pairing = (a: Vec4, b: Vec4) => a[0] * b[2] + a[1] * b[3] - a[2] * b[0] - a[3] * b[1];
/** The area of a horizon divided by 4π; its entropy is π times as much. */
export const area = ([q1, q2, p1, p2]: Vec4) => q1 * p2 - q2 * p1;
export const REST: Vec4 = [1, 0, 0, 1];

/** Directions spread evenly over a sphere. */
const AROUND = Array.from({ length: 64 }, (_, i): Vec3 => {
  const z = 1 - (2 * i + 1) / 64;
  const s = Math.sqrt(1 - z * z);
  return [s * Math.cos(2.399963 * i), s * Math.sin(2.399963 * i), z];
});

/**
 * Whether light that runs across the direction to a hole turns towards it, everywhere on the sphere of radius r about
 * it. Where that holds on all smaller spheres too, light that comes nearer never leaves again.
 */
function always(at: Vec3, r: number, far: Vec4, count: number, still: boolean): boolean {
  return AROUND.every((n) => {
    const x: Vec3 = [at[0] + r * n[0], at[1] + r * n[1], at[2] + r * n[2]];
    const [[gx, gy, gz, F], [bx, by, bz]] = field(x, far, count, still);
    const pull = 1 + (r * (n[0] * gx + n[1] * gy + n[2] * gz)) / (F * F);
    return pull + (r * Math.hypot(bx, by, bz)) / F < -0.03;
  });
}

/** Sets the holes into the table of `light/bps.ts`. */
export function arrange(holes: readonly Hole[], far: Vec4): Company {
  const count = holes.length;
  const still = holes.every(({ charges: g }) => g[0] === g[3] && !g[1] && !g[2]) && far === REST;
  const [h1, h2, h3, h4] = far;
  const mass = holes.map(({ charges: g }) => (h1 * g[3] + h4 * g[0] - h2 * g[2] - h3 * g[1]) / 2);
  const M = mass.reduce((a, b) => a + b);
  const middle = [0, 1, 2].map((k) => holes.reduce((s, h, i) => s + mass[i] * h.at[k], 0) / M);
  const at = middle as unknown as Vec3;
  holes.forEach((h, i) => {
    centres[2 * i] = [...h.at, 0];
    centres[2 * i + 1] = h.charges;
  });
  const closest = holes.map((h) => {
    let r = 0.02 * Math.sqrt(area(h.charges));
    while (always(h.at, 1.06 * r, far, count, still)) r *= 1.06;
    return r;
  });
  closest.forEach((r, i) => (centres[2 * i] = [...holes[i].at, r]));
  const wide = Math.max(...holes.map((h) => Math.hypot(...h.at.map((x, k) => x - at[k]))));
  const total = holes[0].charges.map((_, k) => holes.reduce((s, h) => s + h.charges[k], 0));
  return {
    far,
    count,
    whole: [...at, Math.max(16 * M, 7 * wide)],
    one: 2 * M,
    two: area(total as unknown as Vec4),
    still,
  };
}

/** Two dyons with whole charges q₁, q₂, p₁, p₂; Im tau of their vacuum; and the length of a unit in the picture. */
export const DYONS: readonly [Vec4, Vec4] = [
  [3, 0, 0, 1],
  [3, 3, 3, 4],
];
export const DILATON = 0.5;
export const UNIT = 0.36;

/**
 * The bound state of two dyons in a vacuum with the axion t1 and the dilaton t2: the constants at infinity, the mass, and
 * the distance at which the holes stay (Denef, hep-th/0005049). It is negative or infinite where they do not hold.
 */
export function bound(a: Vec4, b: Vec4, t1: number, t2: number) {
  const s = Math.sqrt(t2);
  /** The central charge (q - tau p) / √t2 with q = q₁ + i q₂, p = p₁ + i p₂. */
  const Z = (g: Vec4) => [(g[0] - t1 * g[2] + t2 * g[3]) / s, (g[1] - t1 * g[3] - t2 * g[2]) / s];
  const [z, w] = [Z(a), Z(b)];
  const [re, im] = [z[0] + w[0], z[1] + w[1]];
  const size = Math.hypot(re, im);
  const p = [-im / size / s, re / size / s];
  const far: Vec4 = [t1 * p[0] + t2 * p[1], t1 * p[1] - t2 * p[0], p[0], p[1]];
  return { far, distance: (pairing(a, b) * size) / (z[0] * w[1] - z[1] * w[0]), mass: size / 2 };
}

/** The molecule along the line from one place to another: its length is not ours to choose. */
export function molecule(from: Vec3, to: Vec3, axion: number) {
  const { far, distance, mass } = bound(...DYONS, axion, DILATON);
  const way = [0, 1, 2].map((k) => to[k] - from[k]);
  const half = (UNIT * distance) / 2 / (Math.hypot(...way) || 1);
  const holes = DYONS.map((g, i) => ({
    at: way.map((x) => (i ? half : -half) * x) as unknown as Vec3,
    charges: g.map((x) => UNIT * x) as unknown as Vec4,
  }));
  return { holes, far, distance, mass };
}

/** Between two holes at rest: where light circles for ever, and how much of all light a place there keeps. */
export interface Cage {
  /** The ring: its radius, and its distance from the first hole along the axis. */
  ring: readonly [number, number];
  /** The angular momentum of light of energy 1 on the ring, and the least with which light cannot leave. */
  most: number;
  least: number;
  /** Radii and heights between which the cage lies; on a grid, the share of all directions in which light stays, over its most. */
  box: readonly [number, number, number, number];
  share: number[][];
}

const GRID = 48;

/**
 * Light with the angular momentum L about the axis moves where h = ρU² ≥ |L|. Around a maximum of h it is caught,
 * unless L is so small that a pass leads out of the region (Dolan and Shipley, 1605.07193).
 */
export function cage(a: number, b: number, d: number): Cage | null {
  const h = (rho: number, z: number) =>
    rho * (1 + a / Math.sqrt(rho * rho + z * z) + b / Math.sqrt(rho * rho + (z - d) ** 2)) ** 2;
  const R = a + b;
  /** The least radius at which h is greatest among its neighbours at the same height, if there is one. */
  const crest = (z: number) => {
    let r = 0.5 * Math.min(z, d - z);
    while (r < R && h(1.02 * r, z) > h(r, z)) r *= 1.02;
    if (r >= R) return NaN;
    for (let i = 0; i < 6; i++) {
      const e = 1e-4 * r;
      const [out, back] = [h(r + e, z), h(r - e, z)];
      r -= (e * (out - back)) / 2 / (out + back - 2 * h(r, z));
    }
    return r;
  };
  // Along this ridge from hole to hole h falls, may rise to a maximum, the ring, and falls again.
  const ridge = Array.from({ length: 99 }, (_, k) =>
    h(crest(((k + 1) * d) / 100), ((k + 1) * d) / 100),
  );
  const k = ridge.findIndex((x, i) => i > 0 && x > ridge[i - 1] && x >= ridge[i + 1]);
  if (k < 0) return null;
  let z0 = ((k + 1) * d) / 100;
  for (let step = d / 100; step > 1e-9 * d; step /= 2)
    z0 = [z0, z0 - step, z0 + step].reduce((p, q) => (h(crest(q), q) > h(crest(p), p) ? q : p));
  const r0 = crest(z0);
  const most = h(r0, z0);
  // The pass: along a line from the ring h falls and rises again; the highest of these lowest points leads out.
  const lowest = (angle: number) => {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    let low = most;
    for (let t = 0.003 * R; ; t += 0.003 * R) {
      const [r, z] = [r0 + t * c, z0 + t * s];
      const now = r > 0 && z > 0 && z < d ? h(r, z) : -1;
      if (now < 0) return 0;
      if (now > low) return low;
      low = now;
    }
  };
  const turns = Array.from({ length: 180 }, (_, i) => (i * Math.PI) / 90);
  let [least, best] = [0, 0];
  const attempt = (angle: number) => {
    const low = lowest(angle);
    if (low > least) [least, best] = [low, angle];
  };
  turns.forEach(attempt);
  for (let step = Math.PI / 180; step > 1e-5; step /= 2)
    [best - step, best + step].forEach(attempt);
  const reach = (angle: number) => {
    let [lo, hi] = [0, 0];
    const v = (t: number) => h(r0 + t * Math.cos(angle), z0 + t * Math.sin(angle));
    while (hi < R && v(hi) > least) [lo, hi] = [hi, hi + 0.003 * R];
    for (let i = 0; i < 12; i++) {
      const m = (lo + hi) / 2;
      if (v(m) > least) lo = m;
      else hi = m;
    }
    return lo;
  };
  const wide = turns.map(reach);
  const rim = wide.map((t, i) => [r0 + t * Math.cos(turns[i]), z0 + t * Math.sin(turns[i])]);
  const [rs, zs] = [rim.map(([r]) => r), rim.map(([, z]) => z)];
  const box = [Math.min(...rs), Math.max(...rs), Math.min(...zs), Math.max(...zs)] as const;
  const share = Array.from({ length: GRID * GRID }, (_, i) => {
    const r = box[0] + ((box[1] - box[0]) * (i % GRID)) / (GRID - 1);
    const z = box[2] + ((box[3] - box[2]) * Math.floor(i / GRID)) / (GRID - 1);
    const angle = (Math.atan2(z - z0, r - r0) * 90) / Math.PI + 180;
    const [k, f] = [Math.floor(angle), angle % 1];
    const edge = wide[k % 180] * (1 - f) + wide[(k + 1) % 180] * f;
    return [
      Math.hypot(r - r0, z - z0) <= edge
        ? Math.max(0, 1 - least / h(r, z)) / (1 - least / most)
        : 0,
    ];
  });
  return { ring: [r0, z0], most, least, box, share };
}

/** The way of the light that is seen from a place in a direction: its places, how many turns it made, and its `fate`. */
export function way(c: Company, eye: Vec3, look: Vec3) {
  let r = start(eye, look, c.far, c.count, c.still);
  const places: Vec3[] = [r[0]];
  let turned = 0;
  let end = 0;
  for (let i = 0; i < 4000 && !end; i++) {
    const next = stride(r, pace(r) / 5, c.far, c.count, c.still);
    turned += angle(r[1], next[1]);
    r = next;
    places.push(r[0]);
    end = fate(r, c.whole);
  }
  if (end > 0) turned += angle(r[1], home(r[0], r[1], c.far, c.count, c.whole, c.one, c.two));
  return { places, turned: turned / (2 * Math.PI), end };
}
