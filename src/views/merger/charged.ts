import { icosphere } from '../../maths/icosphere';

/**
 * The event horizon of charged holes in a shrinking universe (Kastor and Traschen 1993, charge = mass,
 * G = c = 1): ds^2 = -dt^2/U^2 + U^2 dx^2, U = h s + V, V = sum of m_i / |x - x_i|, with s = -t > 0
 * running down to 0 and h^2 = Lambda/3.
 *
 * It is spun from light. In the end all holes are one, and from there light is followed back in all
 * directions: |dx/ds| = 1/U^2. Each ray is on the horizon until some other light comes to the same
 * place before it: until it crosses another ray, or its neighbours. Nothing else is computed.
 */
export type Hole = readonly [x: number, y: number, z: number, mass: number];

/** Radius of the horizon of a hole of this mass; the universe must be large enough: 4 h m < 1. */
export const radius = (m: number, h: number): number =>
  (2 * m) / (1 + Math.sqrt(Math.max(0, 1 - 4 * h * m)));

/** Light of the horizon from the time `first` back to `last`, in even steps of the logarithm of s. */
export interface Rays {
  first: number;
  last: number;
  /** For each ray after each step seven numbers: place, direction outwards, way inwards in one step. */
  way: Float32Array;
  /** After how many steps each ray leaves the horizon, and the triangle of rays that it meets there. */
  end: Float32Array;
  other: Int32Array;
  triangles: Uint32Array;
  /** A coarser net of the same rays; `other` counts its triangles. */
  net: Uint32Array;
}
const STEPS = 90;
const NODE = 7;
/** Each ray starts so far away: there all holes are as one. */
const START = 60;
/** Light crosses between the holes: in a box round them with this margin, of so many cells a side. */
const MARGIN = 0.2;
const CELLS = 32;
/** A ray counts as hitting a triangle also this far beside it; squared, as a share of its longest side. */
const BESIDE = 0.02;
/** A focus is known less well than a crossing: only to so many steps. */
const LATE = 0.3;

/** Light from these directions, followed back until the time `last`. */
function lightFrom(holes: readonly Hole[], h: number, last: number, points: readonly number[][]) {
  const n = points.length;
  const mass = holes.reduce((s, q) => s + q[3], 0);
  const middle = [0, 1, 2].map((k) => holes.reduce((s, q) => s + (q[k] * q[3]) / mass, 0));
  const first = radius(mass, h) ** 2 / START;
  const e = Math.log(last / first) / STEPS;
  const way = new Float32Array(NODE * n * (STEPS + 1));
  const light = follow(holes, h);
  const [y, m, r1, r2, r3, r4] = Array.from({ length: 6 }, () => new Float64Array(6));
  points.forEach((p, i) => {
    for (let a = 0; a < 3; a++) {
      y[a] = middle[a] + START * p[a];
      y[a + 3] = -p[a];
    }
    for (let k = 0; ; k++) {
      const s = first * Math.exp(e * k);
      const speed = light(y, s, r1);
      const at = NODE * (i * (STEPS + 1) + k);
      for (let a = 0; a < 3; a++) {
        way[at + a] = y[a];
        way[at + a + 3] = -y[a + 3];
      }
      way[at + 6] = e * speed;
      if (k === STEPS) return;
      const middle = s * Math.exp(e / 2);
      for (let j = 0; j < 6; j++) m[j] = y[j] + (e / 2) * r1[j];
      light(m, middle, r2);
      for (let j = 0; j < 6; j++) m[j] = y[j] + (e / 2) * r2[j];
      light(m, middle, r3);
      for (let j = 0; j < 6; j++) m[j] = y[j] + e * r3[j];
      light(m, s * Math.exp(e), r4);
      for (let j = 0; j < 6; j++) y[j] += (e / 6) * (r1[j] + 2 * (r2[j] + r3[j]) + r4[j]);
      const long = Math.hypot(y[3], y[4], y[5]);
      for (let a = 3; a < 6; a++) y[a] /= long;
    }
  });
  return { first, last, way };
}

/** The time s at which light from this direction is at the distance d from the middle, if it comes straight. */
export function timeAlong(
  holes: readonly Hole[],
  h: number,
  direction: number[],
  d: number,
): number {
  const { first, last, way } = lightFrom(holes, h, 40, [direction]);
  const node = new Float64Array(NODE);
  let [a, b] = [0, STEPS];
  while (b - a > 1e-9) {
    const k = (a + b) / 2;
    place(way, 0, k, node);
    if (dot(node, direction) > d) a = k;
    else b = k;
  }
  return first * (last / first) ** (a / STEPS);
}

export function raysOf(holes: readonly Hole[], h: number, last: number, times: number): Rays {
  const { points, triangles } = icosphere(times);
  const n = points.length;
  const end = new Float32Array(n).fill(Infinity);
  const other = new Int32Array(n).fill(-1);
  const net = icosphere(times - 1).triangles;
  const rays = { ...lightFrom(holes, h, last, points), end, other, triangles, net };
  findEnds(rays, holes);
  return rays;
}

/** Place and direction inwards of light against ln s: x' = s k / U^2, k' = 2 s (g - k (k.g)) / U^3, g = grad V. */
function follow(holes: readonly Hole[], h: number) {
  const q = Float64Array.from(holes.flat());
  return (v: Float64Array, s: number, out: Float64Array): number => {
    let V = 0;
    let gx = 0;
    let gy = 0;
    let gz = 0;
    for (let i = 0; i < q.length; i += 4) {
      const x = v[0] - q[i];
      const a = v[1] - q[i + 1];
      const b = v[2] - q[i + 2];
      const d2 = x * x + a * a + b * b;
      const w = q[i + 3] / Math.sqrt(d2);
      const u = w / d2;
      V += w;
      gx -= u * x;
      gy -= u * a;
      gz -= u * b;
    }
    const U = h * s + V;
    const speed = s / (U * U);
    const turn = (2 * speed) / U;
    const along = gx * v[3] + gy * v[4] + gz * v[5];
    out[0] = speed * v[3];
    out[1] = speed * v[4];
    out[2] = speed * v[5];
    out[3] = turn * (gx - v[3] * along);
    out[4] = turn * (gy - v[4] * along);
    out[5] = turn * (gz - v[5] * along);
    return speed;
  };
}

/** The ray i after k steps, which need not be whole: place, direction outwards, way in one step. */
function place(way: Float32Array, i: number, k: number, out: Float64Array): void {
  const j = Math.min(STEPS - 1, Math.floor(k));
  const u = k - j;
  const v = 1 - u;
  const a = NODE * (i * (STEPS + 1) + j);
  const b = a + NODE;
  const p = v * v * (1 + 2 * u);
  const r = -u * v * v * way[a + 6];
  const t = u * u * v * way[b + 6];
  for (let c = 0; c < 3; c++) {
    const [f, g] = [way[a + c + 3], way[b + c + 3]];
    out[c] = p * way[a + c] + (1 - p) * way[b + c] + r * f + t * g;
    out[c + 3] = v * f + u * g;
  }
  out[6] = v * way[a + 6] + u * way[b + 6];
}

/** Fills in where each ray leaves the horizon: all go inwards together, until they run into one another. */
function findEnds({ way, end, other, triangles, net }: Rays, holes: readonly Hole[]): void {
  const n = end.length;
  const count = net.length / 3;
  const at = (i: number, k: number) => NODE * (i * (STEPS + 1) + k);
  // The box in which light can cross, divided into cells that know the triangles passing through them.
  const low = [0, 1, 2].map((a) => Math.min(...holes.map((q) => q[a])) - MARGIN);
  const high = [0, 1, 2].map((a) => Math.max(...holes.map((q) => q[a])) + MARGIN);
  const cell = Math.max(...high.map((x, a) => x - low[a])) / CELLS;
  const cellOf = (x: number, a: number) =>
    Math.min(CELLS - 1, Math.max(0, Math.floor((x - low[a]) / cell)));
  const head = new Int32Array(CELLS ** 3);
  let next = new Int32Array(4 * count);
  let whose = new Int32Array(4 * count);
  // Rays that started closer together than this do not cross before they are focused.
  const apart = Math.cos(3.5 * Math.sqrt((4 * Math.PI) / n));

  /** Until when a triangle can be run into: shortly after its last ray has left, unless it has turned over. */
  const over = new Uint8Array(count);
  /** The longest side of each now. */
  const size = new Float32Array(count);
  /** A ball round each on its way through the step: middle and radius. */
  const ball = new Float32Array(4 * count);
  const focus = new Float32Array(n).fill(Infinity);
  let before = new Float64Array(n);
  let now = new Float64Array(n);
  const [I, A, B, C] = Array.from({ length: 4 }, () => new Float64Array(NODE));
  const corners = [A, B, C];
  const p = new Float64Array(3);

  /**
   * When the ray i meets the triangle q within the step after k: when the place of the triangle that is
   * nearest passes it. Shortly before a focus triangles are needles; where on them the ray arrives is
   * then uncertain, but not when.
   */
  const meet = (i: number, q: number, k: number): number => {
    let t = 0.5;
    for (let turn = 0; turn < 8; turn++) {
      place(way, i, k + t, I);
      place(way, net[3 * q], k + t, A);
      place(way, net[3 * q + 1], k + t, B);
      place(way, net[3 * q + 2], k + t, C);
      const w = nearest(I, A, B, C);
      bent(corners, w, p);
      const [mx, my, mz] = [I[0] - p[0], I[1] - p[1], I[2] - p[2]];
      const ox = w[0] * A[3] + w[1] * B[3] + w[2] * C[3];
      const oy = w[0] * A[4] + w[1] * B[4] + w[2] * C[4];
      const oz = w[0] * A[5] + w[1] * B[5] + w[2] * C[5];
      const long = ox * ox + oy * oy + oz * oz;
      const ahead = mx * ox + my * oy + mz * oz;
      const beside = mx * mx + my * my + mz * mz - (ahead * ahead) / long;
      const size = Math.max(apartness(A, B), apartness(B, C), apartness(C, A));
      if (beside > size) return Infinity;
      const step = ahead / (I[6] * (I[3] * ox + I[4] * oy + I[5] * oz) - A[6] * long);
      t += step;
      if (!(Math.abs(t - 0.5) < 1)) return Infinity;
      if (Math.abs(step) < 1e-3)
        return t > -0.02 && t < 1.02 && beside < BESIDE * size ? k + t : Infinity;
    }
    return Infinity;
  };

  const normal = (a: number, b: number, c: number): [number, number, number] => {
    const [ex, ey, ez] = [way[b] - way[a], way[b + 1] - way[a + 1], way[b + 2] - way[a + 2]];
    const [fx, fy, fz] = [way[c] - way[a], way[c + 1] - way[a + 1], way[c + 2] - way[a + 2]];
    return [ey * fz - ez * fy, ez * fx - ex * fz, ex * fy - ey * fx];
  };
  const gapOf = (a: number, b: number): number =>
    Math.sqrt(
      (way[a] - way[b]) ** 2 + (way[a + 1] - way[b + 1]) ** 2 + (way[a + 2] - way[b + 2]) ** 2,
    );
  /** How far one node lies outside the plane through another. */
  const side = (p: number, q: number): number =>
    (way[p] - way[q]) * way[q + 3] +
    (way[p + 1] - way[q + 1]) * way[q + 4] +
    (way[p + 2] - way[q + 2]) * way[q + 5];

  for (let k = 0; k < STEPS; k++) {
    now.fill(0);
    for (let q = 0; q < triangles.length; q += 3) {
      const [a, b, c] = [at(triangles[q], k), at(triangles[q + 1], k), at(triangles[q + 2], k)];
      const [x, y, z] = normal(a, b, c);
      now[triangles[q]] += x * way[a + 3] + y * way[a + 4] + z * way[a + 5];
      now[triangles[q + 1]] += x * way[b + 3] + y * way[b + 4] + z * way[b + 5];
      now[triangles[q + 2]] += x * way[c + 3] + y * way[c + 4] + z * way[c + 5];
    }
    head.fill(-1);
    let used = 0;
    for (let q = 0; q < count; q++) {
      const [i, j, l] = [net[3 * q], net[3 * q + 1], net[3 * q + 2]];
      const [a, b, c] = [at(i, k), at(j, k), at(l, k)];
      if (over[q]) continue;
      const [x, y, z] = normal(a, b, c);
      const turned = x * way[a + 3] + y * way[a + 4] + z * way[a + 5];
      if (turned <= 0 || Math.max(end[i], end[j], end[l]) < k - 1) {
        over[q] = 1;
        continue;
      }
      size[q] = Math.max(gapOf(a, b), gapOf(b, c), gapOf(c, a));
      let wide = 0;
      for (let s = 0; s < 3; s++)
        ball[4 * q + s] =
          (way[a + s] +
            way[b + s] +
            way[c + s] +
            way[a + NODE + s] +
            way[b + NODE + s] +
            way[c + NODE + s]) /
          6;
      for (const j of [a, b, c, a + NODE, b + NODE, c + NODE])
        wide = Math.max(
          wide,
          (way[j] - ball[4 * q]) ** 2 +
            (way[j + 1] - ball[4 * q + 1]) ** 2 +
            (way[j + 2] - ball[4 * q + 2]) ** 2,
        );
      ball[4 * q + 3] = Math.sqrt(wide) + 0.15 * size[q];
      const from = [0, 0, 0];
      const to = [0, 0, 0];
      let outside = false;
      for (let s = 0; s < 3; s++) {
        const least = Math.min(
          way[a + s],
          way[b + s],
          way[c + s],
          way[a + NODE + s],
          way[b + NODE + s],
          way[c + NODE + s],
        );
        const most = Math.max(
          way[a + s],
          way[b + s],
          way[c + s],
          way[a + NODE + s],
          way[b + NODE + s],
          way[c + NODE + s],
        );
        if (most < low[s] || least > high[s]) outside = true;
        // Whoever looks for it does so from the middle of a step: half of one is added.
        const more = 0.1 * (most - least) + 0.55 * way[a + 6];
        from[s] = cellOf(least - more, s);
        to[s] = cellOf(most + more, s);
      }
      if (outside) continue;
      for (let r = from[2]; r <= to[2]; r++)
        for (let s = from[1]; s <= to[1]; s++)
          for (let m = from[0]; m <= to[0]; m++) {
            if (used === next.length) {
              next = grown(next);
              whose = grown(whose);
            }
            const h = m + CELLS * (s + CELLS * r);
            whose[used] = q;
            next[used] = head[h];
            head[h] = used++;
          }
    }
    for (let i = 0; i < n; i++) {
      // A ray leaves at the latest where the light round it is focused: where the triangles at it turn over.
      if (now[i] <= 0 && focus[i] === Infinity) focus[i] = k - 1 + before[i] / (before[i] - now[i]);
      if (used === 0 || end[i] < Infinity || k > focus[i] + LATE) continue;
      const a = at(i, k);
      const b = a + NODE;
      let far = false;
      for (let s = 0; s < 3; s++) far ||= way[a + s] < low[s] || way[a + s] > high[s];
      if (far) continue;
      const [mx, my, mz] = [0, 1, 2].map((s) => (way[a + s] + way[b + s]) / 2);
      const [x, y, z] = [cellOf(mx, 0), cellOf(my, 1), cellOf(mz, 2)];
      for (let e = head[x + CELLS * (y + CELLS * z)]; e >= 0; e = next[e]) {
        const q = 4 * whose[e];
        const far2 = (mx - ball[q]) ** 2 + (my - ball[q + 1]) ** 2 + (mz - ball[q + 2]) ** 2;
        if (far2 > (ball[q + 3] + way[a + 6] / 2) ** 2) continue;
        const c = at(net[3 * whose[e]], k);
        const long = size[whose[e]];
        // Within the step it must pass from one side of the triangle to the other, which may be bent.
        const here = side(a, c);
        const there = side(b, c + NODE);
        const slack = 0.1 * Math.abs(there - here) + 0.4 * long;
        // Nor may it come clearly later than what is found already.
        if (here - there > 0 && here / (here - there) > end[i] - k + 0.5 + long / (here - there))
          continue;
        if (Math.min(here, there) > slack || Math.max(here, there) < -slack) continue;
        const [d, g] = [at(i, 0) + 3, at(net[3 * whose[e]], 0) + 3];
        if (way[d] * way[g] + way[d + 1] * way[g + 1] + way[d + 2] * way[g + 2] > apart) continue;
        const when = meet(i, whose[e], k);
        if (when >= Math.min(end[i], focus[i] + LATE)) continue;
        end[i] = when;
        other[i] = whose[e];
      }
    }
    [before, now] = [now, before];
  }
  for (let i = 0; i < n; i++) if (other[i] < 0) end[i] = focus[i];
}

const grown = (list: Int32Array): Int32Array<ArrayBuffer> => {
  const longer = new Int32Array(2 * list.length);
  longer.set(list);
  return longer;
};

/** A place on a curved triangle: half on it, half on the planes through its corners across their normals. */
function bent(corners: readonly Float64Array[], w: readonly number[], p: Float64Array): void {
  p.fill(0);
  for (let i = 0; i < 3; i++) for (let a = 0; a < 3; a++) p[a] += w[i] * corners[i][a];
  const [x, y, z] = p;
  for (let i = 0; i < 3; i++) {
    const c = corners[i];
    const above = (x - c[0]) * c[3] + (y - c[1]) * c[4] + (z - c[2]) * c[5];
    for (let a = 0; a < 3; a++) p[a] -= (w[i] / 2) * above * c[a + 3];
  }
}

const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const apartness = (a: ArrayLike<number>, b: ArrayLike<number>) =>
  (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/** The shares of the corners in the place of a triangle that is nearest to p (Ericson 2005, 5.1.5). */
function nearest(
  p: Float64Array,
  a: Float64Array,
  b: Float64Array,
  c: Float64Array,
): [number, number, number] {
  const along = (u: Float64Array, v: Float64Array, w: Float64Array) =>
    (v[0] - u[0]) * (p[0] - w[0]) + (v[1] - u[1]) * (p[1] - w[1]) + (v[2] - u[2]) * (p[2] - w[2]);
  const [d1, d2] = [along(a, b, a), along(a, c, a)];
  if (d1 <= 0 && d2 <= 0) return [1, 0, 0];
  const [d3, d4] = [along(a, b, b), along(a, c, b)];
  if (d3 >= 0 && d4 <= d3) return [0, 1, 0];
  const [d5, d6] = [along(a, b, c), along(a, c, c)];
  if (d6 >= 0 && d5 <= d6) return [0, 0, 1];
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return [-d3 / (d1 - d3), d1 / (d1 - d3), 0];
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return [-d6 / (d2 - d6), 0, d2 / (d2 - d6)];
  const va = d3 * d6 - d5 * d4;
  const [e, f] = [d4 - d3, d5 - d6];
  if (va <= 0 && e >= 0 && f >= 0) return [0, f / (e + f), e / (e + f)];
  const all = va + vb + vc;
  return [va / all, vb / all, vc / all];
}

/** The horizon at one time: the rays that are still on it, cut off along the creases. */
export interface Cut {
  places: Float32Array;
  normals: Float32Array;
  index: Uint32Array;
  /** Closed lines along the creases, one for each patch; with every place how sharp the crease is, 0 to 1. */
  creases: { line: number[][]; sharp: number[] }[];
  pieces: number;
  /** In units of 4 pi. */
  area: number;
}

export function horizonAt(rays: Rays, holes: readonly Hole[], h: number, s: number): Cut {
  const { first, last, way, end, other, triangles, net } = rays;
  const n = end.length;
  const k = Math.min(STEPS, Math.max(0, (Math.log(s / first) / Math.log(last / first)) * STEPS));
  const nodes = Array.from({ length: n }, (_, i) => {
    const node = new Float64Array(NODE);
    if (end[i] > k - 3) place(way, i, k, node);
    return node;
  });
  /** How sharp the crease is on which a ray ends: the sine of half the angle between the two. */
  const sharp = nodes.map((node, i) => {
    if (other[i] < 0) return 0;
    const q = nodes[net[3 * other[i]]];
    return Math.sqrt(Math.max(0, (1 - dot(node.subarray(3), q.subarray(3))) / 2));
  });
  /**
   * New points, where a side of a triangle leaves the horizon: between the ray that is still on it and
   * the place at which the other one left. (Rays that have left are soon far away, and tell nothing.)
   * Towards rays that never leave the time grows like a logarithm: its exponential is even.
   */
  const made = new Map<number, number>();
  const there = new Float64Array(NODE);
  const share = (step: number): number => Math.exp(-0.12 * (step - k));
  const cut = (i: number, j: number): number => {
    const key = i * n + j;
    const old = made.get(key);
    if (old !== undefined) return old;
    const t = (1 - share(end[i])) / (share(end[j]) - share(end[i]));
    place(way, j, end[j], there);
    const node = new Float64Array(NODE);
    for (let a = 0; a < 6; a++) node[a] = (1 - t) * nodes[i][a] + t * there[a];
    const long = Math.hypot(node[3], node[4], node[5]);
    for (let a = 3; a < 6; a++) node[a] /= long;
    sharp.push((1 - t) * sharp[i] + t * sharp[j]);
    made.set(key, nodes.push(node) - 1);
    return nodes.length - 1;
  };
  const parent = Int32Array.from({ length: n }, (_, i) => i);
  const root = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  const index: number[] = [];
  const edges = new Map<number, number>();
  for (let q = 0; q < triangles.length; q += 3) {
    const corners = [triangles[q], triangles[q + 1], triangles[q + 2]];
    const alive = corners.filter((i) => end[i] > k);
    for (const i of alive) parent[root(i)] = root(alive[0]);
    if (alive.length === 0) continue;
    if (alive.length === 3) {
      index.push(...corners);
      continue;
    }
    // Along a crease the light of two patches touches: they are one piece. Each triangle of the net is
    // four of the fine ones.
    for (const i of alive)
      if (other[i] >= 0)
        for (let a = 0; a < 12; a++) {
          const j = triangles[12 * other[i] + a];
          if (end[j] > k) parent[root(j)] = root(i);
        }
    // Turned so that the odd one out comes first.
    const odd = corners.findIndex((i) => end[i] > k === (alive.length === 1));
    const [o, p, r] = [0, 1, 2].map((a) => corners[(odd + a) % 3]);
    if (alive.length === 1) {
      const [x, y] = [cut(o, p), cut(o, r)];
      index.push(o, x, y);
      edges.set(x, y);
    } else {
      const [x, y] = [cut(p, o), cut(r, o)];
      index.push(x, p, r, x, r, y);
      edges.set(y, x);
    }
  }
  let area = 0;
  const m = new Float64Array(3);
  for (let q = 0; q < index.length; q += 3) {
    const [a, b, c] = [nodes[index[q]], nodes[index[q + 1]], nodes[index[q + 2]]];
    const [e, f] = [b.map((x, i) => x - a[i]), c.map((x, i) => x - a[i])];
    bent([a, b, c], [1 / 3, 1 / 3, 1 / 3], m);
    const cross = Math.hypot(
      e[1] * f[2] - e[2] * f[1],
      e[2] * f[0] - e[0] * f[2],
      e[0] * f[1] - e[1] * f[0],
    );
    const V = holes.reduce(
      (v, p) => v + p[3] / Math.hypot(m[0] - p[0], m[1] - p[1], m[2] - p[2]),
      0,
    );
    area += (cross / 2) * (h * s + V) ** 2;
  }
  // Only the points in use are handed on.
  const used = new Map<number, number>();
  for (const i of index) if (!used.has(i)) used.set(i, used.size);
  const pick = (from: number) => {
    const list = new Float32Array(3 * used.size);
    for (const [i, j] of used) list.set(nodes[i].subarray(from, from + 3), 3 * j);
    return list;
  };
  return {
    places: pick(0),
    normals: pick(3),
    index: Uint32Array.from(index, (i) => used.get(i)!),
    creases: loops(edges).map((l) => ({
      line: l.map((i) => [...nodes[i].subarray(0, 3)]),
      sharp: l.map((i) => sharp[i]),
    })),
    pieces: new Set(index.filter((i) => i < n).map(root)).size,
    area: area / (4 * Math.PI),
  };
}

/** Closed lines, from what comes after each of their points. */
function loops(after: Map<number, number>): number[][] {
  const found: number[][] = [];
  for (const start of after.keys()) {
    const line: number[] = [];
    for (let i = start; after.has(i);) {
      line.push(i);
      const next = after.get(i)!;
      after.delete(i);
      i = next;
    }
    if (line.length > 2) found.push(line);
  }
  return found;
}
