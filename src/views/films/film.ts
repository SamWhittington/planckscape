/** The films over one region or two: one cap for each, or one that joins both rims. */
import type { Vec2, Vec3 } from '../../kernel/types';
import {
  carry,
  constantOf,
  finite,
  inversive,
  LEAST,
  profile,
  SNAP,
  ratioFor,
  type Pair,
} from './exact';
import { band, dome, feet, sides } from './carry';
import { regionOf, rim, round, within, type Region, type Rim } from './curve';
import { relax, type Film, type Net } from './relax';

/** Corners round each rim. */
export const FINE = 96;
export const ROUGH = 48;

/** Where a film that ends on the outline stands at the height z: it leaves the table upright, and bends as the rim does. */
const footing = ({ at, normal, curvature }: Rim, z: number): Vec3 => {
  const in_ = (curvature * z * z) / 2;
  return [at[0] - in_ * normal[0], at[1] - in_ * normal[1], z];
};
/** What is missing of the finite part below the first row: the integral of (n_z/z)² there is that of κ². */
function collar(rims: readonly Rim[], places: Float64Array, from: number): number {
  const n = rims.length;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const [p, q] = [3 * (from + i), 3 * (from + ((i + 1) % n))];
    const long = Math.hypot(places[p] - places[q], places[p + 1] - places[q + 1]);
    const [a, b] = [rims[i].curvature ** 2, rims[(i + 1) % n].curvature ** 2];
    sum += (long * (a * places[p + 2] + b * places[q + 2])) / 2;
  }
  return sum;
}
/** Triangles between rows of n corners. */
function strips(rows: number, n: number): number[] {
  const index: number[] = [];
  for (let j = 0; j + 1 < rows; j++)
    for (let i = 0; i < n; i++) {
      const [a, b] = [j * n + i, j * n + ((i + 1) % n)];
      const [c, d] = [a + n, b + n];
      if ((i + j) % 2) index.push(a, b, d, a, d, c);
      else index.push(a, b, c, b, d, c);
    }
  return index;
}

/** A film counts as found when no more than this is left of the first variation. */
const LEFT = 1e-3;

export interface Answer extends Film {
  /** The finite part F of the area, which is (length of the rims)/cutoff − F. */
  F: number;
}

/** Takes the rims of a net to where they belong in so many steps, and the film with them; `move` goes a part of the way. */
function follow(
  net: Net,
  steps: number,
  move: (X: Float64Array, part: number) => void,
): Film | null {
  const X = net.places.slice();
  let film: Film | null = null;
  for (let step = 0; step < steps; step++) {
    move(X, 1 / (steps - step));
    film = relax({ ...net, places: X }, step < steps - 1 ? 12 : 60);
    if (!film) return null;
    X.set(film.places);
  }
  return film && film.miss < LEFT ? film : null;
}
/** The first film that is found. */
function some<T, F>(ways: readonly T[], find: (way: T) => F | null): F | null {
  for (const way of ways) {
    const film = find(way);
    if (film) return film;
  }
  return null;
}

/** The film over one region, whose outline is given at n even angles. */
export function cap(
  rims: readonly Rim[],
  middle: readonly [number, number],
  size: number,
): Answer | null {
  const n = rims.length;
  const w = (2 * Math.PI) / n;
  // Rows up a hemisphere, each with as many corners as keep the triangles well shaped; the summit is one.
  const low = Math.asin(0.015);
  const rows = [{ up: low, count: n }];
  for (;;) {
    const { up, count } = rows.at(-1)!;
    const next = up + Math.min(0.95 * w, 0.3 * up);
    if (count <= 6 || next > Math.PI / 2 - 0.5 * w) break;
    rows.push({
      up: next,
      count: (Math.cos(next) * 2 * Math.PI) / count < 0.6 * w ? count / 2 : count,
    });
  }
  const total = rows.reduce((sum, r) => sum + r.count, 1);
  const places = new Float64Array(3 * total);
  /** For each corner the one of the rim below it, and how much it goes along with that. */
  const below = new Int32Array(total);
  const share = new Float64Array(total);
  const fixed = new Uint8Array(total);
  const feet = rims.map((r) => footing(r, size * Math.sin(low)));
  const index: number[] = [];
  let from = 0;
  rows.forEach(({ up, count }, j) => {
    for (let i = 0; i < count; i++) {
      const foot = (i * n) / count;
      const [x, y] = [feet[foot][0] - middle[0], feet[foot][1] - middle[1]];
      const r = (size * Math.cos(up)) / Math.hypot(x, y);
      places.set([middle[0] + r * x, middle[1] + r * y, size * Math.sin(up)], 3 * (from + i));
      below[from + i] = foot;
      share[from + i] = Math.cos(up) / Math.cos(low);
    }
    const next = from + count;
    const after = rows[j + 1]?.count ?? 1;
    for (let i = 0; i < count; i++) {
      const [a, b] = [from + i, from + ((i + 1) % count)];
      if (after === 1) index.push(a, b, next);
      else if (after === count) {
        const [c, d] = [next + i, next + ((i + 1) % count)];
        if ((i + j) % 2) index.push(a, b, d, a, d, c);
        else index.push(a, b, c, b, d, c);
      } else if (i % 2 === 0) {
        const [c, d] = [next + i / 2, next + ((i / 2 + 1) % after)];
        index.push(a, b, c, b, d, c, b, from + ((i + 2) % count), d);
      }
    }
    from = next;
  });
  places.set([middle[0], middle[1], size], 3 * (total - 1));
  fixed.fill(1, 0, n);
  const net = { places, index: Uint32Array.from(index), fixed };
  // A half sphere is at rest: from there its rim goes to the outline.
  const move = (X: Float64Array, part: number) => {
    const by = feet.map(([x, y], i) => [part * (x - X[3 * i]), part * (y - X[3 * i + 1])]);
    for (let c = 0; c < total; c++) {
      X[3 * c] += share[c] * by[below[c]][0];
      X[3 * c + 1] += share[c] * by[below[c]][1];
    }
  };
  const film = some([1, 6, 20], (steps) => follow(net, steps, move));
  return film && { ...film, F: film.finite + collar(rims, film.places, 0) };
}
/** Places round an outline, denser where it bends more: each stands for as much length and turning as the others. */
export function even(region: Region, n: number): Rim[] {
  const fine = 8 * n;
  const angle = (i: number) => (2 * Math.PI * i) / fine;
  const list = Array.from({ length: fine + 1 }, (_, i) => rim(region, angle(i)));
  const long = list
    .slice(1)
    .map(({ at }, i) => Math.hypot(at[0] - list[i].at[0], at[1] - list[i].at[1]));
  const all = long.reduce((a, b) => a + b, 0);
  const sums = [0];
  long.forEach((l, i) => {
    const turn = (Math.abs(list[i].curvature) + Math.abs(list[i + 1].curvature)) / 2;
    sums.push(sums[i] + l / all + (0.7 * l * turn) / (2 * Math.PI));
  });
  let k = 0;
  return Array.from({ length: n }, (_, i) => {
    const goal = (i / n) * sums[fine];
    while (sums[k + 1] <= goal) k++;
    return rim(region, angle(k + (goal - sums[k]) / (sums[k + 1] - sums[k])));
  });
}

/** 0 leaves the corners where the angles are even, 1 where the lengths are; between them the exact film is met best. */
const SPREAD = 0.3;
/**
 * Angles whose `places`, which lie far apart where the rims do, are not left too far apart; and closer together where
 * the way from rim to rim is to `shrink`, for a net as coarse as the film is high would fold.
 */
function spread(places: (f: number) => Vec3, shrink: (f: number) => number, n: number): number[] {
  const fine = 16 * n;
  const angle = (i: number) => (2 * Math.PI * i) / fine;
  const at = Array.from({ length: fine + 1 }, (_, i) => places(angle(i)));
  const sums = [0];
  for (let i = 0; i < fine; i++) {
    const long = Math.hypot(at[i + 1][0] - at[i][0], at[i + 1][1] - at[i][1]);
    sums.push(sums[i] + long ** SPREAD / shrink(angle(i + 0.5)));
  }
  let k = 0;
  return Array.from({ length: n }, (_, i) => {
    const goal = (i / n) * sums[fine];
    while (sums[k + 1] <= goal) k++;
    return (2 * Math.PI * (k + (goal - sums[k]) / (sums[k + 1] - sums[k]))) / fine;
  });
}

/** The angle from the middle of a region at which its outline lies in a direction from another place within. */
function seen(region: Region, [x, y]: Vec2): (direction: number) => number {
  const at = outline(region).map((p) => Math.atan2(p[1] - y, p[0] - x));
  // All round, and never back, even if the outline hides a part of itself.
  const sums = [at[0]];
  for (let i = 1; i <= at.length; i++) {
    const turn = at[i % at.length] - at[i - 1];
    sums.push(sums[i - 1] + Math.max(1e-6, Math.atan2(Math.sin(turn), Math.cos(turn))));
  }
  const all = sums[at.length] - sums[0];
  return (direction) => {
    const way = (direction - sums[0]) / (2 * Math.PI);
    const goal = sums[0] + (way - Math.floor(way)) * all;
    let i = 0;
    while (i < at.length - 1 && sums[i + 1] <= goal) i++;
    return ((i + (goal - sums[i]) / (sums[i + 1] - sums[i])) * Math.PI) / 90;
  };
}

interface Disc {
  middle: Vec2;
  r: number;
}
const apart = (p: Vec2, q: Vec2) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const outline = (region: Region) =>
  Array.from({ length: 180 }, (_, i) => rim(region, (i * Math.PI) / 90).at);
/** The constant of two discs: for more than `LEAST` has they have no joined film. */
const between = (p: Disc, q: Disc) =>
  inversive({ x1: 0, r1: p.r, x2: apart(p.middle, q.middle), r2: q.r });

/**
 * Two discs within two regions side by side, as close to one another as such discs can be, or two round them, as far
 * from one another as they can be. The mutual information of the regions lies between those of these pairs, for it
 * grows with each region.
 */
export function discs(one: Region, other: Region, around = false): [Disc, Disc] {
  const lines = [outline(one), outline(other)];
  let [gap, close] = [Infinity, [0, 0]];
  lines[0].forEach((p, i) =>
    lines[1].forEach((q, j) => {
      if (apart(p, q) < gap) [gap, close] = [apart(p, q), [i, j]];
    }),
  );
  // Their middles lie on the ways from the middles of the regions to the places where these are closest, or beyond.
  const [first, second] = [one, other].map(({ middle: [x, y] }, side) => {
    const [a, b] = lines[side][close[side]];
    return Array.from({ length: 16 }, (_, k): Disc => {
      const way = ((around ? -1 : 1) * k) / 20;
      const middle: Vec2 = [x + way * (a - x), y + way * (b - y)];
      const far = lines[side].map((p) => apart(p, middle));
      return { middle, r: around ? Math.max(...far) : Math.min(...far) };
    });
  });
  let [best, pair]: [number, [Disc, Disc]] = [Infinity, [first[0], second[0]]];
  for (const p of first)
    for (const q of second) {
      // Discs that cross say nothing.
      const score = apart(p.middle, q.middle) > p.r + q.r ? between(p, q) * (around ? -1 : 1) : 1e9;
      if (score < best) [best, pair] = [score, [p, q]];
    }
  return pair;
}
/**
 * What two regions have in common, at least and at most, by the exact films of such discs; or, if the other lies within
 * the one, what it has in common with all that lies outside.
 */
export function bounds(one: Region, other: Region, nested: boolean): [number, number] {
  const common = (p: Disc, q: Disc) => {
    const far = apart(p.middle, q.middle);
    // Circles that cross say nothing.
    if (nested ? far + q.r >= p.r : far <= p.r + q.r) return Infinity;
    const close = between(p, q);
    return close < SNAP ? finite(constantOf(ratioFor(close))) - 4 * Math.PI : 0;
  };
  if (!nested) return [common(...discs(one, other)), common(...discs(one, other, true))];
  const [[inner, outer], [least, most]] = [one, other].map(({ middle, ...rest }) => {
    const far = outline({ middle, ...rest }).map((p) => apart(p, middle));
    return [Math.min(...far), Math.max(...far)].map((r): Disc => ({ middle, r }));
  });
  return [common(outer, least), common(inner, most)];
}

/** How close the discs are with which one begins, by how close the regions are, and the steps from there. */
const WAYS = [[1, 1], [0.3, 1], [0.08, 1], [1, 5], [0.3, 5], [0.08, 5], [0.3, 20]] as const; // prettier-ignore
/** The film that joins the rims of two regions, or nothing; in haste only the shortest ways are tried. */
export function joined(
  one: Region,
  other: Region,
  nested: boolean,
  n: number,
  haste = false,
): Joined | null {
  // A fine net begins with the film of a coarse one, of half as many corners.
  if (n > ROUGH) {
    const coarse = joined(one, other, nested, n / 2, haste);
    const film = coarse && begun(one, other, nested, n, coarse.near, 1, coarse);
    return film ? { ...film, before: coarse.F } : coarse;
  }
  // On the way from discs to the outlines the film may tear, and not if it begins with discs that are closer.
  const exact = round(one) && round(other);
  const ways = WAYS.filter(([, steps]) => !haste || steps === 1);
  return some(
    exact || bounds(one, other, nested)[1] === 0 ? ways.slice(0, 1) : ways,
    ([near, steps]) => begun(one, other, nested, n, near, steps),
  );
}
/** Twice as many corners each way, halfway between those of a band. */
function halved({ places }: Film, n: number): Float64Array {
  const rows = places.length / (3 * n);
  const fine = new Float64Array(3 * (2 * rows - 1) * 2 * n);
  for (let j = 0; j < 2 * rows - 1; j++)
    for (let i = 0; i < 2 * n; i++) {
      const at = [j >> 1, (j + 1) >> 1].flatMap((row) =>
        [i >> 1, ((i + 1) >> 1) % n].map((column) => 3 * (row * n + column)),
      );
      for (let k = 0; k < 3; k++)
        fine[3 * (2 * j * n + i) + k] = at.reduce((sum, p) => sum + places[p + k], 0) / 4;
    }
  return fine;
}
interface Joined extends Answer {
  near: number;
  /** F on the coarser net. */
  before?: number;
}
/** The same, begun from the film of two discs like them, or of two that are as much closer as `near` says. */
function begun(
  one: Region,
  other: Region,
  nested: boolean,
  n: number,
  near: number,
  steps: number,
  coarse?: Film,
): Joined | null {
  const inner =
    nested || (round(one) && round(other))
      ? [one, other].map(({ middle, mean }) => ({ middle, r: mean }))
      : discs(one, other);
  const [{ middle: o }, { middle: e }] = inner;
  const far = apart(o, e);
  const [c, s] = far > 1e-9 ? [(e[0] - o[0]) / far, (e[1] - o[1]) / far] : [1, 0];
  // Near enough to one another to have a film, and not so near as to touch.
  const pair: Pair = { x1: 0, r1: inner[0].r, x2: far, r2: inner[1].r };
  const most = (LEAST + 1 / LEAST) / 2 - 0.02;
  const wanted = Math.max(1.0006, 1 + near * (Math.min(most, inversive(pair)) - 1));
  if (nested) {
    // (r1² + r2² − d²) / (2 r1 r2) as wanted, by the inner one.
    const { r1 } = pair;
    const root = Math.sqrt(Math.max(0, (wanted * r1) ** 2 - r1 * r1 + far * far));
    pair.r2 = wanted * r1 - root;
    if (!(pair.r2 > 0) || far + pair.r2 >= r1) pair.r2 = 0.5 * (r1 - far);
  } else {
    const { r1, r2 } = pair;
    const k = far / Math.sqrt(2 * r1 * r2 * wanted + r1 * r1 + r2 * r2);
    [pair.r1, pair.r2] = [k * r1, k * r2];
  }
  const K = constantOf(Math.max(ratioFor(inversive(pair)), LEAST + 1e-6));
  const rows = Math.round((n * 5) / 24) * 2 + 1;
  const lines = profile(K, rows, 0.04);
  const move = carry(pair);
  /** Where the film of the discs has its row at this angle. */
  const start = ([rho, z]: readonly number[], f: number): Vec3 => {
    const [x, y, h] = move([rho * Math.cos(f), rho * Math.sin(f), z]);
    return [o[0] + c * x - s * y, o[1] + s * x + c * y, h];
  };
  const edges = [lines[0], lines[rows - 1]];
  // Which rim is which: the first row lies on the disc that is nearer to it.
  const about = (middle: Vec2, r: number) => {
    let off = 0;
    for (let f = 0; f < 6; f += 0.5) {
      const [x, y] = start(edges[0], f);
      off += Math.abs(Math.hypot(x - middle[0], y - middle[1]) - r);
    }
    return off;
  };
  const order = about(o, pair.r1) < about(e, pair.r2) ? [0, 1] : [1, 0];
  /** Where the ends of a column go: out from the middles of the discs to the outlines. */
  const views = order.map((i) => seen([one, other][i], inner[i].middle));
  const ends = (f: number) =>
    order.map((which, side) => {
      const [x, y] = start(edges[side], f);
      const { middle } = inner[which];
      return rim([one, other][which], views[side](Math.atan2(y - middle[1], x - middle[0])));
    });
  /** By how much the way from rim to rim becomes longer: where regions come close, the film is as much lower. */
  const scale = (f: number): number => {
    const [[p, q], [a, b]] = [edges.map((e) => start(e, f)), ends(f).map((r) => r.at)];
    return Math.hypot(a[0] - b[0], a[1] - b[1]) / Math.hypot(p[0] - q[0], p[1] - q[1]);
  };
  const angles = spread((f) => start([Math.sqrt(lines[0][0]), 0], f), scale, n);
  const count = rows * n;
  const places = new Float64Array(3 * count);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < n; i++) places.set(start(lines[j], angles[i]), 3 * (j * n + i));
  const rims = [0, 1].map((side) => angles.map((f) => ends(f)[side]));
  const shrink = angles.map(scale);
  /** Where the corners of both rims belong. */
  const feet = rims.map((list, side) =>
    list.map((r, i) => footing(r, shrink[i] * places[3 * ((side ? rows - 1 : 0) * n + i) + 2])),
  );
  const fixed = new Uint8Array(count);
  fixed.fill(1, 0, n);
  fixed.fill(1, count - n);
  const index = Uint32Array.from(strips(rows, n));
  if (coarse) places.set(halved(coarse, n / 2));
  // Each column turns and grows with its ends, as a whole: it stays similar to that of the discs.
  const film = follow({ places, index, fixed, round: n }, steps, (X, part) => {
    for (let i = 0; i < n; i++) {
      const [p, q] = [3 * i, 3 * ((rows - 1) * n + i)];
      const [a, b] = [p, q].map((at) => [X[at], X[at + 1]]);
      const [to, end] = [p, q].map((at, side) =>
        feet[side][i].map((x, k) => X[at + k] + part * (x - X[at + k])),
      );
      const [x, y] = [b[0] - a[0], b[1] - a[1]];
      const [u, v] = [end[0] - to[0], end[1] - to[1]];
      const long = x * x + y * y;
      const [re, im] = [(u * x + v * y) / long, (v * x - u * y) / long];
      for (let at = p; at <= q; at += 3 * n) {
        const [e, f] = [X[at] - a[0], X[at + 1] - a[1]];
        X[at] = to[0] + re * e - im * f;
        X[at + 1] = to[1] + im * e + re * f;
        X[at + 2] *= Math.hypot(re, im);
      }
      X.set(to, p);
      X.set(end, q);
    }
  });
  if (!film || pinched(film, rows, n)) return null;
  return {
    ...film,
    near,
    F: film.finite + collar(rims[0], film.places, 0) + collar(rims[1], film.places, count - n),
  };
}
/** Whether some row is so short by the height at which it runs that the film has torn there. */
function pinched({ places }: Film, rows: number, n: number): boolean {
  for (let j = 0; j < rows; j++) {
    let long = 0;
    for (let i = 0; i < n; i++) {
      const [p, q] = [3 * (j * n + i), 3 * (j * n + ((i + 1) % n))];
      long +=
        Math.hypot(
          places[p] - places[q],
          places[p + 1] - places[q + 1],
          places[p + 2] - places[q + 2],
        ) / places[p + 2];
    }
    if (long < 0.3) return true;
  }
  return false;
}

/** A film as it is sent to the picture. */
export interface Drawn {
  places: Float32Array;
  bend: Float32Array;
  index: Uint32Array;
  /** So many corners stand on each rim; and whether there are two rims, with rows of so many between them. */
  foot: number;
  joins: boolean;
  /** Which region a film stands over that joins none. */
  over: number;
  F: number;
  /** By how much F may be off. */
  error: number;
  /** The greatest |k|. */
  most: number;
}
export interface Films {
  /** One for each region. */
  apart: Drawn[];
  joined: Drawn | null;
  /** If a joined film may have been missed: what the regions have in common at least and at most. */
  open: [number, number] | null;
  /** Which kinds have the same corners as in the answer before, each a little further on. */
  same: { apart: boolean; joined: boolean };
}
const drawn = (film: Answer, before: number | undefined, off: number, over = 0): Drawn => ({
  places: Float32Array.from(film.places),
  bend: Float32Array.from(film.bend),
  // What goes over is gone here, and the next search may need it.
  index: film.index.slice(),
  foot: film.round || film.fixed.reduce((sum, x) => sum + x, 0),
  joins: Boolean(film.round),
  over,
  // The error falls with the square of the size of the triangles: two nets tell what a perfect one would give.
  F: before ? film.F + (film.F - before) / 3 : film.F,
  error: Math.max(off * film.F, before ? Math.abs(film.F - before) : 0.02 * film.F),
  most: film.bend.reduce((a, b) => Math.max(a, b), 0),
});
/** Of films over discs F is known exactly; so many digits of it are shown. */
const exactly = (film: Drawn | null, F: number): Drawn | null =>
  film && { ...film, F, error: 2e-3 };

/** What was found, with the nets from which the next search may begin. */
export interface Found {
  films: Films;
  lists: readonly (readonly number[])[];
  regions: Region[];
  nested: boolean;
  domes: (Answer | null)[];
  bridge: Joined | null;
}

/** Whether two discs are so far apart, or so unlike, that no film joins them. */
const parts = (one: Region, other: Region) =>
  round(one) && round(other) && ratioFor(between(asDisc(one), asDisc(other))) <= LEAST;
const asDisc = ({ middle, mean }: Region): Disc => ({ middle, r: mean });

/** Puts together what was found: with exact areas where they are known, and without what cannot be. */
function judged(
  lists: Found['lists'],
  regions: Region[],
  nested: boolean,
  domes: [Answer | null, before: number | undefined][],
  bridge: Joined | null,
  same: Films['same'],
): Found {
  const [one, other] = regions;
  const discs = Boolean(other) && round(one) && round(other);
  const apart = domes.map(([film, before], i) => {
    const d = film && drawn(film, before, 2.5e-3, i);
    return round(regions[i]) ? exactly(d, 2 * Math.PI) : d;
  });
  // Between crooked regions side by side the net is stretched: other beginnings give another F, by up to so much.
  const off = !other || nested || discs ? 2.5e-3 : bridge?.before ? 0.02 : 0.05;
  let joins = bridge && drawn(bridge, bridge.before, off);
  if (joins && discs)
    joins = parts(one, other)
      ? null
      : exactly(joins, finite(constantOf(ratioFor(between(asDisc(one), asDisc(other))))));
  const found = apart.filter((x) => x !== null);
  const exact = !other || discs;
  const [least, most] = exact ? [0, Infinity] : bounds(one, other, nested);
  const all = (list: readonly Drawn[], of: 'F' | 'error') => list.reduce((x, f) => x + f[of], 0);
  if (joins) {
    // What contradicts the bounds is not the film.
    const mutual = Math.max(0, joins.F - all(found, 'F'));
    const slack = joins.error + all(found, 'error');
    if (mutual > most + slack || mutual < least - slack) joins = null;
  }
  const open: Films['open'] = joins || exact || most === 0 ? null : [least, most];
  return {
    films: { apart: found, joined: joins, open, same },
    lists,
    regions,
    nested,
    domes: domes.map(([film]) => film),
    bridge: joins && bridge,
  };
}

/** Both kinds of film over one region or two, from nothing; `fine` once they have come to rest. */
export function search(first: readonly number[], second: readonly number[], fine: boolean): Found {
  const lists = second.length ? [first, second] : [first];
  const regions = lists.map(regionOf);
  const domes = regions.map((r): [Answer | null, number | undefined] => {
    const [film, rough] = (fine ? [FINE, ROUGH] : [ROUGH]).map((n) =>
      cap(even(r, n), r.middle, r.mean),
    );
    return [film, rough?.F];
  });
  const [one, other] = regions;
  const nested = Boolean(other) && within(first, second);
  const bridge = other ? joined(one, other, nested, fine ? FINE : ROUGH, !fine) : null;
  return judged(lists, regions, nested, domes, bridge, { apart: false, joined: false });
}
export const films = (...args: Parameters<typeof search>): Films => search(...args).films;

/** Turns of the search while a hand moves, and how little may be left then. */
const TURNS = 6;
const GOOD = 2e-3;
/** A way that is too long for one step is taken in halves, so often. */
const HALVES = 2;
/** The same films a moment later: those of before go along with the rims, and come to rest from there. */
export function further(
  last: Found,
  first: readonly number[],
  second: readonly number[],
  halves = HALVES,
): Found | null {
  const lists = second.length ? [first, second] : [first];
  const regions = lists.map(regionOf);
  if (regions.length !== last.regions.length || last.domes.includes(null)) return null;
  const inHalves = (): Found | null => {
    if (!halves) return null;
    const [a, b = []] = lists.map((list, k) => list.map((x, i) => (x + last.lists[k][i]) / 2));
    const middle = further(last, a, b, halves - 1);
    const end = middle && further(middle, first, second, halves - 1);
    if (!end) return null;
    // The corners are those of before only if they were so in both halves.
    const [one, two] = [middle.films.same, end.films.same];
    const same = { apart: one.apart && two.apart, joined: one.joined && two.joined };
    return { ...end, films: { ...end.films, same } };
  };
  const settle = (film: Film, places: Float64Array, rims: Rim[][]): Answer | null => {
    const top = places.length / 3 - (film.round ?? 0);
    const starts = rims.map((_, side) => (side ? top : 0));
    rims.forEach((list, side) =>
      list.forEach((r, i) => {
        const at = 3 * (starts[side] + i);
        places.set(footing(r, places[at + 2]), at);
      }),
    );
    const { index, fixed, round } = film;
    const next = relax({ places, index, fixed, round }, TURNS, GOOD);
    if (!next || next.miss > 2 * GOOD) return null;
    const more = rims.reduce((sum, list, side) => sum + collar(list, next.places, starts[side]), 0);
    return { ...next, F: next.finite + more };
  };
  const domes = last.domes.map((film, i) => {
    const places = new Float64Array(film!.places.length);
    dome(film!.places, i, last.regions[i])(regions, places);
    const n = film!.fixed.reduce((sum, x) => sum + x, 0);
    return settle(film!, places, [feet(places, 0, n, regions[i])]);
  });
  if (domes.includes(null)) return inHalves();
  const nested = regions.length > 1 && within(first, second);
  const [one, other] = regions;
  let bridge: Joined | null = null;
  let same = false;
  if (other && !parts(one, other)) {
    const old = last.bridge;
    if (old && nested === last.nested) {
      const places = new Float64Array(old.places.length);
      const n = old.round!;
      band(old.places, n, last.regions)(regions, places);
      const rims = sides(old.places, last.regions).map((which, side) =>
        feet(places, side ? places.length / 3 - n : 0, n, regions[which]),
      );
      const film = settle(old, places, rims);
      if (film && !pinched(film, places.length / 3 / n, n)) bridge = { ...film, near: old.near };
      // It may be gone, or only the step too long.
      const shorter = bridge ? null : inHalves();
      if (shorter) return shorter;
      same = bridge !== null;
    } else if ((round(one) && round(other)) || bounds(one, other, nested)[1] > 0)
      bridge = joined(one, other, nested, ROUGH, true);
  }
  return judged(lists, regions, nested, domes.map((film) => [film, undefined]), bridge, { apart: true, joined: same }); // prettier-ignore
}
