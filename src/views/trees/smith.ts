/**
 * Squares for the edges of a map (Brooks, Smith, Stone and Tutte 1940). Each edge is a wire of resistance one,
 * and a battery is put to two cells, the poles. The square of an edge has the voltages of its cells for its
 * lower and upper side, and is as wide as the current through it. Together they tile a cylinder, whose height
 * is the voltage and whose girth is the current of the battery; exp makes a sphere of it.
 */
import type { Vec3 } from '../../kernel/types';
import { centred, rotation, times, type Lorentz } from '../../maths/lorentz';
import type { TreeMap } from './walk';

/** A matrix by rows, less its diagonal, whose entries are the conductances. */
interface Net {
  n: number;
  start: Int32Array;
  to: Int32Array;
  weight: Float64Array;
  diagonal: Float64Array;
  /** Cells whose voltage is given. */
  held: Uint8Array;
  x: Float64Array;
  b: Float64Array;
  r: Float64Array;
}
const net = (
  n: number,
  start: Int32Array,
  to: Int32Array,
  weight: Float64Array,
  diagonal: Float64Array,
  held: Uint8Array,
): Net => ({
  ...{ n, start, to, weight, diagonal, held },
  ...{ x: new Float64Array(n), b: new Float64Array(n), r: new Float64Array(n) },
});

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

/** Four vertices that follow one another become one: the tree finds them in the order in which they lie. */
function coarse(a: Net): Net {
  const n = Math.ceil(a.n / 4);
  const [start, to, weight] = [new Int32Array(n + 1), new Int32Array(a.to.length), new Float64Array(a.to.length)]; // prettier-ignore
  const [diagonal, held] = [new Float64Array(n), new Uint8Array(n).fill(1)];
  const place = new Int32Array(n).fill(-1);
  let m = 0;
  for (let c = 0; c < n; c++) {
    for (let i = 4 * c; i < Math.min(a.n, 4 * c + 4); i++) {
      if (a.held[i]) continue;
      held[c] = 0;
      diagonal[c] += a.diagonal[i];
      for (let k = a.start[i]; k < a.start[i + 1]; k++) {
        if (a.held[a.to[k]]) continue;
        const d = a.to[k] >> 2;
        if (d === c) diagonal[c] -= a.weight[k];
        else {
          if (place[d] < start[c]) {
            place[d] = m;
            to[m++] = d;
          }
          weight[place[d]] += a.weight[k];
        }
      }
    }
    start[c + 1] = m;
  }
  return net(n, start, to.slice(0, m), weight.slice(0, m), diagonal, held);
}

/** The voltages with 0 at one pole and 1 at the other: conjugate gradients, preconditioned by multigrid. */
export function voltages(map: TreeMap, [low, high]: readonly [number, number]) {
  const { n, start, to } = network(map);
  const degree = Float64Array.from({ length: n }, (_, i) => start[i + 1] - start[i]);
  const fine = net(n, start, to, new Float64Array(to.length).fill(1), degree, new Uint8Array(n));
  fine.held[low] = fine.held[high] = 1;
  const levels = [fine];
  while (levels.at(-1)!.n > 60) levels.push(coarse(levels.at(-1)!));

  /** b − A x, or A x with its sign changed where there is no b. */
  const rest = (
    { n, start, to, weight, diagonal, held }: Net,
    x: Float64Array,
    out: Float64Array,
    b?: Float64Array,
  ) => {
    for (let i = 0; i < n; i++) {
      let s = 0;
      if (!held[i]) {
        s = (b ? b[i] : 0) - diagonal[i] * x[i];
        for (let k = start[i]; k < start[i + 1]; k++) s += weight[k] * x[to[k]];
      }
      out[i] = s;
    }
  };
  /** Gauss and Seidel, there and back. */
  const smooth = ({ n, start, to, weight, diagonal, held, x, b }: Net) => {
    for (let q = 0; q < 2 * n; q++) {
      const i = q < n ? q : 2 * n - 1 - q;
      if (held[i]) continue;
      let s = b[i];
      for (let k = start[i]; k < start[i + 1]; k++) s += weight[k] * x[to[k]];
      x[i] = s / diagonal[i];
    }
  };
  const cycle = (k: number) => {
    const a = levels[k];
    a.x.fill(0);
    const c = levels[k + 1];
    if (!c) {
      for (let i = 0; i < 40; i++) smooth(a);
      return;
    }
    smooth(a);
    for (let i = 0; i < (k < 2 ? 1 : 2); i++) {
      rest(a, a.x, a.r, a.b);
      c.b.fill(0);
      for (let j = 0; j < a.n; j++) c.b[j >> 2] += a.r[j];
      cycle(k + 1);
      for (let j = 0; j < a.n; j++) if (!a.held[j]) a.x[j] += 1.6 * c.x[j >> 2];
    }
    smooth(a);
  };

  const { b: r, x: z } = fine;
  const [h, p, q, old] = [0, 1, 2, 3].map(() => new Float64Array(n));
  h[high] = 1;
  const residue = new Float64Array(n);
  rest(fine, h, residue);
  const improve = () => {
    r.set(residue);
    cycle(0);
  };
  improve();
  p.set(z);
  const dot = (a: Float64Array, b: Float64Array) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += a[i] * b[i];
    return s;
  };
  let rz = dot(residue, z);
  const most = rz * 1e-22;
  let steps = 0;
  while (rz > most && steps++ < 400) {
    rest(fine, p, q);
    const a = -rz / dot(p, q);
    old.set(residue);
    for (let i = 0; i < n; i++) {
      h[i] += a * p[i];
      residue[i] += a * q[i];
    }
    improve();
    const now = dot(residue, z);
    const beta = (now - dot(old, z)) / rz;
    rz = now;
    for (let i = 0; i < n; i++) p[i] = z[i] + beta * p[i];
  }
  return { h, steps };
}

export interface Tiling {
  /** For each edge the middle of its square on the cylinder, up and round it, and the side; the way round is 2π. */
  up: Float64Array;
  round: Float64Array;
  sizes: Float64Array;
  /** The heights of the vertices, and the middle of the side at which each lies; where round the faces lie. */
  height: Float64Array;
  middle: Float64Array;
  turn: Float64Array;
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
export function all({ up, round }: Pick<Tiling, 'up' | 'round'>): Float64Array {
  const out = new Float64Array(3 * up.length);
  for (let e = 0; e < up.length; e++) out.set(placed(up[e], round[e]), 3 * e);
  return out;
}

export function tile(map: TreeMap, poles: readonly [number, number]): Tiling {
  const { vertices, edges, from, to, left, right, faces } = map;
  const { h } = voltages(map, poles);
  let current = 0;
  for (let e = 0; e < edges; e++) {
    if (from[e] === poles[0]) current += h[to[e]];
    if (to[e] === poles[0]) current += h[from[e]];
  }
  // Two faces are as far apart as the current through the edges between them.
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
  const w = new Float64Array(faces).fill(NaN);
  w[0] = 0;
  const queue = new Int32Array(faces);
  let gap = 0;
  for (let i = 0, last = 1; i < last; i++) {
    const f = queue[i];
    for (let k = start[f]; k < start[f + 1]; k++) {
      const e = border[k];
      if (left[e] === right[e]) continue;
      const here = left[e] === f;
      const there = here ? right[e] : left[e];
      const flow = h[to[e]] - h[from[e]];
      const value = w[f] + (here ? flow : -flow);
      if (Number.isNaN(w[there])) {
        w[there] = value;
        queue[last++] = there;
      } else {
        const miss = (value - w[there]) / current;
        gap = Math.max(gap, Math.abs(miss - Math.round(miss)));
      }
    }
  }

  const unit = (2 * Math.PI) / current;
  // Half of the vertices lie below the equator: near the poles 64 bits would not tell them apart.
  const equator = Float64Array.from(h).sort()[vertices >> 1];
  const height = h.map((x) => (x - equator) * unit);
  const [up, round, sizes] = [0, 1, 2].map(() => new Float64Array(edges));
  const [x, y] = [new Float64Array(vertices), new Float64Array(vertices)];
  for (let e = 0; e < edges; e++) {
    const flow = (h[to[e]] - h[from[e]]) * unit;
    sizes[e] = Math.abs(flow);
    up[e] = (height[from[e]] + height[to[e]]) / 2;
    round[e] = w[left[e]] * unit + flow / 2;
    // A vertex is as wide as the squares above it: the mean direction of an arc is that of its middle.
    const v = flow > 0 ? from[e] : to[e];
    const share = Math.sin(sizes[e] / 2) + 1e-15;
    x[v] += share * Math.cos(round[e]);
    y[v] += share * Math.sin(round[e]);
  }
  return {
    ...{ up, round, sizes, height, current, gap },
    middle: x.map((_, v) => Math.atan2(y[v], x[v])),
    turn: w.map((_, f) => w[f] * unit),
    map: centred(all({ up, round })),
  };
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
