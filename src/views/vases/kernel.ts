/**
 * Surfaces on which outgoing light neither spreads nor shrinks (marginally outer trapped surfaces),
 * round about an axis: each is drawn by a curve in the half plane (P, Z) that obeys an equation like
 * that of a geodesic (Booth, Hennigar and Mondal 2005.05350; with Pook-Kolb 2104.11343). G = c = 1.
 */
import { follow } from '../../maths/ode';

export interface Hole {
  z: number;
  m: number;
}
/**
 * Where the curve lives: `falling`, the flat space of observers who fall into one hole
 * (Painlevé-Gullstrand), or `resting`, holes at a moment of rest (Brill-Lindquist).
 */
export interface Space {
  kind: 'falling' | 'resting';
  holes: readonly Hole[];
}

/** psi, whose fourth power stretches areas in the space of resting holes. */
const stretch = ({ kind, holes }: Space, P: number, Z: number): number =>
  kind === 'falling' ? 1 : 1 + holes.reduce((s, h) => s + h.m / (2 * Math.hypot(P, Z - h.z)), 0);

/** How the curve turns, without the part -sin(angle)/P that comes from going round the axis. */
export function bend(space: Space, P: number, Z: number, angle: number): number {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  if (space.kind === 'falling') {
    const { m } = space.holes[0];
    const r = Math.hypot(P, Z);
    const radial = (P * c + Z * s) / r;
    return (-Math.sqrt(2 * m) / (2 * r ** 1.5)) * (4 - 3 * radial * radial);
  }
  let [dp, dz] = [0, 0];
  for (const h of space.holes) {
    const r3 = Math.hypot(P, Z - h.z) ** 3;
    dp -= (h.m * P) / (2 * r3);
    dz -= (h.m * (Z - h.z)) / (2 * r3);
  }
  return (4 * (c * dz - s * dp)) / stretch(space, P, Z);
}

/** A place on a curve, the direction of its way on, its length so far, and the area that it has drawn. */
export interface Point {
  P: number;
  Z: number;
  angle: number;
  s: number;
  area: number;
}

/** Follows the curve that leaves the axis at the height z at a right angle. */
export function curveFrom(
  space: Space,
  z: number,
  { far = 8, length = 60, fine = 0.04 } = {},
): Point[] {
  const start = 1e-4;
  const turn = bend(space, start, z, 0) / 2;
  const f = (_: number, [P, Z, a]: readonly number[]) => [
    Math.cos(a),
    Math.sin(a),
    bend(space, P, Z, a) - Math.sin(a) / P,
    2 * Math.PI * P * stretch(space, P, Z) ** 4,
  ];
  const points = [{ P: 0, Z: z, angle: 0, s: 0, area: 0 }];
  follow(
    f,
    start,
    [start, z + (turn * start * start) / 2, turn * start, 0],
    length,
    { tolerance: 1e-11, step: start, most: fine },
    (s, [P, Z, angle, area]) => {
      points.push({ P, Z, angle, s, area });
      // Close to a hole's middle there is either the singularity or another way to infinity.
      const lost = space.holes.some((h) => Math.hypot(P, Z - h.z) < 0.02 * h.m);
      return lost || Math.hypot(P, Z) > far || P < 0.01 * start;
    },
  );
  return points;
}

/** A surface that closes, starting from the axis at the height z. */
export interface Closed {
  z: number;
  /** Where it meets the axis again, and the length of its curve. */
  low: number;
  s: number;
  /** In units of the area of a round hole of mass 1: area / (16 pi). */
  area: number;
  /** How often its curve crosses itself. */
  loops: number;
}

const quick = (space: Space, z: number, length = 40) =>
  curveFrom(space, z, { far: 6, length, fine: 0.2 });

/**
 * The closed surfaces that leave the axis between two heights. Neighbouring curves come back to the axis
 * together, and one may turn away from it to one side and one to the other: halving finds the curve
 * between them that does neither. It may have a sequel, and close once more later: so the search looks
 * again round each height that it has found, ever closer.
 */
export function closedBetween(space: Space, from: number, to: number, n = 220, deep = 3): Closed[] {
  const found: Closed[] = [];
  const search = (heights: number[], level: number): void => {
    const tries = heights.map((z) => quick(space, z));
    for (let i = 1; i < tries.length; i++) {
      const c = between(space, tries[i - 1], tries[i]);
      if (!c || found.some((d) => Math.abs(d.z - c.z) < 1e-5 && Math.abs(d.s - c.s) < 0.05))
        continue;
      found.push(c);
      if (level === 1) continue;
      for (const side of [-1, 1])
        search(
          Array.from({ length: 36 }, (_, k) => c.z + side * 10 ** (-2.3 - k / 5)),
          level - 1,
        );
    }
  };
  search(
    Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n),
    deep,
  );
  return found.sort((a, b) => b.z - a.z);
}

/** The same surface after a small change of the space: close to where it was, and about as long. */
export const still = (space: Space, was: Closed, reach = 0.03): Closed | undefined =>
  closedBetween(space, was.z - reach, was.z + reach, 8, 1)
    .filter((c) => Math.abs(c.s - was.s) + Math.abs(c.low - was.low) < 6 * reach)
    .sort((a, b) => Math.abs(a.z - was.z) - Math.abs(b.z - was.z))[0];

/** A place where a curve comes nearest to the axis, and the side to which it turns away again. */
interface Return {
  s: number;
  P: number;
  side: number;
}
function returnsOf(points: Point[]): Return[] {
  const found: Return[] = [];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [Math.cos(points[i - 1].angle), Math.cos(points[i].angle)];
    if (a >= 0 || b < 0) continue;
    const t = a / (a - b);
    const mix = (k: 's' | 'P' | 'angle') =>
      points[i - 1][k] + t * (points[i][k] - points[i - 1][k]);
    found.push({ s: mix('s'), P: mix('P'), side: Math.sign(Math.sin(mix('angle'))) });
  }
  return found;
}
/** The return that happens at about the length s. */
const near = (list: Return[], s: number): Return | undefined =>
  list
    .filter((r) => Math.abs(r.s - s) < 0.35)
    .sort((p, q) => Math.abs(p.s - s) - Math.abs(q.s - s))[0];

/** The closed surface between two curves of which one comes back to the axis and turns as the other does not. */
function between(space: Space, a: Point[], b: Point[]): Closed | null {
  const [some, others] = [returnsOf(a), returnsOf(b)];
  for (const [list, partners, from, to] of [
    [some, others, a, b],
    [others, some, b, a],
  ] as const)
    for (const r of list) {
      if (near(partners, r.s)?.side === r.side) continue;
      // It may be a waist that vanishes: then the halving does not come to the axis.
      const c = halve(space, r, from[0].Z, to[0].Z);
      if (c) return c;
    }
  return null;
}

/** Halves between a height at which the curve has the return r and one at which it has not. */
function halve(space: Space, { s, side }: Return, lo: number, hi: number): Closed | null {
  let least = 1;
  for (let j = 0; j < 60; j++) {
    const middle = (lo + hi) / 2;
    if (middle === lo || middle === hi) break;
    const points = quick(space, middle, s + 0.4);
    if (points.at(-1)!.P < 1e-5) {
      // It has met the axis.
      [lo, hi, least, s] = [middle, middle, 0, points.at(-1)!.s];
      break;
    }
    const r = near(returnsOf(points), s);
    if (r?.side === side) lo = middle;
    else hi = middle;
    if (r) [s, least] = [r.s, Math.min(least, r.P)];
  }
  if (least > 3e-3) return null;
  const z = (lo + hi) / 2;
  const points = curveFrom(space, z, { length: s + 0.1 });
  const at = points.reduce(
    (k, p, i) => (Math.abs(p.s - s) < 0.1 && p.P < points[k].P ? i : k),
    points.length - 1,
  );
  const { area, Z } = points[at];
  return {
    z,
    s: points[at].s,
    low: Z,
    area: area / (16 * Math.PI),
    loops: crossings(points.slice(0, at)),
  };
}

/** How often the curve crosses itself. */
export function crossings(points: Point[]): number {
  const p = points.filter((_, i) => i % 3 === 0);
  let n = 0;
  for (let i = 0; i + 1 < p.length; i++)
    for (let j = i + 2; j + 1 < p.length; j++) {
      const [a, b, c, d] = [p[i], p[i + 1], p[j], p[j + 1]];
      const [ux, uy, vx, vy] = [b.P - a.P, b.Z - a.Z, d.P - c.P, d.Z - c.Z];
      const w = ux * vy - uy * vx;
      const t = ((c.P - a.P) * vy - (c.Z - a.Z) * vx) / w;
      const s = ((c.P - a.P) * uy - (c.Z - a.Z) * ux) / w;
      if (t > 0 && t < 1 && s > 0 && s < 1) n++;
    }
  return n;
}

/** A curve that runs off is drawn as far as this. */
export const FAR = 3.1;
/** What there is to see: its middle on the axis, its size, and the piece of the axis that is drawn. */
export function stageOf(s: { holes: 'one' | 'two'; distance: number }) {
  const [middle, size] = s.holes === 'one' ? [0, 1] : [s.distance / 2, 0.42];
  const reach = 0.86 * FAR * size;
  return { middle, size, axis: [middle - reach, middle + reach] as const };
}
