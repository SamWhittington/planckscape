/**
 * Squares for the edges of a map (Brooks, Smith, Stone and Tutte 1940). Each edge is a wire of resistance one,
 * and a battery is put to two cells, the poles. The square of an edge has the voltages of its cells for its
 * lower and upper side, and is as wide as the current through it. Together they tile a cylinder, whose height
 * is the voltage and whose girth is the current of the battery; exp makes a sphere of it.
 */
import type { Vec3 } from '../../kernel/types';
import { dissect, factored, solve, type Factors } from '../../maths/cholesky';
import { centred, centring, crowded, rotation, times, type Lorentz } from '../../maths/lorentz'; // prettier-ignore
import type { TreeMap } from './walk';

/** The edges at each vertex: the vertex to which each leads, and its number. */
export function network({ vertices: n, edges, from, to }: TreeMap) {
  const start = new Int32Array(n + 1);
  for (let e = 0; e < edges; e++) {
    start[from[e] + 1]++;
    start[to[e] + 1]++;
  }
  for (let i = 0; i < n; i++) start[i + 1] += start[i];
  const at = start.slice();
  const [other, edge] = [new Int32Array(2 * edges), new Int32Array(2 * edges)];
  for (let e = 0; e < edges; e++)
    for (const [a, b] of [
      [from[e], to[e]],
      [to[e], from[e]],
    ]) {
      // prettier-ignore
      edge[at[a]] = e;
      other[at[a]++] = b;
    }
  return { n, start, to: other, edge };
}

/** The vertex with the most edges among those that the walk visits about this time, from 0 to 1. */
export function busiest({ edges, vertices, vertexAt, from, to }: TreeMap, time: number): number {
  const degree = new Int32Array(vertices);
  for (let e = 0; e < edges; e++) {
    degree[from[e]]++;
    degree[to[e]]++;
  }
  const middle = Math.min(2 * edges - 1, Math.floor(time * 2 * edges));
  const reach = 3 + (edges >> 12);
  const near = vertexAt.subarray(Math.max(0, middle - reach), middle + reach + 1);
  return near.reduce((a, b) => (degree[b] > degree[a] ? b : a), vertexAt[middle]);
}

/** The network of a map, taken apart once: then any battery costs next to nothing. */
export interface Grid extends Factors {
  /** Where each vertex stands in the order of elimination. */
  rank: Int32Array;
  /** The edges round each face: those of the face f from start[f] on. */
  start: Int32Array;
  border: Int32Array;
}
const grids = new WeakMap<TreeMap, Grid>();
export function gridOf(map: TreeMap): Grid {
  const old = grids.get(map);
  if (old) return old;
  const { n, start, to } = network(map);
  const around = (v: number, hear: (w: number) => void) => {
    for (let k = start[v]; k < start[v + 1]; k++) hear(to[k]);
  };
  // The tree finds its vertices in the order in which they lie: a stretch of them touches the rest at few places.
  const along = new Float64Array(3 * n);
  for (let v = 0; v < n; v++) along[3 * v] = v;
  const order = dissect(n, around, along);
  const rank = new Int32Array(n);
  order.forEach((v, i) => (rank[v] = i));
  const [column, diagonal] = [new Int32Array(n + 1), new Float64Array(n)];
  for (let v = 0; v < n; v++)
    around(v, (w) => {
      if (w !== v) diagonal[rank[v]]++;
      if (rank[w] < rank[v]) column[rank[v] + 1]++;
    });
  for (let i = 0; i < n; i++) column[i + 1] += column[i];
  const at = column.slice();
  const row = new Int32Array(column[n]);
  for (let v = 0; v < n; v++)
    around(v, (w) => {
      if (rank[w] < rank[v]) row[at[rank[v]]++] = rank[w];
    });
  // Voltages have no beginning: one vertex is tied to the earth, through which nothing flows.
  diagonal[n - 1]++;
  const factors = factored(n, column, row, new Float64Array(column[n]).fill(-1), diagonal);
  const grid = { ...factors, rank, ...faces(map) };
  grids.set(map, grid);
  return grid;
}
function faces({ faces, edges, left, right }: TreeMap) {
  const start = new Int32Array(faces + 1);
  for (let e = 0; e < edges; e++) {
    start[left[e] + 1]++;
    start[right[e] + 1]++;
  }
  for (let f = 0; f < faces; f++) start[f + 1] += start[f];
  const at = start.slice();
  const border = new Int32Array(2 * edges);
  for (let e = 0; e < edges; e++) {
    border[at[left[e]]++] = e;
    border[at[right[e]]++] = e;
  }
  return { start, border };
}

/** Steps along the edges from each vertex to this one, and the first edge of one of the shortest ways. */
export function ways(map: TreeMap, source: number) {
  const { n, start, to, edge } = network(map);
  const [distance, nearer, queue] = [0, 1, 2].map(() => new Int32Array(n).fill(-1));
  distance[source] = 0;
  queue[0] = source;
  for (let i = 0, last = 1; i < last; i++)
    for (let k = start[queue[i]]; k < start[queue[i] + 1]; k++) {
      const v = to[k];
      if (distance[v] >= 0) continue;
      distance[v] = distance[queue[i]] + 1;
      nearer[v] = edge[k];
      queue[last++] = v;
    }
  return { distance, nearer };
}

/** Where a pole of the battery touches: at a vertex, or so far along an edge from its first end. */
export type Contact = number | { edge: number; part: number };
/** A piece of an edge that a contact divides: a wire of the resistance `tall`, and so a rectangle that is so high by its width. */
export interface Piece {
  edge: number;
  up: number;
  round: number;
  size: number;
  tall: number;
}

export interface Tiling {
  /** For each edge the middle of its square on the cylinder, up and round it, and the side; the way round is 2π. */
  up: Float64Array;
  round: Float64Array;
  sizes: Float64Array;
  /** The heights of the vertices; where round the faces lie; and the middles of the squares on the ball. */
  height: Float64Array;
  turn: Float64Array;
  places: Float64Array;
  /** What takes the place of the squares of edges that are touched between their ends; these have then the size 0. */
  pieces: Piece[];
  /** The map of the sphere after which the edges have their mean in the middle of the ball. */
  map: Lorentz;
  /** The current of the battery: the girth of the cylinder, whose height is one. */
  current: number;
  /** How far the squares are from closing round the cylinder, as a share of the way round. */
  gap: number;
}

/** From the cylinder to the ball. */
export const placed = (up: number, round: number): Vec3 => {
  const c = 1 / Math.cosh(up);
  return [c * Math.cos(round), c * Math.sin(round), Math.tanh(up)];
};
export function all(
  { up, round }: Pick<Tiling, 'up' | 'round'>,
  out = new Float64Array(3 * up.length),
) {
  for (let e = 0, k = 0; e < up.length; e++, k += 3) {
    const s = Math.exp(up[e]);
    const c = 2 / (s + 1 / s);
    out[k] = c * Math.cos(round[e]);
    out[k + 1] = c * Math.sin(round[e]);
    out[k + 2] = ((s - 1 / s) * c) / 2;
  }
  return out;
}

/** Of so many vertices one tells nearly where half of them lie. */
const SOME = 16;

/** `centre` is a map that is nearly the one to the middle, if there is such: then a millionth of a degree will do, and the equator may lie a little beside the middle. */
export function tile(
  map: TreeMap,
  poles: readonly [Contact, Contact],
  centre?: Lorentz,
  grid = gridOf(map),
): Tiling {
  const { vertices, edges, from, to, left, right, faces } = map;
  const { rank, start, border } = grid;
  // A current of one runs in at the second pole and out at the first. Where that touches an edge at the share s, it runs on
  // from both ends, by 1 − s and s (the principle of superposition).
  const v = new Float64Array(vertices);
  const touched = poles.map((p, i) => {
    const sign = i ? 1 : -1;
    if (typeof p === 'number') v[rank[p]] += sign;
    else {
      v[rank[from[p.edge]]] += sign * (1 - p.part);
      v[rank[to[p.edge]]] += sign * p.part;
    }
    return { ...(typeof p === 'number' ? { edge: -1, part: 0 } : p), sign };
  });
  solve(grid, v);
  const unit = 2 * Math.PI;
  const height = Float64Array.from(rank, (i) => v[i] * unit);
  // Half of the vertices lie below the equator: near the poles 64 bits would not tell them apart.
  const few = (centre ? height.filter((_, i) => i % SOME === 0) : height.slice()).sort();
  const equator = few[few.length >> 1];
  for (let i = 0; i < vertices; i++) height[i] -= equator;
  /** The rise along an edge, by its resistance, at the share s of it: where a contact touches it changes. */
  const rise = (e: number, s: number) => {
    let d = height[to[e]] - height[from[e]];
    for (const { edge, part, sign } of touched)
      if (edge === e) d += unit * sign * (s > part ? -part : 1 - part);
    return d;
  };
  /** The height there. */
  const along = (e: number, s: number) => {
    let h = (1 - s) * height[from[e]] + s * height[to[e]];
    for (const { edge, part, sign } of touched)
      if (edge === e) h += unit * sign * Math.min(s, part) * (1 - Math.max(s, part));
    return h;
  };
  const split = (e: number) => touched[0].edge === e || touched[1].edge === e;
  const level = poles.map((p) => (typeof p === 'number' ? height[p] : along(p.edge, p.part)));

  // Two faces are as far apart as the current through the edges between them.
  const turn = new Float64Array(faces).fill(NaN);
  turn[0] = 0;
  const queue = new Int32Array(faces);
  let gap = 0;
  for (let i = 0, last = 1; i < last; i++) {
    const f = queue[i];
    for (let k = start[f]; k < start[f + 1]; k++) {
      const e = border[k];
      if (left[e] === right[e]) continue;
      const here = left[e] === f;
      const there = here ? right[e] : left[e];
      const flow = split(e) ? rise(e, 1) : height[to[e]] - height[from[e]];
      const value = turn[f] + (here ? flow : -flow);
      if (Number.isNaN(turn[there])) {
        turn[there] = value;
        queue[last++] = there;
      } else {
        const miss = (value - turn[there]) / unit;
        gap = Math.max(gap, Math.abs(miss - Math.round(miss)));
      }
    }
  }

  const [up, round, sizes] = [0, 1, 2].map(() => new Float64Array(edges));
  for (let e = 0; e < edges; e++) {
    const flow = height[to[e]] - height[from[e]];
    sizes[e] = Math.abs(flow);
    up[e] = (height[from[e]] + height[to[e]]) / 2;
    round[e] = turn[left[e]] + flow / 2;
  }
  const pieces = [...new Set(touched.map(({ edge }) => edge))].flatMap((e): Piece[] => {
    if (e < 0) return [];
    const cuts = touched.flatMap(({ edge, part }) => (edge === e ? [part] : []));
    const ends = [0, ...cuts.sort((a, b) => a - b), 1];
    const list = ends.slice(1).map((end, i) => {
      const flow = rise(e, (ends[i] + end) / 2);
      return {
        edge: e,
        up: (along(e, ends[i]) + along(e, end)) / 2,
        round: turn[left[e]] + flow / 2,
        size: Math.abs(flow),
        tall: end - ends[i],
      };
    });
    const most = list.reduce((a, b) => (b.tall > a.tall ? b : a));
    [up[e], round[e], sizes[e]] = [most.up, most.round, 0];
    return list;
  });
  const places = all({ up, round });
  return {
    ...{ up, round, sizes, height, turn, pieces, gap, places },
    current: unit / (level[1] - level[0]),
    map: middled(places, sizes, centre),
  };
}

/** Below this an edge has no current, and no square. */
export const NONE = 1e-9;
/**
 * The map after which the edges have their mean in the middle of the ball. If both contacts touch a part that hangs on the rest by
 * one point, no current flows through the rest: all its edges lie at that point, and if they are half of all there is no such map.
 * Then only those count that have a square.
 */
function middled(places: Float64Array, sizes: Float64Array, near?: Lorentz): Lorentz {
  const list = crowded(places) ? places.filter((_, i) => sizes[Math.floor(i / 3)] > NONE) : places;
  return (near && centring(list, near, 1e-8)) ?? centred(list);
}

/** The middle of the side at which a vertex lies: the mean direction of the squares above it, by the length of an arc. */
export function middleOf(
  { from, to }: TreeMap,
  { height, round, sizes }: Tiling,
  edges: ArrayLike<number>,
  v: number,
): number {
  let [x, y] = [0, 0];
  for (let k = 0; k < edges.length; k++) {
    const e = edges[k];
    if (from[e] === to[e] || height[from[e] === v ? to[e] : from[e]] <= height[v]) continue;
    const share = Math.sin(Math.min(Math.PI, sizes[e]) / 2) + 1e-15;
    x += share * Math.cos(round[e]);
    y += share * Math.sin(round[e]);
  }
  return Math.atan2(y, x);
}

/** Edges, evenly in time, by whose places two tilings of a sphere are compared. */
const MARKS = 1024;
export function marks(places: Float64Array): Float64Array<ArrayBuffer> {
  const out = new Float64Array(3 * MARKS);
  for (let i = 0; i < MARKS; i++) {
    const e = 3 * Math.floor(((i + 0.5) / MARKS) * (places.length / 3));
    for (let k = 0; k < 3; k++) out[3 * i + k] = places[e + k];
  }
  return out;
}

/** The rotation that brings the points nearest to others, by the squares of the distances (Horn 1987). */
export function turnedTo(points: Float64Array, others: Float64Array): Lorentz {
  const s = new Float64Array(9);
  for (let i = 0; i < points.length; i += 3)
    for (let a = 0; a < 3; a++)
      for (let b = 0; b < 3; b++) s[3 * a + b] += points[i + a] * others[i + b];
  const [xx, xy, xz, yx, yy, yz, zx, zy, zz] = s;
  // prettier-ignore
  const K = [
    [xx - yy - zz, xy + yx, zx + xz, yz - zy],
    [xy + yx, yy - xx - zz, yz + zy, zx - xz],
    [zx + xz, yz + zy, zz - xx - yy, xy - yx],
    [yz - zy, zx - xz, xy - yx, xx + yy + zz],
  ];
  // The quaternion is the eigenvector of the greatest eigenvalue: any vector after a high power of K + shift.
  const shift = 2 * Math.hypot(...s);
  let P: Lorentz = K.flatMap((row, i) => row.map((x, j) => x / shift + Number(i === j)));
  for (let k = 0; k < 24; k++) {
    P = times(P, P);
    const size = Math.hypot(...P);
    P = P.map((x) => x / size);
  }
  const best = [0, 1, 2, 3].reduce((i, j) => (P[5 * j] > P[5 * i] ? j : i));
  return rotation(P.slice(4 * best, 4 * best + 4));
}
