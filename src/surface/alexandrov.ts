import { areaOf, missing, next, turn, type Net } from './net';

/**
 * The convex body with a given surface (Alexandrov 1942), by the way of Bobenko and Izmestiev, math/0609447.
 * Pyramids stand on all triangles and meet in one apex; the unknowns are the distances r of the corners from it.
 * Round each r the pyramids leave a gap κ. At first all r are equal and large, and κ is nearly the angle that is
 * missing at the corner; then all gaps are closed in proportion, and on the whole way the body is convex. Which
 * triangles there are follows from r: they are those of Delaunay with the weights r².
 */
export interface Solution {
  net: Net;
  r: Float64Array;
  /** The largest gap left, in radians. */
  gap: number;
  steps: number;
}

export function close(from: Net, places: Float64Array): Solution | null {
  const { n } = from;
  const copy = (net: Net) => ({
    ...net,
    from: net.from.slice(),
    twin: net.twin.slice(),
    length: net.length.slice(),
    within: net.within.slice(),
    weights: net.weights.slice(),
  });
  const net = copy(from);
  const pyramids = new Pyramids(net);
  const matrix = new Sparse(net, dissect(net, places));
  let r = new Float64Array(n);
  let steps = 0;
  const stand = (now: Float64Array) => now.every((x) => x > 0) && pyramids.stand(now);
  const back = (kept: Net) => {
    for (const key of ['from', 'twin', 'length', 'within', 'weights'] as const)
      net[key].set(kept[key]);
  };
  const angle = missing(net);
  const rest = new Float64Array(n);
  /** How far the gaps are from the share t of what is missing. */
  const off = (t: number): [most: number, all: number] => {
    let [most, all] = [0, 0];
    for (let i = 0; i < n; i++) {
      rest[i] = t * angle[i] - pyramids.gap[i];
      most = Math.max(most, Math.abs(rest[i]));
      all += rest[i] ** 2;
    }
    return [most, all];
  };
  // Seen from far away the gaps are together 1 − A/4πr² of all that is missing.
  const size = Math.sqrt(areaOf(net) / (4 * Math.PI));
  let t = 0.9;
  for (let k = 0; ; k++, t = 1 - (1 - t) / 3) {
    if (k > 20) return null;
    r.fill(size / Math.sqrt(1 - t));
    if (stand(r)) break;
    back(from);
  }
  const floor = new Float64Array(n);
  /** Where the way is known to be right, and how far the next stride shrinks the gaps. */
  let sure: { net: Net; r: Float64Array<ArrayBuffer>; t: number } | null = null;
  let shrink = SHRINK;
  stride: for (;;) {
    // Newton's method, in shorter steps where a full one would sink a corner: each must stay out by half of what it
    // is out now or shall be, whichever is less (as Kitagawa, Mérigot and Thibert do for optimal transport).
    let [most, all] = off(t);
    for (let i = 0; i < n; i++)
      floor[i] = Math.min(angle[i] - pyramids.gap[i], (1 - t) * angle[i]) / 2;
    const good = Math.max(1e-10, 3e-3 * t);
    const enough = steps + PATIENCE;
    while (most > good) {
      const step = matrix.solve(pyramids, r, rest);
      const kept = copy(net);
      for (let part = 1; ; part /= 2) {
        if (steps++ > MOST) return null;
        if (sure && steps > enough) {
          // The stride was too long: back, and a shorter one. Short enough, each arrives.
          back(sure.net);
          shrink = Math.sqrt(shrink);
          [r, t] = [sure.r, further(sure.t, shrink)];
          stand(r);
          continue stride;
        }
        // In r², in which moving the apex is a linear change that leaves all triangles as they are.
        const now = r.map((x, i) => Math.sqrt(x * (x + 2 * part * step[i])));
        if (stand(now) && floor.every((x, i) => angle[i] - pyramids.gap[i] >= x)) {
          const [m, a] = off(t);
          if (a < all) {
            [r, most, all] = [now, m, a];
            break;
          }
        }
        back(kept);
      }
    }
    // Where all gaps close the apex may be anywhere: one stops while they still say where it is.
    if (t <= LAST) break;
    sure = { net: copy(net), r, t };
    t = further(t, shrink);
  }
  return { net, r, gap: Math.max(...pyramids.gap.map(Math.abs)), steps };
}
const LAST = 1e-8;
const SHRINK = 0.1;
const MOST = 1500;
/** A stride that takes more steps than this will hardly arrive. */
const PATIENCE = 60;
/** The next share of the gaps: that much smaller, or, where nearly all is open, that much further from 1. */
const further = (t: number, shrink: number) =>
  Math.max(LAST, t * shrink, t > 0.9 ? 1 - (1 - t) / shrink : 0);

/** What the pyramids over the triangles are, for given r. */
class Pyramids {
  readonly gap: Float64Array;
  /** Cotangent of the angle between a pyramid's base and its side over each half-edge, and that side's height squared. */
  readonly lean: Float64Array;
  readonly tall: Float64Array;
  private readonly angle: Float64Array;

  constructor(private readonly net: Net) {
    this.gap = new Float64Array(net.n);
    const E = 3 * net.faces;
    this.lean = new Float64Array(E);
    this.tall = new Float64Array(E);
    this.angle = new Float64Array(E);
  }

  /** Finds the triangles that go with r, and the gaps; false if a corner would sink into the body. */
  stand(r: Float64Array): boolean {
    const { net, lean, gap, angle } = this;
    const { from, twin, faces } = net;
    for (let f = 0; f < faces; f++) if (!this.raise(f, r)) return false;
    const list: number[] = [];
    for (let h = 0; h < 3 * faces; h++)
      if (h < twin[h] && lean[h] + lean[twin[h]] < 0) list.push(h);
    let turns = 0;
    while (list.length) {
      const h = list.pop()!;
      const t = twin[h];
      if (lean[h] + lean[t] > -1e-9) continue;
      // It may not be possible yet; perhaps once its neighbours have been turned.
      if (!turn(net, h)) continue;
      if (++turns > 50 * faces) return false;
      if (!this.raise((h / 3) | 0, r) || !this.raise((t / 3) | 0, r)) return false;
      list.push(next(h), next(next(h)), next(t), next(next(t)));
    }
    gap.fill(2 * Math.PI);
    for (let h = 0; h < 3 * faces; h++) {
      if (lean[h] + lean[twin[h]] < -1e-6) return false;
      gap[from[h]] -= angle[h];
    }
    return true;
  }

  private raise(f: number, r: Float64Array): boolean {
    const { from, length } = this.net;
    const h = 3 * f;
    const [a, b, c] = [r[from[h]], r[from[h + 1]], r[from[h + 2]]];
    const [l, m, k] = [length[h], length[h + 1], length[h + 2]];
    // The triangle in a plane, its corners at (0, 0), (l, 0) and (x, y), and the apex above (p, q).
    const x = (l * l + k * k - m * m) / (2 * l);
    const y = Math.sqrt(k * k - x * x);
    const p = ((a - b) * (a + b) + l * l) / (2 * l);
    const q = ((a - c) * (a + c) + k * k - 2 * x * p) / (2 * y);
    const high = a * a - p * p - q * q;
    if (!(high > 0) || !(y > 0)) return false;
    const H = Math.sqrt(high);
    const sides = [q, ((x - l) * q - y * (p - l)) / m, (y * p - x * q) / k];
    const area = l * y;
    // Between the two sides that meet in the edge from a corner to the apex.
    const between = (R: number, dot: number, u: number, v: number) =>
      Math.atan2((area * H) / R, dot - (u * v) / (R * R));
    const [B, C] = [
      [l * (l - p), (l - x) * (l - p) + y * q],
      [x * (x - p) + y * (y - q), (x - l) * (x - p) + y * (y - q)],
    ];
    this.angle[h] = between(a, l * x, l * p, x * p + y * q);
    this.angle[h + 1] = between(b, l * (l - x), B[0], B[1]);
    this.angle[h + 2] = between(c, x * (x - l) + y * y, C[0], C[1]);
    for (let i = 0; i < 3; i++) {
      this.lean[h + i] = sides[i] / H;
      this.tall[h + i] = high + sides[i] ** 2;
    }
    return true;
  }
}

/** An order in which to eliminate the corners: those that separate the two halves of a part come last. */
function dissect({ n, faces, from, twin }: Net, places: Float64Array): Int32Array {
  const near: number[][] = Array.from({ length: n }, () => []);
  for (let h = 0; h < 3 * faces; h++) near[from[h]].push(from[twin[h]]);
  const order: number[] = [];
  const mark = new Int32Array(n);
  let marks = 0;
  const part = (list: number[]) => {
    if (list.length < 12) return void order.push(...list);
    const wide = [0, 1, 2].map((k) => {
      const all = list.map((i) => places[3 * i + k]);
      return Math.max(...all) - Math.min(...all);
    });
    const k = wide.indexOf(Math.max(...wide));
    const sorted = [...list].sort((a, b) => places[3 * a + k] - places[3 * b + k]);
    const half = sorted.length >> 1;
    const [low, high] = [sorted.slice(0, half), sorted.slice(half)];
    marks++;
    for (const i of high) mark[i] = marks;
    const wall = low.filter((i) => near[i].some((j) => mark[j] === marks));
    const walls = new Set(wall);
    part(low.filter((i) => !walls.has(i)));
    part(high);
    order.push(...wall);
  };
  part(Array.from({ length: n }, (_, i) => i));
  return Int32Array.from(order);
}

/** The derivatives of the gaps by r, a symmetric matrix as sparse as the net, and its solution by L D Lᵀ (Davis 2005). */
class Sparse {
  private readonly rank: Int32Array;

  constructor(
    private readonly net: Net,
    private readonly order: Int32Array,
  ) {
    this.rank = new Int32Array(net.n);
    order.forEach((v, i) => (this.rank[v] = i));
  }

  solve({ lean, tall }: Pyramids, r: Float64Array, b: Float64Array): Float64Array {
    const { net, rank, order } = this;
    const { n, from, twin, length } = net;
    const E = 3 * net.faces;
    const start = new Int32Array(n + 1);
    const row = new Int32Array(E / 2);
    const value = new Float64Array(E / 2);
    const D = new Float64Array(n);
    for (let h = 0; h < E; h++) {
      const [i, j] = [rank[from[h]], rank[from[twin[h]]]];
      if (i < j) start[j + 1]++;
    }
    for (let k = 0; k < n; k++) start[k + 1] += start[k];
    const fill = start.slice();
    for (let h = 0; h < E; h++) {
      const [i, j] = [rank[from[h]], rank[from[twin[h]]]];
      const [x, y] = [r[from[h]], r[from[twin[h]]]];
      const v = ((lean[h] + lean[twin[h]]) * x * y) / (length[h] * tall[h]);
      D[i] -= (v * (x * x + y * y - length[h] ** 2)) / (2 * x * y);
      if (i === j) D[i] += v;
      if (i >= j) continue;
      row[fill[j]] = i;
      value[fill[j]++] = v;
    }
    const parent = new Int32Array(n).fill(-1);
    const flag = new Int32Array(n);
    const count = new Int32Array(n);
    for (let k = 0; k < n; k++) {
      flag[k] = k;
      for (let p = start[k]; p < start[k + 1]; p++)
        for (let i = row[p]; flag[i] !== k; i = parent[i]) {
          if (parent[i] < 0) parent[i] = k;
          count[i]++;
          flag[i] = k;
        }
    }
    const column = new Int32Array(n + 1);
    for (let k = 0; k < n; k++) column[k + 1] = column[k] + count[k];
    const L = new Float64Array(column[n]);
    const at = new Int32Array(column[n]);
    count.fill(0);
    flag.fill(-1);
    const Y = new Float64Array(n);
    const pattern = new Int32Array(n);
    for (let k = 0; k < n; k++) {
      let top = n;
      flag[k] = k;
      for (let p = start[k]; p < start[k + 1]; p++) {
        let i = row[p];
        Y[i] += value[p];
        let m = 0;
        for (; flag[i] !== k; i = parent[i]) {
          pattern[m++] = i;
          flag[i] = k;
        }
        while (m > 0) pattern[--top] = pattern[--m];
      }
      for (; top < n; top++) {
        const i = pattern[top];
        const y = Y[i];
        Y[i] = 0;
        const stop = column[i] + count[i];
        for (let p = column[i]; p < stop; p++) Y[at[p]] -= L[p] * y;
        const l = y / D[i];
        D[k] -= l * y;
        at[stop] = k;
        L[stop] = l;
        count[i]++;
      }
    }
    const x = new Float64Array(n);
    for (let k = 0; k < n; k++) x[k] = b[order[k]];
    for (let k = 0; k < n; k++)
      for (let p = column[k]; p < column[k + 1]; p++) x[at[p]] -= L[p] * x[k];
    for (let k = n - 1; k >= 0; k--) {
      x[k] /= D[k];
      for (let p = column[k]; p < column[k + 1]; p++) x[k] -= L[p] * x[at[p]];
    }
    const out = new Float64Array(n);
    for (let k = 0; k < n; k++) out[order[k]] = x[k];
    return out;
  }
}

/** Where the corners are, with the apex at the origin: the pyramids laid side by side. */
export function layOut({ net, r }: Pick<Solution, 'net' | 'r'>): Float64Array {
  const { from, twin, length, n, faces } = net;
  const X = new Float64Array(3 * n);
  const known = new Uint8Array(n);
  const done = new Uint8Array(faces);
  const [i, j] = [from[0], from[1]];
  X[3 * i] = r[i];
  const c = (r[i] ** 2 + r[j] ** 2 - length[0] ** 2) / (2 * r[i] * r[j]);
  X[3 * j] = r[j] * c;
  X[3 * j + 1] = r[j] * Math.sqrt(1 - c * c);
  known[i] = known[j] = 1;
  // Always the triangle next whose corner is nearest compared with the edge from which it is reached: so errors do not grow.
  const reach = (h: number) => length[h] / Math.max(length[next(h)], length[next(next(h))]);
  const queue = [0];
  while (queue.length) {
    let best = 0;
    for (let q = 1; q < queue.length; q++) if (reach(queue[q]) > reach(queue[best])) best = q;
    const h = queue[best];
    queue[best] = queue.at(-1)!;
    queue.pop();
    const f = (h / 3) | 0;
    if (done[f]) continue;
    done[f] = 1;
    const [h1, h2] = [next(h), next(next(h))];
    const v = from[h2];
    if (!known[v]) {
      known[v] = 1;
      const [A, B] = [3 * from[h], 3 * from[h1]];
      const l = length[h];
      const e = [0, 1, 2].map((k) => (X[B + k] - X[A + k]) / l);
      // Its place along the edge, then in the plane across it, where its distance from the edge and the apex are known.
      const x = (l * l + length[h2] ** 2 - length[h1] ** 2) / (2 * l);
      const y = Math.sqrt(length[h2] ** 2 - x * x);
      const a = e[0] * X[A] + e[1] * X[A + 1] + e[2] * X[A + 2];
      const o = [0, 1, 2].map((k) => X[A + k] - a * e[k]);
      const m = Math.hypot(...o);
      const out = o.map((v) => v / m);
      const side = [e[1] * out[2] - e[2] * out[1], e[2] * out[0] - e[0] * out[2], e[0] * out[1] - e[1] * out[0]]; // prettier-ignore
      const s = (r[v] ** 2 - (a + x) ** 2 - m * m - y * y) / (2 * m);
      const w = Math.sqrt(Math.max(0, y * y - s * s));
      for (let k = 0; k < 3; k++) X[3 * v + k] = X[A + k] + x * e[k] + s * out[k] - w * side[k];
    }
    queue.push(twin[h], twin[h1], twin[h2]);
  }
  return X;
}
