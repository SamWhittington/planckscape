/**
 * Foam in a universe: every place belongs to the bubble whose seed is nearest. Two bubbles meet in a
 * film, three films in a border, four borders in a corner; joined seeds are a triangulation.
 */
import type { Foam } from '../recoupling/statesum';
import { value, type Light, type Place, type Quadric, type Universe } from './universe';

/** Where a bubble is, and its size: a greater one takes room from its neighbours. */
export interface Seed {
  at: Place;
  size: number;
}
/** A bubble of the picture: copy `g` of the seed `s`. */
export interface Copy {
  s: number;
  g: number;
}
/** What a bubble sees of a neighbour. */
export interface Side {
  to: Copy;
  film: number;
  /** The middle of the film, in the universe. */
  middle: Place;
}
export interface Built extends Foam {
  /** The names of the corners, which tell what a move has changed, and where they are. */
  meetings: Map<string, Place>;
  /** The neighbours of each seed's first copy; those of the others are copies of them. */
  sides: Side[][];
}

/**
 * The places of the picture, as (|x|², x, 1) up to a factor, where four functions agree: at most two.
 * Three equations leave a plane of such vectors, and in it those with |x|² · 1 = x · x are wanted.
 */
function agree(a: Quadric, b: Quadric, c: Quadric, d: Quadric): Light[] {
  const m = [b, c, d].map((q) => q.map((v, i) => v - a[i]));
  const pivots: number[] = [];
  for (let row = 0; row < 3; row++) {
    let [best, at] = [0, -1];
    for (let i = 0; i < 5; i++)
      if (Math.abs(m[row][i]) > best) [best, at] = [Math.abs(m[row][i]), i];
    if (best < 1e-12) return [];
    pivots.push(at);
    for (let other = 0; other < 3; other++) {
      if (other === row) continue;
      const f = m[other][at] / m[row][at];
      for (let i = 0; i < 5; i++) m[other][i] -= f * m[row][i];
    }
  }
  const free = [0, 1, 2, 3, 4].filter((i) => !pivots.includes(i));
  const [u, v] = free.map((k) => {
    const y = [0, 0, 0, 0, 0];
    y[k] = 1;
    pivots.forEach((p, row) => (y[p] = -m[row][k] / m[row][p]));
    return y;
  });
  const both = (x: number[], y: number[]) =>
    x[1] * y[1] + x[2] * y[2] + x[3] * y[3] - (x[0] * y[4] + x[4] * y[0]) / 2;
  const [A, B, C] = [both(u, u), both(u, v), both(v, v)];
  const D = B * B - A * C;
  if (D < 0) return [];
  return [1, -1].flatMap((sign) => {
    const s = -B + sign * Math.sqrt(D);
    const [k, l] = Math.abs(A) > Math.abs(C) ? [s, A] : [C, s];
    const y = u.map((x, i) => k * x + l * v[i]);
    const size = y[0] + y[4];
    return Math.abs(size) < 1e-12 ? [] : [y.map((x) => x / size) as unknown as Light];
  });
}

/** So many of the nearest copies can touch a bubble. */
const NEAR = 34;

/** The foam of these seeds, or null where it does not come out as one: where bubbles meet in a wrong way. */
export function build(universe: Universe, seeds: readonly Seed[]): Built | null {
  const copies = seeds.flatMap(({ at, size }, s) =>
    Array.from({ length: universe.copies }, (_, g) => {
      const x = universe.copy(g, at);
      // A hair's breadth decides where five bubbles would meet in one corner.
      return { s, g, x, near: universe.nearness(x, size * (1 + 1e-7 * Math.sin(12.9 * s + 1))) };
    }),
  );
  /** The name of a set of copies that it shares with all copies of the set. */
  const name = (set: readonly Copy[]): string =>
    set
      .map((base) => {
        const back = universe.inverse(base.g);
        return set
          .map((c) => `${c.s}.${universe.times(back, c.g)}`)
          .sort()
          .join(' ');
      })
      .sort()[0];
  const films = new Map<string, number>();
  const borders = new Map<string, number>();
  const count = (map: Map<string, number>, set: readonly Copy[]) => {
    const key = name(set);
    if (!map.has(key)) map.set(key, map.size);
    return map.get(key)!;
  };

  const corners = new Map<string, Foam['corners'][number]>();
  const meetings = new Map<string, Place>();
  const list: number[][] = [];
  let simple = true;
  const sides = seeds.map((_, s) => {
    const own = copies[s * universe.copies];
    const here = universe.nearness(own.x, 1);
    // The copies in the order of their nearness to this one, as seen from it.
    const y = universe.show(own.x);
    const near = copies
      .filter((c) => c !== own)
      .map((c) => ({ c, d: value(c.near, y) - value(here, y) }))
      .sort((p, q) => q.d - p.d)
      .slice(0, NEAR)
      .map(({ c }) => c);
    const met = new Map<(typeof near)[number], Light[]>();
    /** How many corners the borders of this bubble end in, by the two neighbours that meet there. */
    const ends = new Map<number, number>();
    let ownCorners = 0;
    for (let i = 0; i < near.length; i++)
      for (let j = i + 1; j < near.length; j++)
        for (let k = j + 1; k < near.length; k++) {
          const set = [own, near[i], near[j], near[k]];
          let twice = 0;
          for (const at of agree(own.near, near[i].near, near[j].near, near[k].near)) {
            const most = value(own.near, at) + 1e-10;
            if (near.some((c) => value(c.near, at) > most && !set.includes(c))) continue;
            // Four bubbles that meet in two corners are not told apart by their names.
            simple &&= ++twice === 1;
            ownCorners++;
            for (const [p, q] of [
              [i, j],
              [i, k],
              [j, k],
            ])
              ends.set(p * NEAR + q, (ends.get(p * NEAR + q) ?? 0) + 1);
            set.slice(1).forEach((c) => met.set(c, [...(met.get(c) ?? []), at]));
            const key = name(set);
            if (corners.has(key)) continue;
            const pairs = [
              [0, 1],
              [0, 2],
              [0, 3],
              [1, 2],
              [1, 3],
              [2, 3],
            ];
            meetings.set(key, universe.find(at));
            corners.set(key, {
              films: pairs.map(([p, q]) => count(films, [set[p], set[q]])),
              borders: set.map((left) => {
                const three = set.filter((c) => c !== left);
                const border = count(borders, three);
                list[border] ??= [
                  [0, 1],
                  [0, 2],
                  [1, 2],
                ].map(([p, q]) => count(films, [three[p], three[q]]));
                return border;
              }),
            });
          }
        }
    // The skin of a bubble is a sphere of polygons, whose sides have two ends.
    simple &&= [...ends.values()].every((n) => n === 2) && ownCorners - ends.size + met.size === 2;
    return [...met].map(([to, places]) => {
      // The mean of its corners, brought back to a place.
      const y = places.reduce<number[]>((sum, p) => sum.map((v, i) => v + p[i]), [0, 0, 0, 0, 0]);
      return {
        to: { s: to.s, g: to.g },
        film: count(films, [own, to]),
        middle: universe.find(centre(y)),
      };
    });
  });
  const foam = {
    cells: seeds.length,
    films: films.size,
    borders: list,
    corners: [...corners.values()],
    sides,
    meetings,
  };
  // Every border ends in two corners, and the parts of a closed space add up to nothing.
  const closed = foam.borders.length === 2 * foam.corners.length;
  const euler = foam.cells - foam.films + foam.borders.length - foam.corners.length;
  return simple && closed && euler === 0 ? foam : null;
}

/** A sum of light-like vectors has become too short for its last part and its first: the nearest that is one. */
function centre([a, x, y, z, c]: number[]): Light {
  // Of four dimensions (a - c, 2 x), it is made as long as a + c, and then to have the sum 1.
  const long = Math.hypot(a - c, 2 * x, 2 * y, 2 * z);
  return [(1 + (a - c) / long) / 2, x / long, y / long, z / long, (1 - (a - c) / long) / 2];
}

/** The size at which a new bubble at a place just appears between the others. */
export const bud = (universe: Universe, seeds: readonly Seed[], at: Place): number => {
  const y = universe.show(at);
  const others = seeds.flatMap((x) =>
    Array.from({ length: universe.copies }, (_, g) =>
      value(universe.nearness(universe.copy(g, x.at), x.size), y),
    ),
  );
  return universe.bud(at, Math.max(...others));
};

/** How many corners a change has taken away and how many it has made: 2 and 3, or 1 and 4, in a single move. */
export const change = (from: Built, to: Built): [gone: number, made: number] => {
  const lost = (a: Built, b: Built) =>
    [...a.meetings.keys()].filter((k) => !b.meetings.has(k)).length;
  return [lost(from, to), lost(to, from)];
};
