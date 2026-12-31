/**
 * The straight lines of the flat metric |P(z)| |dz|² for a polynomial P with simple zeros, in 64 bits: the
 * three threads that leave each zero at a given phase, and all lines from zero to zero. Above each of these
 * closes a special Lagrangian three-sphere of y² + uv = P(z); a D3-brane on it is a particle whose mass and
 * phase are those of Z = ∫ √P dz (Shapere and Vafa, hep-th/9910182; Gaiotto, Moore and Neitzke, 0907.3987).
 */
import type { Vec2 } from '../../kernel/types';
import { hermite } from '../../maths/hermite';

export type Zeros = readonly Vec2[];

/** Gauss's points and weights for eight points between 0 and 1. */
const GAUSS = [
  0.9602898564975362, 0.7966664774136267, 0.525532409916329, 0.18343464249564984,
].flatMap((x, i) => {
  const w =
    [0.10122853629037652, 0.22238103445337445, 0.31370664587788716, 0.3626837833783618][i] / 2;
  return [[(1 - x) / 2, w], [(1 + x) / 2, w]] as const; // prettier-ignore
});
/** A step is this part of the distance to the nearest zero, so that the integrals have fourteen digits. */
const STEP = 0.25;
const arg = ([x, y]: Vec2) => Math.atan2(y, x);

/**
 * The product of r and the square roots of (z − a)/(from − a) over all zeros a but one: √P at z if r is
 * √P at `from`, along the straight way between them, which must not come near a zero.
 */
function carried(zeros: Zeros, from: Vec2, r: Vec2, zx: number, zy: number, without = -1): Vec2 {
  let [x, y] = r;
  for (let k = 0; k < zeros.length; k++) {
    if (k === without) continue;
    const s = from[0] - zeros[k][0];
    const t = from[1] - zeros[k][1];
    const p = zx - zeros[k][0];
    const q = zy - zeros[k][1];
    const m = s * s + t * t;
    const u = (p * s + q * t) / m;
    const v = (q * s - p * t) / m;
    const c = Math.sqrt((Math.sqrt(u * u + v * v) + Math.abs(u)) / 2);
    const e = u >= 0 ? c : Math.abs(v) / (2 * c);
    const f = u >= 0 ? v / (2 * c) : v < 0 ? -c : c;
    [x, y] = [x * e - y * f, x * f + y * e];
  }
  return [x, y];
}

/** ∫ √P dz along the straight way from a to b, with √P = r at a. */
function between(zeros: Zeros, a: Vec2, r: Vec2, b: Vec2): Vec2 {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  let [x, y] = [0, 0];
  for (const [t, w] of GAUSS) {
    const [p, q] = carried(zeros, a, r, a[0] + t * dx, a[1] + t * dy);
    x += w * (p * dx - q * dy);
    y += w * (p * dy + q * dx);
  }
  return [x, y];
}

/** A line of the flat metric: points, how far each is from the start, and √P there. */
export interface Ray {
  points: Vec2[];
  lengths: number[];
  roots: Vec2[];
}

/**
 * The thread that leaves the zero i in the m-th of its three directions at the phase given: along it
 * ∫ √P dz is e^(i phase) times the length. It ends at the length `most`, or beyond `reach` from the middle
 * of the zeros, on its way to infinity.
 */
export function ray(
  zeros: Zeros,
  i: number,
  m: number,
  phase: number,
  most = Infinity,
  reach = Infinity,
): Ray {
  const n = zeros.length;
  const zero = zeros[i];
  const [cx, cy] = [0, 1].map((k) => zeros.reduce((s, z) => s + z[k], 0) / n);
  const [ex, ey] = [Math.cos(phase), Math.sin(phase)];
  const nearest = (z: Vec2, but = -1) =>
    zeros.reduce((d, a, k) => (k === but ? d : Math.min(d, Math.hypot(z[0] - a[0], z[1] - a[1]))), Infinity); // prettier-ignore

  // At the zero P is (z − zero) Q, and √Q is taken with the sign that makes the way outwards positive.
  let [size, turn] = [1, 0];
  zeros.forEach((a, k) => {
    if (k === i) return;
    const d: Vec2 = [zero[0] - a[0], zero[1] - a[1]];
    size *= Math.sqrt(Math.hypot(...d));
    turn += arg(d) / 2;
  });
  const angle = ((phase - turn + m * Math.PI) * 2) / 3;
  const q: Vec2 = [size * Math.cos(turn + m * Math.PI), size * Math.sin(turn + m * Math.PI)];
  const first = Math.min(most, (2 / 3) * size * (0.15 * nearest(zero, i)) ** 1.5);
  const points: Vec2[] = [zero];
  const lengths = [0];
  const roots: Vec2[] = [[0, 0]];
  /** The point at a small length s, by Newton's method: ∫ √P dz = 2 w^(3/2) ∫ u² √Q(zero + u² w) du. */
  for (const part of [0.004, 0.03, 0.12, 0.35, 0.65, 1]) {
    const s = part * first;
    const r0 = ((3 * s) / (2 * size)) ** (2 / 3);
    let [wx, wy] = [r0 * Math.cos(angle), r0 * Math.sin(angle)];
    let root: Vec2 = [0, 0];
    for (let step = 0; step < 8; step++) {
      const [r, a] = [Math.hypot(wx, wy), angle + arg([wx * Math.cos(angle) + wy * Math.sin(angle), wy * Math.cos(angle) - wx * Math.sin(angle)])]; // prettier-ignore
      const [hx, hy] = [Math.sqrt(r) * Math.cos(a / 2), Math.sqrt(r) * Math.sin(a / 2)];
      let [x, y] = [0, 0];
      for (const [t, w] of GAUSS) {
        const [p, o] = carried(zeros, zero, q, zero[0] + t * t * wx, zero[1] + t * t * wy, i);
        x += 2 * w * t * t * p;
        y += 2 * w * t * t * o;
      }
      const [kx, ky] = [wx * hx - wy * hy, wx * hy + wy * hx];
      const end = carried(zeros, zero, q, zero[0] + wx, zero[1] + wy, i);
      root = [end[0] * hx - end[1] * hy, end[0] * hy + end[1] * hx];
      const [fx, fy] = [x * kx - y * ky - s * ex, x * ky + y * kx - s * ey];
      const mm = root[0] ** 2 + root[1] ** 2;
      wx -= (fx * root[0] + fy * root[1]) / mm;
      wy -= (fy * root[0] - fx * root[1]) / mm;
    }
    points.push([zero[0] + wx, zero[1] + wy]);
    lengths.push(s);
    roots.push(root);
  }

  for (let count = 0; count < 400; count++) {
    const z = points[points.length - 1];
    const length = lengths[lengths.length - 1];
    const r = roots[roots.length - 1];
    const mm = r[0] ** 2 + r[1] ** 2;
    const way: Vec2 = [(ex * r[0] + ey * r[1]) / mm, (ey * r[0] - ex * r[1]) / mm];
    const out = (z[0] - cx) * way[0] + (z[1] - cy) * way[1] > 0;
    if (length >= most) break;
    if (
      out &&
      Math.hypot(z[0] - cx, z[1] - cy) > reach &&
      Math.abs(sector(zeros, z, phase)[1]) < 0.3
    )
      break;
    const h = Math.min(most - length, STEP * nearest(z) * Math.sqrt(mm));
    let next: Vec2 = [z[0] + h * way[0], z[1] + h * way[1]];
    let root = carried(zeros, z, r, ...next);
    for (let step = 0, miss = 1; step < 8 && miss > 1e-15; step++) {
      const [x, y] = between(zeros, z, r, next);
      const [fx, fy] = [x - h * ex, y - h * ey];
      const k = root[0] ** 2 + root[1] ** 2;
      next = [
        next[0] - (fx * root[0] + fy * root[1]) / k,
        next[1] - (fy * root[0] - fx * root[1]) / k,
      ];
      // The root that goes with the point is the one after its last correction.
      root = carried(zeros, z, r, ...next);
      miss = Math.hypot(fx, fy) / h;
    }
    points.push(next);
    lengths.push(length + h);
    roots.push(root);
  }
  return { points, lengths, roots };
}

/** To which of the n + 2 directions at infinity a far point belongs, and how far off it is (0 to ½). */
function sector(zeros: Zeros, z: Vec2, phase: number): [k: number, off: number] {
  const n = zeros.length;
  const [cx, cy] = [0, 1].map((k) => zeros.reduce((s, a) => s + a[k], 0) / n);
  const k = (((n + 2) / 2) * arg([z[0] - cx, z[1] - cy]) - phase) / Math.PI;
  return [(((Math.round(k) % (n + 2)) + n + 2) % (n + 2)) | 0, k - Math.round(k)];
}

/** A particle: the line between two zeros, by which of their three directions it leaves them. */
export interface State {
  zeros: readonly [number, number];
  rays: readonly [number, number];
  /** Its central charge ∫ √P dz; the phase, between those of `spectrum` and half a turn later. */
  Z: Vec2;
  phase: number;
}

/**
 * All lines from zero to zero, by phase. At one phase the threads of the zeros end in sectors at infinity
 * and cut a polygon with n + 2 corners into triangles, one round each zero. Each inner edge is a strip with
 * a zero on either side, and Z of the way across it says at which phase the two come to lie on one thread.
 * There the edge flips, and Z of its neighbours grows by that of the edge.
 */
export function spectrum(zeros: Zeros): State[] {
  const n = zeros.length;
  const [cx, cy] = [0, 1].map((k) => zeros.reduce((s, z) => s + z[k], 0) / n);
  const reach = 4 * Math.max(...zeros.map(([x, y]) => Math.hypot(x - cx, y - cy)));
  search: for (let start = 0.1; start < 3; start += 0.3) {
    const rays = zeros.map((_, i) =>
      [0, 1, 2].map((m) => ray(zeros, i, m, start, Infinity, reach)),
    );
    const ends = rays.map((three) => three.map((r) => sector(zeros, r.points.at(-1)!, start)[0]));
    const name = (a: number, b: number) => `${Math.min(a, b)} ${Math.max(a, b)}`;
    const inner = (a: number, b: number) => ![0, 1, n + 1].includes(Math.abs(a - b));
    const edges = new Map<string, Vec2>();
    for (let i = 0; i < n; i++)
      for (let j = 0; j < i; j++) {
        const shared = ends[i].filter((k) => ends[j].includes(k));
        if (shared.length !== 2 || !inner(shared[0], shared[1])) continue;
        // Out along one thread, across to the other in the same sector, and back.
        const [a, b] = [rays[i][ends[i].indexOf(shared[0])], rays[j][ends[j].indexOf(shared[0])]];
        const [p, q] = [a.points.at(-1)!, b.points.at(-1)!];
        let Z: Vec2 = [0, 0];
        let r = a.roots.at(-1)!;
        for (let k = 0; k < 8; k++) {
          const [u, v] = [k / 8, (k + 1) / 8].map((t): Vec2 => [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]); // prettier-ignore
          const part = between(zeros, u, r, v);
          Z = [Z[0] + part[0], Z[1] + part[1]];
          r = carried(zeros, u, r, ...v);
        }
        const along = a.lengths.at(-1)! - b.lengths.at(-1)!;
        Z = [Z[0] + along * Math.cos(start), Z[1] + along * Math.sin(start)];
        const up = Z[1] * Math.cos(start) - Z[0] * Math.sin(start) > 0 ? 1 : -1;
        edges.set(name(shared[0], shared[1]), [up * Z[0], up * Z[1]]);
      }
    if (edges.size !== n - 1) continue;

    const later = (Z: Vec2) => (((arg(Z) - start) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const states: State[] = [];
    while (states.length <= (n * (n - 1)) / 2) {
      const [edge, Z] = [...edges].reduce((a, b) => (later(b[1]) < later(a[1]) ? b : a));
      if (states.length === 0 && later(Z) < 1e-3) continue search;
      if (later(Z) >= Math.PI) return states;
      const [p, q] = edge.split(' ').map(Number);
      const sides = ends.flatMap((e, zero) => {
        // Anticlockwise the edge runs from one end of the triangle to the next.
        const m = [0, 1, 2].find((k) => name(e[k], e[(k + 1) % 3]) === name(p, q));
        return m === undefined ? [] : [{ zero, m, from: e[m], third: e[(m + 2) % 3] }];
      });
      if (sides.length !== 2) continue search;
      const [a, b] = sides;
      states.push({ zeros: [a.zero, b.zero], rays: [a.m, b.m], Z, phase: start + later(Z) });
      for (const s of sides) {
        const next = name(s.third, s.from);
        const old = edges.get(next);
        if (old) edges.set(next, [old[0] + Z[0], old[1] + Z[1]]);
      }
      edges.delete(edge);
      edges.set(name(a.third, b.third), [-Z[0], -Z[1]]);
      [ends[a.zero][a.m], ends[b.zero][b.m]] = [b.third, a.third];
    }
  }
  return [];
}

/**
 * The line of a particle from one zero to the other, followed from both ends to the middle; and how far
 * the two halves miss each other there.
 */
export function saddle(zeros: Zeros, { zeros: [i, j], rays: [k, m], Z, phase }: State) {
  const half = Math.hypot(...Z) / 2;
  const [a, b] = [ray(zeros, i, k, phase, half), ray(zeros, j, m, phase, half)];
  const [p, q] = [a.points.at(-1)!, b.points.at(-1)!];
  return {
    points: [...smooth(a, phase), ...smooth(b, phase).reverse().slice(1)],
    gap: Math.hypot(p[0] - q[0], p[1] - q[1]),
  };
}

/** Points along a line close enough to be drawn as a polygon. */
export function smooth({ points, lengths, roots }: Ray, phase: number, parts = 5): Vec2[] {
  const out: Vec2[] = points.slice(0, 7);
  const way = ([x, y]: Vec2): Vec2 => {
    const m = x * x + y * y;
    const [c, s] = [Math.cos(phase), Math.sin(phase)];
    return [(c * x + s * y) / m, (s * x - c * y) / m];
  };
  for (let k = 6; k < points.length - 1; k++) {
    const h = lengths[k + 1] - lengths[k];
    const [v, u] = [way(roots[k]), way(roots[k + 1])];
    for (let i = 1; i <= parts; i++)
      out.push([0, 1].map((c) => hermite(i / parts, h, points[k][c], points[k + 1][c], v[c], u[c])) as unknown as Vec2); // prettier-ignore
  }
  return out;
}
