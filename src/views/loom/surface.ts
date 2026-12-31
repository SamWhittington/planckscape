/** Surfaces sewn from pairs of pants, and how they lie on the table. */
import type { Vec2 } from '../../kernel/types';
import type { Joins } from './count';
import type { Shape } from './pants';

/** The most pairs of pants, and what a cuff may be. */
export const MOST = 6;
export const LEAST = 0.5;
export const LONGEST = 12;
/** A pair of pants on the table: the place of its middle, and the angle at which its first leg points. */
export type Spot = readonly [x: number, y: number, angle: number];
export interface Surface {
  spots: Spot[];
  joins: number[];
  shape: Shape;
}
/** As the address keeps it: three numbers for each pair of pants; a partner, a length and a twist for each cuff. */
export interface Written {
  spots: readonly number[];
  joins: readonly number[];
  shape: readonly number[];
}

export const of = (c: number): number => Math.floor(c / 3);

/** Makes a surface of numbers that may have been typed by hand: what does not fit together is left open. */
export function read({ spots, joins, shape }: Written): Surface {
  const count = Math.max(1, Math.min(MOST, Math.floor(spots.length / 3)));
  const cuffs = Array.from({ length: 3 * count }, (_, c) => c);
  const partner = (c: number) => Math.round(joins[c] ?? -1);
  const sewn = cuffs.map((c) => {
    const d = partner(c);
    return d >= 0 && d !== c && d < 3 * count && partner(d) === c ? d : -1;
  });
  const first = cuffs.map((c) => (sewn[c] < 0 ? c : Math.min(c, sewn[c])));
  return {
    spots: Array.from({ length: count }, (_, p) =>
      [0, 1, 2].map((k) => spots[3 * p + k] ?? 0),
    ) as never,
    joins: sewn,
    shape: {
      lengths: first.map((c) => Math.min(LONGEST, Math.max(LEAST, shape[2 * c] ?? 2))),
      twists: first.map((c) => shape[2 * c + 1] ?? 0.5),
    },
  };
}
export const write = ({ spots, joins, shape }: Surface): Written => ({
  spots: spots.flat(),
  joins,
  shape: shape.lengths.flatMap((l, c) => [l, shape.twists[c]]),
});

export interface Part {
  genus: number;
  /** The open cuffs. */
  ends: number[];
  /** Its pairs of pants, and the joins between them with cuffs numbered anew. */
  pants: number[];
  joins: Joins;
}
/** The connected parts. Each pair of pants has the Euler number −1, and the whole 2 − 2g − n. */
export function parts(joins: Joins): Part[] {
  const count = joins.length / 3;
  const left = new Set(Array.from({ length: count }, (_, p) => p));
  const out: Part[] = [];
  for (const start of left) {
    const pants = [start];
    left.delete(start);
    for (const p of pants)
      for (const d of joins.slice(3 * p, 3 * p + 3))
        if (d >= 0 && left.delete(of(d))) pants.push(of(d));
    const cuffs = pants.flatMap((p) => [3 * p, 3 * p + 1, 3 * p + 2]);
    const ends = cuffs.filter((c) => joins[c] < 0);
    const genus = (2 - ends.length + pants.length) / 2;
    out.push({ genus, ends, pants, joins: cuffs.map((c) => cuffs.indexOf(joins[c])) });
  }
  return out;
}

/** Two open cuffs become one, as long as both together on average, and so that the seams meet. */
export function sew(s: Surface, a: number, b: number): Surface {
  const [joins, lengths, twists] = [[...s.joins], [...s.shape.lengths], [...s.shape.twists]];
  [joins[a], joins[b]] = [b, a];
  lengths[a] = lengths[b] = (lengths[a] + lengths[b]) / 2;
  twists[a] = twists[b] = 0.5;
  return { ...s, joins, shape: { lengths, twists } };
}
export function cut(s: Surface, c: number): Surface {
  const joins = s.joins.map((d, i) => (i === c || d === c ? -1 : d));
  return { ...s, joins };
}

export const direction = ([, , angle]: Spot, slot: number): Vec2 => [
  Math.cos(angle + (2 * Math.PI * slot) / 3),
  Math.sin(angle + (2 * Math.PI * slot) / 3),
];

/** How far a cuff lies from the middle of its pants when nothing pulls at it. */
export const LEG = 1.12;
/** What keeps its distance: the middle of a pair of pants, a loop in front of it, an open cuff. */
interface Post {
  pants: number;
  /** From the middle of the pants. */
  arm: Vec2;
  room: number;
}
function posts({ spots, joins }: Surface): Post[] {
  return spots.flatMap((s, p) => {
    const mine = [0, 1, 2].map((i) => joins[3 * p + i]);
    const arm = (i: number, far: number): Vec2 => {
      const [x, y] = direction(s, i);
      return [far * x, far * y];
    };
    const tips = mine.flatMap((d, i) =>
      d < 0 ? [{ pants: p, arm: arm(i, LEG), room: 0.35 }] : [],
    );
    // The loop of a pair of pants that is sewn to itself lies opposite to its third leg.
    const third = mine.findIndex((d) => of(d) !== p);
    const loop = mine.some((d) => d >= 0 && of(d) === p)
      ? [{ pants: p, arm: arm(third, -1.4), room: 1 }]
      : [];
    return [{ pants: p, arm: [0, 0] as const, room: 1.05 }, ...tips, ...loop];
  });
}

/**
 * One moment (s) in which the pants find their places: sewn cuffs pull at each other, what is too close pushes
 * itself away, and the whole moves to the middle, unless one pair is held. Returns the greatest speed too.
 */
export function settle(surface: Surface, dt: number, held = -1): { spots: Spot[]; speed: number } {
  const { spots, joins } = surface;
  const force = spots.map(() => [0, 0, 0]);
  const push = (p: number, arm: Vec2, x: number, y: number) => {
    force[p][0] += x;
    force[p][1] += y;
    force[p][2] += 0.9 * (arm[0] * y - arm[1] * x);
  };
  if (held < 0)
    for (const k of [0, 1]) {
      const mean = spots.reduce((s, x) => s + x[k], 0) / spots.length;
      for (const f of force) f[k] -= 0.8 * mean;
    }
  joins.forEach((d, c) => {
    const [p, q] = [of(c), of(d)];
    if (d < 0 || p === q) return;
    const [e, f] = [direction(spots[p], c % 3), direction(spots[q], d % 3)];
    const [x, y] = [0, 1].map((k) => spots[q][k] + LEG * f[k] - spots[p][k] - LEG * e[k]);
    push(p, [LEG * e[0], LEG * e[1]], 2.5 * x, 2.5 * y);
    // The two legs turn until they are in one line.
    force[p][2] += 1.2 * (e[1] * f[0] - e[0] * f[1]);
  });
  const all = posts(surface);
  for (const a of all)
    for (const b of all) {
      if (a.pants === b.pants) continue;
      const [x, y] = [0, 1].map((k) => spots[a.pants][k] + a.arm[k] - spots[b.pants][k] - b.arm[k]);
      const d = Math.hypot(x, y);
      const by = 5 * (a.room + b.room - d);
      // Two in the very same place go apart along a line of their own.
      if (by > 0)
        push(a.pants, a.arm, d ? (by * x) / d : a.pants < b.pants ? by : -by, d ? (by * y) / d : 0);
    }
  if (held >= 0) force[held] = [0, 0, force[held][2]];
  const speed = Math.max(...force.map((f) => Math.hypot(...f)));
  const calm = Math.min(1, 7 / Math.max(speed, 1e-9));
  return {
    speed,
    spots: spots.map((s, p) => s.map((x, k) => x + force[p][k] * calm * dt) as unknown as Spot),
  };
}
