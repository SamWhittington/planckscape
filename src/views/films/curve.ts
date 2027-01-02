/**
 * A region of the table: smooth and star-shaped, given by the place of its middle and by its radii in ten even
 * directions, between which a periodic cubic spline runs. With equal radii it is exactly a disc.
 */
import type { Vec2 } from '../../kernel/types';
import { spoke } from './kernel';

export const SPOKES = 10;
/** Numbers of a region in the state: x, y and the radii. */
export const SIZE = 2 + SPOKES;
export const STEP = (2 * Math.PI) / SPOKES;

export interface Region {
  middle: Vec2;
  /** The radius in this direction, and its first and second derivative by the angle. */
  radius(angle: number): readonly [number, number, number];
  mean: number;
  /** Radii and second derivatives at the spokes. */
  knots: readonly [number[], number[]];
}

export function regionOf(list: readonly number[]): Region {
  const r = list.slice(2, SIZE);
  // The second derivatives solve a cyclic system that is so diagonal that repeating is enough.
  let bend = new Array<number>(SPOKES).fill(0);
  const at = <T>(a: readonly T[], i: number) => a[((i % SPOKES) + SPOKES) % SPOKES];
  for (let k = 0; k < 40; k++)
    bend = r.map(
      (x, i) =>
        ((6 * (at(r, i + 1) - 2 * x + at(r, i - 1))) / STEP ** 2 -
          at(bend, i + 1) -
          at(bend, i - 1)) /
        4,
    );
  return {
    middle: [list[0], list[1]],
    mean: r.reduce((a, b) => a + b, 0) / SPOKES,
    knots: [r, bend],
    radius(angle) {
      const x = (((angle / STEP) % SPOKES) + SPOKES) % SPOKES;
      const i = Math.floor(x);
      const u = x - i;
      const [a, b, p, q] = [at(r, i), at(r, i + 1), at(bend, i), at(bend, i + 1)];
      const v = 1 - u;
      return [
        spoke(a, b, p, q, u, STEP),
        (b - a) / STEP + (STEP / 6) * ((1 - 3 * v * v) * p + (3 * u * u - 1) * q),
        v * p + u * q,
      ];
    },
  };
}

/** Whether it is exactly a disc. */
export const round = ({ knots: [r] }: Region): boolean => r.every((x) => x === r[0]);

export interface Rim {
  at: Vec2;
  /** Outwards, of length 1. */
  normal: Vec2;
  /** Of the outline, positive where it bulges. */
  curvature: number;
}
/** The outline in this direction from the middle. */
export function rim({ middle, radius }: Region, angle: number): Rim {
  const [r, d, dd] = radius(angle);
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const long = Math.hypot(r, d);
  return {
    at: [middle[0] + r * c, middle[1] + r * s],
    normal: [(r * c + d * s) / long, (r * s - d * c) / long],
    curvature: (r * r + 2 * d * d - r * dd) / long ** 3,
  };
}

/** How far a place lies outside a region, along the line from its middle; negative within. */
export function outside({ middle, radius }: Region, [x, y]: Vec2): number {
  const [a, b] = [x - middle[0], y - middle[1]];
  return Math.hypot(a, b) - radius(Math.atan2(b, a))[0];
}
/** The least gap of two regions, the other within the one if they are nested. Negative where they cross. */
export function gap(one: Region, other: Region, nested: boolean): number {
  let least = Infinity;
  for (let i = 0; i < 60; i++) {
    const f = (2 * Math.PI * i) / 60;
    const [there, back] = [outside(one, rim(other, f).at), outside(other, rim(one, f).at)];
    least = Math.min(least, nested ? -there : there, back);
  }
  return least;
}

/** Two regions are at least so far apart. */
export const APART = 0.06;
const [LEAST, MOST] = [0.12, 1.5];
/** Neighbouring radii differ at most by this factor, or the outline would have horns. */
const STEEP = 1.35;
/** What is mended keeps clear of every limit by this much, and so holds also when its numbers are rounded. */
const ROOM = 2e-3;

/** Mends a region: no radius too short, too long or too different from its neighbours, beginning with those of one spoke. */
export function tamed(list: readonly number[], from = 0): number[] {
  const r = list.slice(2, SIZE).map((x) => Math.min(MOST, Math.max(LEAST, x)));
  const steep = r.some((x, i) => {
    const next = r[(i + 1) % SPOKES];
    return Math.max(x / next, next / x) > STEEP + 2 * ROOM;
  });
  const mend = (count: number, least: number) => {
    for (const way of [1, -1])
      for (let k = 0; k < count; k++) {
        const i = (((from + way * k) % SPOKES) + SPOKES) % SPOKES;
        const next = (i + way + SPOKES) % SPOKES;
        r[next] = Math.min(r[i] * STEEP, Math.max(r[i] * least, r[next]));
      }
  };
  if (steep) {
    mend(SPOKES / 2, 1 / STEEP);
    // Where the two ways round meet, the longer one gives way; this does not reach back to the spoke itself.
    mend(2 * SPOKES, 0);
  }
  return [list[0], list[1], ...r];
}
/** The region round which the hand has drawn, if it encloses anything. */
export function fromStroke(line: readonly Vec2[]): number[] | null {
  let [area, x, y] = [0, 0, 0];
  line.forEach(([a, b], i) => {
    const [c, d] = line[(i + 1) % line.length];
    const part = a * d - b * c;
    area += part / 2;
    x += ((a + c) * part) / 6;
    y += ((b + d) * part) / 6;
  });
  if (Math.abs(area) < 0.03) return null;
  const middle = [x / area, y / area];
  const radii = Array.from({ length: SPOKES }, (_, k) => {
    const [c, s] = [Math.cos(k * STEP), Math.sin(k * STEP)];
    // The furthest crossing of the line with this ray.
    let far = 0;
    line.forEach(([a, b], i) => {
      const [e, f] = line[(i + 1) % line.length];
      const [p, q] = [(a - middle[0]) * s - (b - middle[1]) * c, (e - middle[0]) * s - (f - middle[1]) * c]; // prettier-ignore
      if (p * q > 0 || p === q) return;
      const t = p / (p - q);
      far = Math.max(far, (a + t * (e - a) - middle[0]) * c + (b + t * (f - b) - middle[1]) * s);
    });
    return far;
  });
  return tamed([...middle, ...radii]);
}
/** Whether the second region is meant to lie within the first. */
export const within = (one: readonly number[], other: readonly number[]): boolean => {
  const [a, b] = [regionOf(one), regionOf(other)];
  return b.mean < a.mean && outside(a, b.middle) < -0.25 * b.mean;
};
/** How far from the middle of the table a region may lie, in both directions. */
export const TABLE = 2.4;
/** Ways to go, from straight on to back, as angles. */
const WAYS = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6].map((n) => (n * Math.PI) / 6);
/**
 * Mends the second region so that it keeps clear of the first: made smaller if it lies within, or else moved away,
 * on the table, and round the first where that lies in the way.
 */
export function parted(one: readonly number[], other: readonly number[]): number[] {
  const a = regionOf(one);
  const clear = (list: readonly number[], nested: boolean) =>
    gap(a, regionOf(list), nested) >= (list === other ? APART : APART + ROOM);
  /** Just clear, between a place that is not and one that is: so what is pushed aside follows without steps. */
  const just = (a: readonly number[], b: readonly number[], nested: boolean): number[] => {
    for (let i = 0; i < 9; i++) {
      const middle = a.map((x, k) => (x + b[k]) / 2);
      if (clear(middle, nested)) b = middle;
      else a = middle;
    }
    return [...b];
  };
  let list: readonly number[] = other;
  if (within(one, other)) {
    let before = list;
    while (!clear(list, true) && Math.max(...list.slice(2)) > LEAST) {
      before = list;
      list = [list[0], list[1], ...list.slice(2).map((x) => Math.max(LEAST, 0.94 * x))];
    }
    if (clear(list, true)) return just(before, list, true);
  }
  const [x, y] = [list[0] - one[0], list[1] - one[1]];
  const long = Math.hypot(x, y);
  const [c, s] = long > 1e-6 ? [x / long, y / long] : [1, 0];
  if (clear(list, false)) return [...list];
  const on = (v: number) => Math.min(TABLE, Math.max(-TABLE, v));
  for (const way of WAYS) {
    const [dx, dy] = [c * Math.cos(way) - s * Math.sin(way), s * Math.cos(way) + c * Math.sin(way)];
    let now: readonly number[] = list;
    // As many steps as the table is long from corner to corner; at its border they go on along it.
    for (let step = 0; step < 240; step++) {
      const next = [on(now[0] + 0.03 * dx), on(now[1] + 0.03 * dy), ...now.slice(2)];
      if (clear(next, false)) return just(now, next, false);
      now = next;
    }
  }
  return [...list];
}
