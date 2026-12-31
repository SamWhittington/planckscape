/**
 * From a hyperbolic sphere with cusps to the convex stone whose skin it is. There is exactly one (Rivin 1994). Its
 * corners lie on the edge of hyperbolic space; with one of them at infinity the others are points of a plane, and the
 * lengths between horocycles are those of the plane but for a factor exp(uᵢ/2) at each corner. The factors minimise a
 * convex function (Bobenko, Pinkall and Springborn 1005.2698; Springborn 1707.06848).
 */
import type { Branching } from './sample';

/** Clausen's function, the integral of −log|2 sin(t/2)|: twice the volume of hyperbolic space over an angle. */
export function clausen(x: number): number {
  const y = x - 2 * Math.PI * Math.round(x / (2 * Math.PI));
  if (y === 0) return 0;
  const q = (y / (2 * Math.PI)) ** 2;
  let sum = y * (1 - Math.log(Math.abs(y)));
  let power = y;
  for (let k = 1; k < 30; k++) {
    power *= q;
    sum += (power * ZETA[k]) / (k * (2 * k + 1));
  }
  return sum;
}
/** ζ(2k): the first terms, and for the rest the formula of Euler and Maclaurin. */
const ZETA = Array.from({ length: 30 }, (_, k) => {
  const [s, a] = [2 * k, 29.5];
  let sum = a ** (1 - s) / (s - 1) - (s * a ** (-s - 1)) / 24;
  sum += (7 * s * (s + 1) * (s + 2) * a ** (-s - 3)) / 5760;
  for (let j = 29; j > 0; j--) sum += j ** -s;
  return sum;
});

/** Triangles glued along their edges, as half-edges, with the logarithms of lengths between horocycles. */
export class Surface {
  /** The next half-edge of the triangle, the other half, where it starts, and the length. */
  readonly next: number[] = [];
  readonly twin: number[] = [];
  readonly tail: number[] = [];
  readonly length: number[] = [];
  /** Twice the logarithm of the factor at each corner; corner 0 is at infinity. */
  u: Float64Array;

  constructor(readonly corners: number) {
    this.u = new Float64Array(corners);
  }

  /** A triangle with these corners, and the lengths of the edges that start there. */
  triangle(tails: readonly number[], lengths: readonly number[]): number {
    const h = this.next.length;
    this.next.push(h + 1, h + 2, h);
    this.twin.push(-1, -1, -1);
    this.tail.push(...tails);
    this.length.push(...lengths);
    return h;
  }
  glue(a: number, b: number): void {
    [this.twin[a], this.twin[b]] = [b, a];
  }

  /** The surface of a tree: a triangle with all corners in the first cusp for each fork, and a folded one for each end. */
  static of({ forks, lengths, ends }: Branching): Surface {
    const s = new Surface(ends.length + 1);
    const sides = lengths.map((): number[] => []);
    for (const [down, left, right] of forks) {
      const order = [down, right, left];
      const h = s.triangle([0, 0, 0], order.map((e) => lengths[e])); // prettier-ignore
      order.forEach((e, k) => sides[e].push(h + k));
    }
    ends.forEach((e, i) => {
      const h = s.triangle([0, 0, i + 1], [lengths[e], 0, 0]);
      s.glue(h + 1, h + 2);
      sides[e].push(h);
    });
    for (const [a, b] of sides) s.glue(a, b);
    return s;
  }

  head = (h: number) => this.tail[this.next[h]];
  /** The logarithm of a length in the plane; for an edge to infinity what is left when infinity is taken out. */
  far(h: number): number {
    return this.length[h] + (this.u[this.tail[h]] + this.u[this.head(h)]) / 2;
  }

  /** Not negative where the two triangles at an edge lie as in a convex stone (Delaunay's condition). */
  private convex(h: number): number {
    const { next, twin, tail, u } = this;
    let t = twin[h];
    const [i, j] = [tail[h], tail[t]];
    if (!i && !j) return -1;
    const L = (x: number) => Math.exp(this.far(x));
    if (i && j) {
      let sum = 0;
      const apex = [h, t].map((x) => tail[next[next[x]]]);
      for (const x of [h, t]) {
        const [a, b, c] = [L(next[x]), L(next[next[x]]), L(x)];
        // Seen from infinity the edge is short.
        sum += (a * a + b * b - (tail[next[next[x]]] ? c * c : 0)) / (a * b);
      }
      if (Math.abs(sum) < 1e-9 && !apex[0] !== !apex[1]) {
        // A corner on the rim of the plane's hull belongs to it.
        if (u[apex[0] || apex[1]] === 0) return -1;
      }
      return sum;
    }
    if (i) [h, t] = [t, h];
    // From infinity to a corner i, between the corners j and k.
    const [a, b] = [next[h], next[next[h]]];
    const [c, d] = [next[t], next[next[t]]];
    if (!tail[b] || !tail[d]) return 1;
    const e = L(h);
    const lift = (m: number) => (Math.abs(m / e - 1) < 1e-11 ? 0 : m * m - e * e);
    const [p, q] = [L(b), L(c)];
    return lift(p) / (L(a) * p) + lift(q) / (L(d) * q) || 1;
  }

  /** The other diagonal of the two triangles at an edge; its length by Ptolemy's theorem. */
  private flip(h: number): void {
    const { next, twin, tail, length } = this;
    const t = twin[h];
    const [a, b] = [next[h], next[next[h]]];
    const [c, d] = [next[t], next[next[t]]];
    const [x, y] = [length[b] + length[d], length[a] + length[c]];
    const now = Math.max(x, y) + Math.log1p(Math.exp(-Math.abs(x - y))) - length[h];
    [next[b], next[c], next[h]] = [c, h, b];
    [next[d], next[a], next[t]] = [a, t, d];
    [tail[h], tail[t]] = [tail[d], tail[b]];
    length[h] = length[t] = now;
  }

  /** Flips edges until the triangles are those of a convex stone. */
  settle(): void {
    const { next, twin } = this;
    const list = next.map((_, h) => h);
    const waiting = new Uint8Array(next.length).fill(1);
    let flips = 0;
    while (list.length) {
      const h = list.pop()!;
      waiting[h] = 0;
      const t = twin[h];
      if (t === next[h] || t === next[next[h]] || this.convex(h) >= 0) continue;
      if (++flips > 60 * next.length) throw new Error('the triangles do not settle');
      this.flip(h);
      for (const q of [next[h], next[next[h]], next[t], next[next[t]]])
        if (!waiting[q]) waiting[list.push(q) && q] = 1;
    }
  }

  /** The sums of angles at the corners, which of them lie on the rim, and the second derivatives of the convex function. */
  private measure() {
    const { next, tail, corners: n } = this;
    const S = new Float64Array(n);
    const rim = new Uint8Array(n);
    const K = new Float64Array(n * n);
    for (let h = 0; h < next.length; h++) {
      const t = [h, next[h], next[next[h]]];
      if (!tail[h]) {
        rim[this.head(h)] = 1;
        continue;
      }
      if (h > t[1] || h > t[2] || t.some((x) => !tail[x])) continue;
      const far = t.map((x) => this.far(x));
      const most = Math.max(...far);
      const L = far.map((x) => Math.exp(x - most));
      for (let k = 0; k < 3; k++) {
        const [p, o, q] = [L[k], L[(k + 1) % 3], L[(k + 2) % 3]];
        const cos = Math.max(-1, Math.min(1, (p * p + q * q - o * o) / (2 * p * q)));
        const angle = Math.acos(cos);
        S[tail[t[k]]] += angle;
        const cot = cos / Math.max(1e-9, Math.sqrt(1 - cos * cos)) / 2;
        const [i, j] = [tail[t[(k + 1) % 3]], tail[t[(k + 2) % 3]]];
        K[i * n + i] += cot;
        K[j * n + j] += cot;
        K[i * n + j] -= cot;
        K[j * n + i] -= cot;
      }
    }
    return { S, rim, K };
  }

  /** Finds the factors; returns the steps taken. Fails, and says so, if it does not come to an end. */
  solve(most = 400): number {
    this.settle();
    let now = this.measure();
    let previous = Infinity;
    /** The last corner set free hardly moved: first the others. */
    let stuck = false;
    for (let step = 0; step < most; step++) {
      const { S, rim, K } = now;
      const free = [...rim.keys()].filter((i) => i && !rim[i]);
      const release = [...rim.keys()].filter((i) => rim[i] && S[i] > Math.PI + 1e-9);
      const worst = free.reduce((m, i) => Math.max(m, Math.abs(2 * Math.PI - S[i])), 0);
      // Where a triangle is all but flat, rounding leaves the angles a little more.
      if (!release.length && (worst < 1e-10 || (worst < 1e-7 && worst > previous / 2))) return step;
      previous = worst;
      const way = new Float64Array(this.corners);
      const freeing: boolean = release.length > 0 && worst < 0.5 && !stuck;
      if (freeing) for (const i of release) way[i] = Math.min(0.05, S[i] - Math.PI);
      else {
        const d = cholesky(free, K, this.corners, free.map((i) => S[i] - 2 * Math.PI)); // prettier-ignore
        const size = d.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
        free.forEach((i, k) => (way[i] = d[k] * Math.min(1, 2 / size)));
      }
      /** How the function changes along the way that has been gone: its slope is what the angles lack. */
      const slope = ({ S, rim }: typeof now, u: Float64Array) =>
        this.u.reduce((s, x, i) => s + (i ? (x - u[i]) * ((rim[i] ? 1 : 2) * Math.PI - S[i]) : 0), 0); // prettier-ignore
      const last = now;
      const before = [this.next, this.twin, this.tail, this.length].map((list) => [...list]);
      const u = this.u;
      let part = 1;
      for (; ; part /= 2) {
        if (part < 1e-10) {
          // At the bottom, as far as rounding lets one see it.
          if (worst < 1e-6) return step;
          if (freeing) break;
          throw new Error('no way down');
        }
        [this.next, this.twin, this.tail, this.length].forEach((list, k) =>
          before[k].forEach((x, i) => (list[i] = x)),
        );
        // A factor goes back to its bound by steps: the function is steep there.
        this.u = u.map((x, i) => {
          const y = Math.max(x + part * way[i], 0.01 * x);
          return y < 1e-13 ? 0 : y;
        });
        this.settle();
        now = this.measure();
        // Still downhill, or nearly level: then, as it is convex, one has come lower.
        if (slope(now, u) <= 0.1 * Math.abs(slope(last, u))) break;
      }
      stuck = freeing && part < 0.01;
    }
    throw new Error('too many steps');
  }

  /** The corners in the plane, x and y, with those of infinity left at 0. */
  layout(): Float64Array {
    const { next, twin, tail } = this;
    const z = new Float64Array(2 * this.corners);
    const placed = new Uint8Array(this.corners);
    const done = new Uint8Array(next.length);
    const whole = (h: number) => tail[h] && tail[next[h]] && tail[next[next[h]]];
    const first = next.findIndex((_, h) => whole(h));
    placed[tail[first]] = placed[this.head(first)] = 1;
    z[2 * this.head(first)] = Math.exp(this.far(first));
    const open = [first];
    while (open.length) {
      const h = open.shift()!;
      if (done[h] || !whole(h)) continue;
      const t = [h, next[h], next[next[h]]];
      t.forEach((x) => (done[x] = 1));
      const [i, j, k] = t.map((x) => tail[x]);
      if (!placed[k]) {
        // Along the edge from i to j, and across it.
        const [a, b, c] = t.map((x) => Math.exp(this.far(x) - this.far(h)));
        const along = (a * a + c * c - b * b) / 2;
        const across = Math.sqrt(Math.max(0, c * c - along * along));
        const [x, y] = [z[2 * j] - z[2 * i], z[2 * j + 1] - z[2 * i + 1]];
        z[2 * k] = z[2 * i] + along * x - across * y;
        z[2 * k + 1] = z[2 * i + 1] + along * y + across * x;
        placed[k] = 1;
      }
      open.push(...t.map((x) => twin[x]));
    }
    return z;
  }

  /** The triangles, by their corners. */
  faces(): [number, number, number][] {
    const { next, tail } = this;
    return next.flatMap((a, h) => (h < a && h < next[a] ? [[tail[h], tail[a], tail[next[a]]] as [number, number, number]] : [])); // prettier-ignore
  }

  /**
   * By how much the stone misses the surface: at each edge two triangles are glued with a shift along it, which is
   * read off four corners in space and compared with that of the surface.
   */
  miss(points: Float64Array): number {
    const { next, twin, tail, length } = this;
    const apart = (h: number) => {
      const [i, j] = [3 * tail[h], 3 * this.head(h)];
      return Math.log(Math.hypot(points[i] - points[j], points[i + 1] - points[j + 1], points[i + 2] - points[j + 2])); // prettier-ignore
    };
    let worst = 0;
    for (let h = 0; h < next.length; h++) {
      const t = twin[h];
      const shift = (f: (x: number) => number) => f(next[h]) - f(next[next[h]]) + f(next[t]) - f(next[next[t]]); // prettier-ignore
      worst = Math.max(worst, Math.abs(shift(apart) - shift((x) => length[x])));
    }
    return worst;
  }
}

/** Solves for the rows and columns `list` of a symmetric positive matrix of n rows. */
function cholesky(list: number[], A: Float64Array, n: number, b: number[]): Float64Array {
  const m = list.length;
  const L = new Float64Array(m * m);
  const x = Float64Array.from(b);
  for (let i = 0; i < m; i++) {
    for (let j = 0; j <= i; j++) {
      let s = A[list[i] * n + list[j]] + (i === j ? 1e-10 : 0);
      for (let k = 0; k < j; k++) s -= L[i * m + k] * L[j * m + k];
      L[i * m + j] = i === j ? Math.sqrt(Math.max(s, 1e-14)) : s / L[j * m + j];
    }
    for (let k = 0; k < i; k++) x[i] -= L[i * m + k] * x[k];
    x[i] /= L[i * m + i];
  }
  for (let i = m - 1; i >= 0; i--) {
    for (let k = i + 1; k < m; k++) x[i] -= L[k * m + i] * x[k];
    x[i] /= L[i * m + i];
  }
  return x;
}
