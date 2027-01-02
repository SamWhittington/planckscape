import { POOR, type Metric, type Quartic } from './metric';
import { Real } from './real';
import { geodesic } from './shape';
import { gradient, height, mesh, onto, parting, reach } from './surface';

/** The way between two points of a thread, in units in which a complex line has the area π. */
export const STEP = 0.05;
/** How little it costs to move a thread, by what it costs that it bends: so directions in which it may drift stay as they are. */
const LOOSE = 0.1;
/** No point moves further at once: beyond that the way is no longer straight. */
const FAR = 0.15;
/** So near to a place where the surface parts a thread goes through it (by the size of the surface). */
const NEAR = 0.12;

/**
 * The geodesic nearest to a thread that lay on a surface before this one. On saddles two geodesics that begin alike
 * part exponentially, so that a long one that is laid out again from its start would leap about at the slightest
 * pull. But near every line that is almost a geodesic there is a true one all along it (the shadowing lemma of Anosov and
 * Bowen). If the line is moved by u across itself its bend k grows by u″ + K u (Jacobi): one step of Newton's
 * method, with the smallest u of all that undo k. Only its start is given. Where the surface has parted it ends.
 */
export function follow(
  from: Quartic,
  q: Quartic,
  metric: Metric,
  thread: Float64Array,
  start: readonly number[],
): Float64Array {
  const wide = reach(q);
  const parts = parting(from, q);
  const X = Float64Array.from(thread);
  X.set(start);
  let n = 1;
  for (; n < X.length / 3; n++) {
    const at = 3 * n;
    const p = onto(q, [X[at], X[at + 1], X[at + 2]]);
    const off = (to: readonly number[]) => Math.hypot(p[0] - to[0], p[1] - to[1], p[2] - to[2]);
    const gone = off([X[at], X[at + 1], X[at + 2]]) > 0.3 * wide;
    const torn = n > 1 && off([X[at - 3], X[at - 2], X[at - 1]]) > 0.25 * wide;
    const away = Math.abs(height(q, ...p)) > 1e-6 * (1 + wide ** 4);
    if (gone || torn || away || parts.some((to) => off(to) < NEAR * wide)) break;
    X.set(p, at);
  }
  if (n < 4) return X.slice(0, 3 * n);

  const here = new Real(q, metric);
  /** At each point: the free coordinates and the third, the metric and its slopes. */
  const all = Array.from({ length: n }, (_, i) => {
    const { free, tied, g, slope, curvature } = here.at([...X.subarray(3 * i, 3 * i + 3)], true);
    return { free, tied, g: [...g], d: [...slope], curvature };
  });
  const way = (i: number, k: number, e: number) => X[3 * k + e] - X[3 * i + e];
  const size = (g: readonly number[], a: number, b: number) =>
    Math.sqrt(Math.max(1e-30, g[0] * a * a + 2 * g[1] * a * b + g[2] * b * b));
  /** How far the next point is, as the mean of what both ends say. */
  const long = Float64Array.from({ length: n - 1 }, (_, i) => {
    const [a, b] = [all[i], all[i + 1]].map(({ g, free: [s, t] }) => size(g, way(i, i + 1, s), way(i, i + 1, t))); // prettier-ignore
    return (a + b) / 2;
  });
  const K = Float64Array.from(all, (x) => x.curvature);
  const [bend, across] = [new Float64Array(n), new Float64Array(3 * n)];
  for (let i = 1; i + 1 < n; i++) {
    const at = 3 * i;
    const { free, tied, g, d } = all[i];
    const [s, t] = free;
    const [back, on] = [long[i - 1], long[i]];
    // Speed and acceleration of the line in the two free coordinates, and the second with Christoffel's symbols.
    const [da, db] = [way(i, i + 1, s) / on, way(i, i + 1, t) / on];
    const [ea, eb] = [-way(i, i - 1, s) / back, -way(i, i - 1, t) / back];
    const [va, vb] = [(back * da + on * ea) / (back + on), (back * db + on * eb) / (back + on)];
    const [aa, ab, bb] = [va * va, 2 * va * vb, vb * vb];
    // With lowered index: g a + Γ(v, v).
    const [x, y] = [(2 * (da - ea)) / (back + on), (2 * (db - eb)) / (back + on)];
    const la = g[0] * x + g[1] * y + d[0] * aa + d[2] * ab + d[4] * bb;
    const lb = g[1] * x + g[2] * y + d[1] * aa + d[3] * ab + d[5] * bb;
    // Across it, to the same side as one looks from outside, whichever coordinates run freely.
    const N = gradient(q, X[at], X[at + 1], X[at + 2]);
    const side = (N[tied] > 0 === (tied !== 1) ? 1 : -1) / (Math.sqrt(g[0] * g[2] - g[1] * g[1]) * size(g, va, vb)); // prettier-ignore
    const [na, nb] = [-side * (g[1] * va + g[2] * vb), side * (g[0] * va + g[1] * vb)];
    bend[i] = (la * na + lb * nb) / size(g, va, vb) ** 2;
    across[at + s] = na;
    across[at + t] = nb;
    across[at + tied] = -(N[s] * na + N[t] * nb) / N[tied];
  }

  const u = smallest(long, K, bend, n);
  const most = u.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  const part = Math.min(1, FAR / most);
  for (let i = 1; i < n; i++) {
    const k = Math.min(i, n - 2);
    for (let e = 0; e < 3; e++) X[3 * i + e] += part * u[i] * across[3 * k + e];
  }
  return spread(q, X, long, n);
}

/** The least u with u₀ = 0 and u″ + K u = −k, as nearly: normal equations with five diagonals, by L D Lᵀ. */
function smallest(long: Float64Array, K: Float64Array, bend: Float64Array, n: number) {
  const [d, e, f, b] = [0, 1, 2, 3].map(() => new Float64Array(n));
  d.fill(LOOSE ** 2);
  for (let i = 1; i + 1 < n; i++) {
    const [back, on] = [long[i - 1], long[i]];
    const [x, z] = [2 / (back * (back + on)), 2 / (on * (back + on))];
    const y = K[i] - x - z;
    d[i - 1] += x * x;
    d[i] += y * y;
    d[i + 1] += z * z;
    e[i - 1] += x * y;
    e[i] += y * z;
    f[i - 1] += x * z;
    b[i - 1] -= x * bend[i];
    b[i] -= y * bend[i];
    b[i + 1] -= z * bend[i];
  }
  // The start stays.
  d[0] = 1;
  e[0] = f[0] = b[0] = 0;
  for (let i = 0; i < n; i++) {
    const [l, m] = [e[i] / d[i], f[i] / d[i]];
    if (i + 1 < n) {
      d[i + 1] -= l * e[i];
      e[i + 1] -= l * f[i];
      b[i + 1] -= l * b[i];
    }
    if (i + 2 < n) {
      d[i + 2] -= m * f[i];
      b[i + 2] -= m * b[i];
    }
    b[i] /= d[i];
    e[i] = l;
    f[i] = m;
  }
  for (let i = n - 2; i >= 0; i--) b[i] -= e[i] * b[i + 1] + (i + 2 < n ? f[i] * b[i + 2] : 0);
  return b;
}

/** The same line with its points as far apart as they should be: between them runs a cubic (Catmull and Rom). */
function spread(q: Quartic, X: Float64Array, long: Float64Array, n: number): Float64Array {
  const out = [X[0], X[1], X[2]];
  let [k, before] = [0, 0];
  for (let i = 1; ; i++) {
    while (k + 1 < n && before + long[k] < i * STEP) before += long[k++];
    if (k + 1 >= n) break;
    const t = (i * STEP - before) / long[k];
    const p = [0, 1, 2].map((e) => {
      const [b, c] = [X[3 * k + e], X[3 * k + 3 + e]];
      const a = k > 0 ? X[3 * k - 3 + e] : 2 * b - c;
      const d = k + 2 < n ? X[3 * k + 6 + e] : 2 * c - b;
      return b + (t / 2) * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
    });
    out.push(...onto(q, p, 6));
  }
  // The last step may be a little short, but not so short that nothing can be told from it.
  const rest = before - (out.length / 3 - 1) * STEP;
  if (rest > 0.3 * STEP) out.push(...X.subarray(3 * n - 3, 3 * n));
  return Float64Array.from(out);
}

/** Where a thread starts that is to start at a place in space, which need not lie on the surface. */
function begin(q: Quartic, start: readonly number[]): readonly number[] | null {
  const { places } = mesh(q, 40);
  if (!places.length) return null;
  let [best, least] = [0, Infinity];
  for (let i = 0; i < places.length; i += 3) {
    const d = (places[i] - start[0]) ** 2 + (places[i + 1] - start[1]) ** 2 + (places[i + 2] - start[2]) ** 2; // prettier-ignore
    if (d < least) [best, least] = [i, d];
  }
  const direct = onto(q, start);
  const off = Math.hypot(...direct.map((x, k) => x - start[k]));
  return off < 2 * Math.sqrt(least) + 1e-9 ? direct : [...places.subarray(best, best + 3)];
}

export interface Aim {
  start: readonly number[];
  /** Radians, and in units in which a straight complex line has the area π. */
  aim: number;
  length: number;
}
/** The geodesic from the point of the surface where it should start: every second point of a finer one. */
export function laid(q: Quartic, metric: Metric, { start, aim, length }: Aim): Float64Array {
  const p = metric.sigma < POOR && begin(q, start);
  if (!p) return new Float64Array(0);
  const n = gradient(q, p[0], p[1], p[2]);
  const side = Math.abs(n[2]) < 0.95 * Math.hypot(...n) ? [-n[1], n[0], 0] : [0, -n[2], n[1]];
  const up = [n[1] * side[2] - n[2] * side[1], n[2] * side[0] - n[0] * side[2], n[0] * side[1] - n[1] * side[0]]; // prettier-ignore
  const [a, b] = [side, up].map((v) => v.map((x) => x / Math.hypot(...v)));
  const along = a.map((x, k) => Math.cos(aim) * x + Math.sin(aim) * b[k]);
  return geodesic(q, metric, p, along, length, STEP / 2).filter((_, i) => i % 6 < 3);
}

/** How fast a thread runs back to where its course has changed, and out again (steps per second). */
const BACK = 1100;
const OUT = 420;
/** Two courses are still one where they are no further apart (by the size of the surface), and how fast that is made good (per second). */
const SAME = 0.05;
const MEND = 14;

/**
 * The thread as it is seen. While the surface is pulled it follows; what is laid out anew begins as it did and then goes
 * another way: the thread runs back to that place, and out again on its new course.
 */
export class Thread {
  private line: Float64Array = new Float64Array(0);
  private next: { line: Float64Array; same: number } | null = null;
  /** By how much its first points still differ from the course. */
  private off: Float64Array = new Float64Array(0);
  /** So many steps of it are drawn. */
  private out = 0;

  get moving(): boolean {
    return this.next !== null || this.off.length > 0 || this.out < this.line.length / 3 - 1;
  }

  /** The surface has changed, or the place at which the thread is to start. */
  pull(from: Quartic, q: Quartic, metric: Metric, start: readonly number[]): void {
    this.next = null;
    this.off = new Float64Array(0);
    if (this.line.length < 3) return;
    // Where the surface has gone far from there, the thread keeps to where it started.
    const p = onto(q, start);
    const near = Math.hypot(...p.map((x, i) => x - start[i])) < 0.25 * reach(q);
    this.line = follow(from, q, metric, this.line, near ? p : onto(q, [...this.line.subarray(0, 3)])); // prettier-ignore
    this.out = Math.min(this.out, Math.max(0, this.line.length / 3 - 1));
  }

  /** A new course. */
  to(line: Float64Array, wide: number): void {
    const now = this.line;
    let same = 0;
    const far = (i: number) => Math.hypot(line[i] - now[i], line[i + 1] - now[i + 1], line[i + 2] - now[i + 2]); // prettier-ignore
    while (3 * same < Math.min(line.length, now.length) && far(3 * same) < SAME * wide) same++;
    this.next = { line, same: Math.max(0, same - 1) };
  }

  step(dt: number): void {
    if (this.next) {
      const { line, same } = this.next;
      this.out = Math.max(same, this.out - BACK * dt);
      if (this.out > same) return;
      // There may be no course at all.
      this.off = this.line.slice(0, Math.min(3 * (same + 1), line.length)).map((x, i) => x - line[i]); // prettier-ignore
      this.line = line;
      this.next = null;
      return;
    }
    this.out = Math.min(Math.max(0, this.line.length / 3 - 1), this.out + OUT * dt);
    const fade = Math.exp(-MEND * dt);
    this.off = this.off.map((x) => x * fade);
    if (this.off.every((x) => Math.abs(x) < 1e-4)) this.off = new Float64Array(0);
  }

  /** Its course is there at once. */
  finish(): void {
    if (this.next) this.line = this.next.line;
    this.next = null;
    this.off = new Float64Array(0);
    this.out = Math.max(0, this.line.length / 3 - 1);
  }

  /** The points that are seen, with the last one on its way to the next. */
  get seen(): number[][] {
    const { line, off, out } = this;
    if (!line.length) return [];
    const at = (i: number) => [0, 1, 2].map((e) => line[3 * i + e] + (off[3 * i + e] ?? 0));
    const whole = Math.floor(out + 1e-9);
    const list = Array.from({ length: whole + 1 }, (_, i) => at(i));
    const part = out - whole;
    if (part > 1e-3 && 3 * (whole + 1) < line.length) {
      const [a, b] = [at(whole), at(whole + 1)];
      list.push(a.map((x, e) => x + part * (b[e] - x)));
    }
    return list;
  }
}
