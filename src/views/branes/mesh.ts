import {
  coreOf,
  distance,
  pace,
  pair,
  periodsAt,
  type Fibration,
  type Stack,
  type Vec,
} from './fibre';

import { areaOf, flip, next, turned, type Flat, type Net } from '../../surface/net';

/** The net with its corners on the sphere: branes first. */
export interface Mesh extends Net {
  places: Float64Array;
}
/** How fine a net is: the longest edge where the radius of the whole is 1, and the most that τ goes along one. */
export interface Fineness {
  long: number;
  shift: number;
  short: number;
  /** How long edges may be that go round branes, by how far these are: without it as precision asks for. */
  round?: number;
}

const MOST = 6000;
/**
 * Corners on all branes and wherever the metric needs them, joined after Delaunay on the sphere: the metric
 * is a multiple of the sphere's, so that such triangles are well shaped in it too. Edges have the
 * lengths of the metric, in units in which the whole has the area 4π.
 */
export function meshOf(m: Fibration, branes: readonly Stack[], fine: Fineness): Mesh {
  const places = new Float64Array(3 * MOST);
  const mesh: Mesh = {
    n: 0,
    faces: 0,
    from: new Int32Array(6 * MOST),
    twin: new Int32Array(6 * MOST),
    length: new Float64Array(6 * MOST),
    within: new Int32Array(0),
    weights: new Float64Array(0),
    places,
  };
  const { from, twin } = mesh;
  const pairs = new Float64Array(4 * MOST);
  const put = (p: Vec) => (places.set(p, 3 * mesh.n), pair(p, pairs, 4 * mesh.n), mesh.n++);
  const at = (i: number): Vec => [places[3 * i], places[3 * i + 1], places[3 * i + 2]];
  const link = (a: number, b: number) => ((twin[a] = b), (twin[b] = a));

  const settle = (dirty: number[]) => {
    while (dirty.length) {
      const h = dirty.pop()!;
      const t = twin[h];
      const [h1, t1] = [next(h), next(t)];
      const [c, d] = [from[next(h1)], from[next(t1)]];
      if (c === d) continue;
      // Is d within the circle through the others? Seen from d, with near and far exchanged, that circle is a line.
      const o = pairs.subarray(4 * d);
      const [p, q, r] = [from[h], from[t], c].map((v): Flat => {
        const [x, y] = seen(o, pairs.subarray(4 * v));
        const n = x * x + y * y;
        return n < 1e30 ? [x / n, y / n] : [0, 0];
      });
      const wide = Math.hypot(q[0] - p[0], q[1] - p[1]) * Math.hypot(r[0] - p[0], r[1] - p[1]);
      if (-turned(p, q, r) <= 1e-9 * wide) continue;
      flip(mesh, h);
      dirty.push(next(h), next(next(h)), next(t), next(next(t)));
    }
  };
  /** A corner more in the triangle f. */
  const inside = (f: number, p: Vec) => {
    const v = put(p);
    const [a, b, c] = [from[3 * f], from[3 * f + 1], from[3 * f + 2]];
    const [B, C] = [twin[3 * f + 1], twin[3 * f + 2]];
    const [g, k] = [mesh.faces, mesh.faces + 1];
    mesh.faces += 2;
    from.set([a, b, v], 3 * f);
    from.set([b, c, v], 3 * g);
    from.set([c, a, v], 3 * k);
    link(3 * g, B);
    link(3 * k, C);
    link(3 * f + 1, 3 * g + 2);
    link(3 * g + 1, 3 * k + 2);
    link(3 * k + 1, 3 * f + 2);
    settle([3 * f, 3 * g, 3 * k]);
  };
  /** The place at the share s of the way along an edge. */
  const along = (h: number, s: number): Vec => {
    const [i, j] = [3 * from[h], 3 * from[twin[h]]];
    const x = places[i] * (1 - s) + places[j] * s;
    const y = places[i + 1] * (1 - s) + places[j + 1] * s;
    const z = places[i + 2] * (1 - s) + places[j + 2] * s;
    const n = Math.hypot(x, y, z);
    return [x / n, y / n, z / n];
  };
  // A corner on an edge: put into one of its triangles, after which Delaunay turns the edge.
  const split = (h: number, s: number) => inside((h / 3) | 0, along(h, s));

  // An octahedron in general position, whose corners go to the nearest branes.
  const taken = new Set<number>();
  const first: Vec[] = [];
  const [c1, s1, c2, s2] = [0.8, 0.6, 0.28, 0.96];
  for (const [i, sign] of [
    [0, 1],
    [1, 1],
    [0, -1],
    [1, -1],
    [2, 1],
    [2, -1],
  ]) {
    const e = [0, 0, 0];
    e[i] = sign;
    const [x, y, z] = [c1 * e[0] - s1 * e[1], s1 * e[0] + c1 * e[1], e[2]];
    const p: Vec = [x, c2 * y - s2 * z, s2 * y + c2 * z];
    const near = branes.map((b, k) => [distance(b.at, p), k]).sort((a, b) => a[0] - b[0])[0];
    if (near && near[0] < 0.35 && !taken.has(near[1])) {
      taken.add(near[1]);
      first.push(branes[near[1]].at);
    } else first.push(p);
  }
  first.forEach(put);
  mesh.faces = 8;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    from.set([i, j, 4], 3 * i);
    from.set([j, i, 5], 12 + 3 * i);
    link(3 * i, 12 + 3 * i);
    link(3 * i + 1, 3 * j + 2);
    link(12 + 3 * j + 1, 12 + 3 * i + 2);
  }
  settle(Array.from({ length: 24 }, (_, i) => i));

  const special = new Map<number, Stack>();
  first.forEach((p, i) => {
    const b = branes.find((b) => b.at === p);
    if (b) special.set(i, b);
  });
  branes.forEach((b, k) => {
    if (taken.has(k)) return;
    let best = 0;
    let most = -Infinity;
    places.set(b.at, 3 * mesh.n);
    const o = mesh.n;
    for (let f = 0; f < mesh.faces; f++) {
      const [x, y, z] = [from[3 * f], from[3 * f + 1], from[3 * f + 2]];
      const least = Math.min(side(places, x, y, o), side(places, y, z, o), side(places, z, x, o));
      if (least > most) [best, most] = [f, least];
    }
    special.set(mesh.n, b);
    inside(best, b.at);
  });

  const q = new Float64Array(4);
  /** How the length grows from a brane outwards: as the power 1/reach of the way on the sphere. */
  const reach = (b: Stack | undefined) => (b && !b.cusp ? 12 / (12 - b.count) : 1);
  let unit = 1;
  const painted = branes.some((b) => b.cusp);
  /** Cuts edges until each is short enough. What was found short enough once stays so. */
  const refine = (long: number, shift: number, short: number, round = 1) => {
    const good = new Set<number>();
    for (let pass = 0, cut = true; cut && pass < 40; pass++) {
      cut = false;
      const edges = 3 * mesh.faces;
      for (let h = 0; h < edges && mesh.n < MOST - 1; h++) {
        const t = twin[h];
        if (t < h) continue;
        const [i, j] = [from[h], from[t]];
        const key = i < j ? i * MOST + j : j * MOST + i;
        if (good.has(key)) continue;
        const [A, B] = [special.get(i), special.get(j)];
        const angle = distance(at(i), at(j)) / 2;
        const share = A && B ? 0.5 : A ? 0.5 ** reach(A) : B ? 1 - 0.5 ** reach(B) : 0.5;
        const p = along(h, share);
        // How near the edge comes to branes other than the one at its end, or the one that it goes round.
        const middle = along(h, 0.5);
        let [first, second] = [Infinity, 9];
        for (const b of branes) {
          const d = distance(b.at, middle);
          if (d < first) [first, second] = [d, Math.min(first, 9)];
          else if (d < second) second = d;
        }
        const [speed, turn] = pace(m, pair(p, q));
        const s = A ? share : B ? 1 - share : 0;
        const l = speed * unit * angle * (A || B ? 2 * reach(A ?? B) * s : 1);
        const far = turn * angle * (A || B ? 2 * s : 1);
        // Where colours change they must also be seen to change evenly on the way to a stack.
        const uneven = far > shift || (painted && !A && !B && angle > 0.4 * round * first);
        if (!((A && B) || angle > Math.min(0.5, 0.45 * round * second) || l > long || (uneven && l > short))) {
          good.add(key);
          continue;
        } // prettier-ignore
        split(h, share);
        cut = true;
      }
    }
  };
  const measure = () => lengths(m, branes, mesh, pairs, (v) => special.get(v), unit);
  // Coarsely, for the size of the whole.
  refine(Infinity, 1.5, 0, fine.round);
  measure();
  unit = Math.sqrt((4 * Math.PI) / areaOf(mesh));
  refine(fine.long, fine.shift, fine.short, fine.round);
  measure();
  // Branes first.
  const order = new Int32Array(mesh.n);
  const specials = branes.map((b) => [...special].find(([, x]) => x === b)![0]);
  const isSpecial = new Set(specials);
  let k = specials.length;
  specials.forEach((v, i) => (order[v] = i));
  for (let v = 0; v < mesh.n; v++) if (!isSpecial.has(v)) order[v] = k++;
  const sorted = new Float64Array(3 * mesh.n);
  for (let v = 0; v < mesh.n; v++) sorted.set(at(v), 3 * order[v]);
  const size = 3 * mesh.faces;
  return {
    n: mesh.n,
    faces: mesh.faces,
    from: from.slice(0, size).map((v) => order[v]),
    twin: twin.slice(0, size),
    length: mesh.length.slice(0, size),
    within: new Int32Array(0),
    weights: new Float64Array(0),
    places: sorted,
  };
}
/** Gives the edges of a net the lengths of the metric, times `unit`. */
function lengths(
  m: Fibration,
  branes: readonly Stack[],
  { from, twin, faces, length, places }: Mesh,
  pairs: Float64Array,
  special: (v: number) => Stack | undefined,
  unit: number,
): void {
  for (let h = 0; h < 3 * faces; h++) {
    const t = twin[h];
    if (t < h) continue;
    const [i, j] = [3 * from[h], 3 * from[t]];
    const [a, b] = [special(from[h]), special(from[t])];
    const [x, y, z] = [0, 1, 2].map((k) => places[i + k] + places[j + k]);
    const n = Math.hypot(x, y, z);
    const middle: Vec = [x / n, y / n, z / n];
    const near = branes.reduce((x, y) => (distance(y.at, middle) < distance(x.at, middle) ? y : x));
    const [p, q] = [pairs.subarray(4 * from[h]), pairs.subarray(4 * from[t])];
    const l = unit * (a || b ? spoke(m, (a ?? b)!, a ? q : p) : lengthOf(m, near, p, q));
    length[h] = length[t] = l;
  }
}

/** No brane goes further than this while a net goes with it, on the sphere. */
const FAR = 0.15;
/** Places so near to branes go with them, and others less and less. */
const REACH = 0.4;
/**
 * The same net a moment later: its corners on branes go with these, and the others along with those that are near. Each new net
 * has other corners, and so its own small errors; on one that goes along they hardly change, and nothing flickers. Nothing
 * comes back if the net would fold, or the branes are not those of before. The branes come in the order of its corners.
 */
export function carried(
  mesh: Mesh,
  before: readonly Stack[],
  m: Fibration,
  now: readonly Stack[],
): { mesh: Mesh; branes: Stack[] } | null {
  if (now.length !== before.length) return null;
  const left = new Set(now);
  const branes = before.map((b) => {
    let [best, least]: [Stack | null, number] = [null, FAR];
    for (const x of left) {
      const d = distance(x.at, b.at);
      if (d < least && x.count === b.count && x.fibre === b.fibre) [best, least] = [x, d];
    }
    if (best) left.delete(best);
    return best;
  });
  if (branes.includes(null)) return null;
  const list = branes as Stack[];
  const places = mesh.places.slice();
  const pairs = new Float64Array(4 * mesh.n);
  for (let v = 0; v < mesh.n; v++) {
    const at = 3 * v;
    const p: Vec = [places[at], places[at + 1], places[at + 2]];
    let to: Vec;
    if (v < list.length) to = list[v].at;
    else {
      // A mean over the branes, by the third power of their nearness (Shepard 1968).
      let [all, x, y, z] = [1 / REACH ** 3, 0, 0, 0];
      before.forEach((b, k) => {
        const w = 1 / Math.max(1e-9, distance(b.at, p)) ** 3;
        all += w;
        x += w * (list[k].at[0] - b.at[0]);
        y += w * (list[k].at[1] - b.at[1]);
        z += w * (list[k].at[2] - b.at[2]);
      });
      const q = [p[0] + x / all, p[1] + y / all, p[2] + z / all];
      const n = Math.hypot(...q);
      to = [q[0] / n, q[1] / n, q[2] / n];
    }
    places.set(to, at);
    pair(to, pairs, 4 * v);
  }
  const { from } = mesh;
  for (let h = 0; h < from.length; h += 3)
    if (!(side(places, from[h], from[h + 1], from[h + 2]) > 1e-6)) return null;
  const next = { ...mesh, places, length: new Float64Array(mesh.length.length) };
  lengths(m, list, next, pairs, (v) => list[v], 1);
  const unit = Math.sqrt((4 * Math.PI) / areaOf(next));
  for (let h = 0; h < next.length.length; h++) next.length[h] *= unit;
  return { mesh: next, branes: list };
}
/** On which side of the great circle from a to b the place c is. */
const side = (p: Float64Array, a: number, b: number, c: number): number => {
  const [x, y, z] = [3 * a, 3 * b, 3 * c];
  const v = [
    p[x + 1] * p[y + 2] - p[x + 2] * p[y + 1],
    p[x + 2] * p[y] - p[x] * p[y + 2],
    p[x] * p[y + 1] - p[x + 1] * p[y],
  ];
  return (v[0] * p[z] + v[1] * p[z + 1] + v[2] * p[z + 2]) / Math.hypot(v[0], v[1], v[2]);
};
/** Places and weights after Gauss and Legendre on the interval from 0 to 1. */
function gauss(n: number): [number, number][] {
  return Array.from({ length: n }, (_, i) => {
    let x = Math.cos((Math.PI * (i + 0.75)) / (n + 0.5));
    let slope = 1;
    for (let k = 0; k < 20; k++) {
      let [p, q] = [1, 0];
      for (let j = 1; j <= n; j++) [p, q] = [((2 * j - 1) * x * p - (j - 1) * q) / j, p];
      slope = (n * (x * p - q)) / (x * x - 1);
      x -= p / slope;
    }
    return [(1 - x) / 2, 1 / ((1 - x * x) * slope * slope)] as [number, number];
  });
}
const SMOOTH = gauss(6);
const SHARP = gauss(14);
const INWARDS = SHARP.toReversed();
/** Powers of the way that make the periods smooth at the end of an edge where branes sit. */
const POWER: Record<number, number> = { 2: 6, 3: 4, 4: 3, 6: 2, 8: 3, 9: 4, 10: 6 };

const w = new Float64Array(4);
const p = new Float64Array(4);
const q = new Float64Array(4);
/** What is gathered along a way: ∫w₁dz, ∫w₂dz, ∫|w₁dz|, ∫√τ₂|w₁dz|, and τ at its first and last place. */
const sums = new Float64Array(6);
let first: Flat = [0, 0];
let last: Flat = [0, 0];

/**
 * Integrates the periods over ways seen from a point o of the sphere, where ξ = tan(half the angle) e^{iφ}:
 * `way` gives ξ and dξ/dx at x from 0 to 1. The basis of the lattice is carried along. Nearer to o than its
 * `core` the periods grow as |ξ| to the power −`steep`.
 */
function gather(
  m: Fibration,
  o: Float64Array,
  nodes: [number, number][],
  way: (x: number) => readonly [number, number, number, number],
  start?: (w: Float64Array) => void,
  steep = 0,
  core = 0,
): void {
  sums.fill(0);
  let started = false;
  nodes.forEach(([x, weight]) => {
    const [xi, eta, da, db] = way(x);
    const out = Math.max(1, core / Math.hypot(xi, eta));
    const [a, b] = [xi * out, eta * out];
    const s = 1 / Math.sqrt(1 + a * a + b * b);
    // o + ξ o′ with o′ = (−v̄, ū), where v is real.
    q[0] = s * (o[0] - a * o[2]);
    q[1] = s * (o[1] - b * o[2]);
    q[2] = s * (o[2] + a * o[0] + b * o[1]);
    q[3] = s * (b * o[0] - a * o[1]);
    periodsAt(m, q, p);
    if (out > 1) for (let k = 0; k < 4; k++) p[k] *= out ** steep;
    if (!started) {
      w.set(p);
      start?.(w);
    } else {
      // The same basis as at the place before: compared at equal area, its numbers are whole.
      const r = 1 / Math.sqrt((p[0] * p[3] - p[1] * p[2]) * (w[0] * w[3] - w[1] * w[2]));
      const k1 = Math.round((w[0] * p[3] - w[1] * p[2]) * r);
      const k2 = Math.round((p[0] * w[1] - p[1] * w[0]) * r);
      const l1 = Math.round((w[2] * p[3] - w[3] * p[2]) * r);
      const l2 = Math.round((p[0] * w[3] - p[1] * w[2]) * r);
      // Between branes too close to be told apart it may be lost; so near to them it makes no difference.
      if (k1 * l2 - k2 * l1 !== 1) return;
      w.set([k1 * p[0] + k2 * p[2], k1 * p[1] + k2 * p[3], l1 * p[0] + l2 * p[2], l1 * p[1] + l2 * p[3]]); // prettier-ignore
    }
    const [dr, di] = [weight * s * s * da, weight * s * s * db];
    sums[0] += w[0] * dr - w[1] * di;
    sums[1] += w[0] * di + w[1] * dr;
    sums[2] += w[2] * dr - w[3] * di;
    sums[3] += w[2] * di + w[3] * dr;
    const n = w[0] * w[0] + w[1] * w[1];
    const mass = Math.sqrt(n) * Math.hypot(dr, di);
    last = [(w[2] * w[0] + w[3] * w[1]) / n, (w[3] * w[0] - w[2] * w[1]) / n];
    if (!started) first = last;
    started = true;
    sums[4] += mass;
    sums[5] += Math.sqrt(last[1]) * mass;
  });
}
/**
 * ∫w₁dz and ∫w₂dz along any way give the distance of its ends exactly where τ does not change, as
 * d² = Im(Ī₁ I₂). Where τ goes by the hyperbolic distance h it is less by h²/96 of it, up to the
 * fourth order. Of the whole way from 0 to 1 the last places seen are only `seen`.
 */
const chord = (seen: number): number => {
  const shift = ((last[0] - first[0]) ** 2 + (last[1] - first[1]) ** 2) / (first[1] * last[1] * seen ** 2); // prettier-ignore
  return Math.sqrt(sums[0] * sums[3] - sums[1] * sums[2]) * (1 - shift / 96);
};
/** The place of a pair seen from o, as ξ. */
const seen = (o: Float64Array, a: ArrayLike<number>): Flat => {
  // (o × a) / ⟨o, a⟩, where the last parts of both pairs are real.
  const [x, y] = [o[0] * a[2] - a[0] * o[2], o[1] * a[2] - a[1] * o[2]];
  const [u, v] = [o[0] * a[0] + o[1] * a[1] + o[2] * a[2], o[0] * a[1] - o[1] * a[0]];
  const n = u * u + v * v;
  return [(x * u + y * v) / n, (y * u - x * v) / n];
};
/** The distance of two points near each other; `near` are the nearest branes. */
export function lengthOf(
  m: Fibration,
  near: Stack,
  a: ArrayLike<number>,
  b: ArrayLike<number>,
): number {
  const o = pair(near.at);
  const steep = near.cusp ? 0 : near.count / 12;
  const [A, B] = [seen(o, a), seen(o, b)];
  const away = Math.min(Math.hypot(...A), Math.hypot(...B));
  if (Math.hypot(A[0] - B[0], A[1] - B[1]) < 0.4 * away) {
    const [x, y] = [B[0] - A[0], B[1] - A[1]];
    gather(m, o, SMOOTH, (s) => [A[0] + s * x, A[1] + s * y, x, y], undefined, steep, coreOf(near));
    return chord(SMOOTH.at(-1)![0] - SMOOTH[0][0]);
  }
  // Round the branes along a spiral, on which the periods are smooth.
  const [r, f] = [Math.log(Math.hypot(...A)), Math.atan2(A[1], A[0])];
  const grow = Math.log(Math.hypot(...B)) - r;
  const angle = Math.atan2(A[0] * B[1] - A[1] * B[0], A[0] * B[0] + A[1] * B[1]);
  gather(
    m,
    o,
    SHARP,
    (s) => {
      const e = Math.exp(r + s * grow);
      const [x, y] = [e * Math.cos(f + s * angle), e * Math.sin(f + s * angle)];
      return [x, y, x * grow - y * angle, x * angle + y * grow];
    },
    undefined,
    steep,
    coreOf(near),
  );
  return chord(SHARP.at(-1)![0] - SHARP[0][0]);
}
/** The distance of a point near branes from them. Where τ → i∞ the way out is straight, and ∫√τ₂|w₁dz| long. */
export function spoke(m: Fibration, stack: Stack, a: ArrayLike<number>): number {
  const o = pair(stack.at);
  const [x, y] = seen(o, a);
  const power = stack.cusp ? 3 : (POWER[stack.count] ?? 5);
  const way = (s: number) => {
    const [t, d] = [s ** power, power * s ** (power - 1)];
    return [t * x, t * y, d * x, d * y] as const;
  };
  if (stack.cusp) {
    gather(m, o, SHARP, way, shortest, stack.count > 6 ? 0.5 : 0, coreOf(stack));
    return (Math.hypot(sums[0], sums[1]) * sums[5]) / sums[4];
  }
  gather(m, o, INWARDS, way, undefined, stack.count / 12, coreOf(stack));
  return chord(SHARP.at(-1)![0] ** power - SHARP[0][0] ** power);
}
/** A basis of the same lattice whose first period is the shortest (Gauss). */
function shortest(w: Float64Array): void {
  for (let i = 0; i < 60; i++) {
    const n = w[0] * w[0] + w[1] * w[1];
    const k = Math.round((w[2] * w[0] + w[3] * w[1]) / n);
    w[2] -= k * w[0];
    w[3] -= k * w[1];
    if (w[2] * w[2] + w[3] * w[3] >= n * (1 - 1e-12)) return;
    w.set([w[2], w[3], -w[0], -w[1]]);
  }
}
