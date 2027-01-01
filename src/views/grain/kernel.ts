import { chance } from '../../maths/random';

/**
 * Convex polyhedra of fixed face areas, moved by their own volume (Bianchi, Donà and Speziale 1009.3402). Three numbers
 * for each face are its area times its direction outwards; together they sum to zero, and by a theorem of Minkowski they
 * determine the solid.
 */
export type Areas = readonly number[];
type Place = readonly [number, number, number];

export interface Solid {
  areas: Areas;
  /** How far each face is from the centre of mass. */
  heights: Float64Array;
  /** The corners of each face, counterclockwise from outside, and the face behind the side that begins at each. */
  corners: Place[][];
  beside: number[][];
  /** The centre of each face. */
  centres: Place[];
  volume: number;
}

const dot = (a: Place, b: Place) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const part = (list: ArrayLike<number>, i: number): Place => [
  list[3 * i],
  list[3 * i + 1],
  list[3 * i + 2],
];

/** The faces of the solid whose planes have these directions n and heights h: each plane, cut by all others. */
function cut(n: readonly Place[], h: Float64Array) {
  const area = new Float64Array(h.length);
  const corners: Place[][] = [];
  const beside: number[][] = [];
  const centres: Place[] = [];
  n.forEach((m, i) => {
    const s = Math.hypot(m[1], m[2]) > 0.6 ? 1 / Math.hypot(m[1], m[2]) : 0;
    const t = 1 / Math.hypot(m[0], m[2]);
    const u: Place = s ? [0, m[2] * s, -m[1] * s] : [-m[2] * t, 0, m[0] * t];
    const w: Place = [
      m[1] * u[2] - m[2] * u[1],
      m[2] * u[0] - m[0] * u[2],
      m[0] * u[1] - m[1] * u[0],
    ];
    // Two numbers in the plane, and the face behind the side that begins there.
    let ring: Place[] = [[-1e3, -1e3, -1], [1e3, -1e3, -1], [1e3, 1e3, -1], [-1e3, 1e3, -1]]; // prettier-ignore
    for (let j = 0; j < n.length && ring.length; j++) {
      if (j === i) continue;
      const [a, b, c] = [dot(u, n[j]), dot(w, n[j]), h[j] - dot(m, n[j]) * h[i]];
      const kept: Place[] = [];
      ring.forEach((p, k) => {
        const q = ring[(k + 1) % ring.length];
        const [fp, fq] = [a * p[0] + b * p[1] - c, a * q[0] + b * q[1] - c];
        const r = fp / (fp - fq);
        const between = (k: number) => p[k] + r * (q[k] - p[k]);
        if (fp <= 0) {
          kept.push(p);
          if (fq > 0) kept.push([between(0), between(1), j]);
        } else if (fq <= 0) kept.push([between(0), between(1), p[2]]);
      });
      ring = kept;
    }
    const inSpace = ([x, y]: Place): Place => [
      h[i] * m[0] + x * u[0] + y * w[0],
      h[i] * m[1] + x * u[1] + y * w[1],
      h[i] * m[2] + x * u[2] + y * w[2],
    ];
    let [x, y] = [0, 0];
    for (let k = 1; k + 1 < ring.length; k++) {
      const [p, q, r] = [ring[0], ring[k], ring[k + 1]];
      const a = ((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) / 2;
      area[i] += a;
      x += (a * (p[0] + q[0] + r[0])) / 3;
      y += (a * (p[1] + q[1] + r[1])) / 3;
    }
    corners.push(ring.map(inSpace));
    beside.push(ring.map((p) => p[2]));
    centres.push(inSpace([x / (area[i] || 1), y / (area[i] || 1), 0]));
  });
  return { area, corners, beside, centres };
}

/** x in M x = b, for a small matrix in rows, by elimination. */
function solve(rows: number[][], b: readonly number[]): number[] {
  const n = b.length;
  const M = rows.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let best = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[best][c])) best = r;
    [M[c], M[best]] = [M[best], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = M[i][n];
    for (let j = i + 1; j < n; j++) sum -= M[i][j] * x[j];
    x[i] = sum / M[i][i];
  }
  return x;
}

/** Nothing flatter than this is built: volume squared over the cube of the area of the skin, 1/(36π) for a ball. */
const FLAT = 2e-5;

/**
 * The solid with these face areas and directions: the heights of its faces by Newton's method, in which the area of a
 * face changes with the height of its neighbour by the length of their edge over the sine of the angle between them.
 */
export function solid(areas: Areas, near?: Float64Array): Solid | null {
  const count = areas.length / 3;
  const size = Array.from({ length: count }, (_, i) => Math.hypot(...part(areas, i)));
  const n = size.map((a, i) => part(areas, i).map((x) => x / a) as unknown as Place);
  const [all, most] = [size.reduce((a, b) => a + b, 0), Math.max(...size)];
  if (!(Math.min(...size) > 1e-9 * most)) return null;
  let h = near?.length === count ? near.slice() : new Float64Array(count).fill(Math.sqrt(all / (4 * Math.PI))); // prettier-ignore
  const missing = (area: Float64Array) =>
    Math.sqrt(area.reduce((s, x, i) => s + (size[i] - x) ** 2, 0));
  let now = cut(n, h);
  for (let times = 0; times < 60; times++) {
    // The origin is not determined by this: it goes to the mean of the centres.
    const skin = now.area.reduce((a, b) => a + b, 0);
    if (!(skin > 0)) return null;
    const c = [0, 1, 2].map(
      (k) => now.centres.reduce((s, p, i) => s + now.area[i] * p[k], 0) / skin,
    ) as unknown as Place;
    const moved = ([x, y, z]: Place): Place => [x - c[0], y - c[1], z - c[2]];
    h = h.map((x, i) => x - dot(n[i], c));
    now = {
      ...now,
      corners: now.corners.map((f) => f.map(moved)),
      centres: now.centres.map(moved),
    };
    const miss = missing(now.area);
    if (miss < 1e-12 * most) break;
    const M = n.map((a) => n.map((b) => dot(a, b)));
    now.beside.forEach((list, i) =>
      list.forEach((j, k) => {
        if (j < 0) return;
        const [p, q] = [now.corners[i][k], now.corners[i][(k + 1) % list.length]];
        const cos = dot(n[i], n[j]);
        const sin = Math.sqrt(Math.max(1e-300, 1 - cos * cos));
        const long = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
        M[i][j] += long / sin;
        M[i][i] -= (long * cos) / sin;
      }),
    );
    const by = solve(M, [...size].map((a, i) => a - now.area[i])); // prettier-ignore
    let found = false;
    for (let s = 1; s > 1e-9 && !found; s /= 2) {
      const next = h.map((x, i) => x + s * by[i]);
      if (!next.every((x) => x > 1e-9)) continue;
      const then = cut(n, next);
      if (missing(then.area) < miss * (1 - 1e-4 * s)) [h, now, found] = [next, then, true];
    }
    if (!found) break;
  }
  const volume = now.area.reduce((s, a, i) => s + (a * h[i]) / 3, 0);
  if (!(missing(now.area) < 1e-7 * most) || !(volume ** 2 > FLAT * all ** 3)) return null;
  // At the end the origin goes to the centre of mass: of each pyramid over a face it lies a quarter of the way from it.
  const mass = [0, 1, 2].map(
    (k) => now.centres.reduce((s, p, i) => s + ((now.area[i] * h[i]) / 4) * p[k], 0) / volume,
  ) as unknown as Place;
  const from = ([x, y, z]: Place): Place => [x - mass[0], y - mass[1], z - mass[2]];
  return {
    areas,
    heights: h.map((x, i) => x - dot(n[i], mass)),
    volume,
    corners: now.corners.map((f) => f.map(from)),
    beside: now.beside,
    centres: now.centres.map(from),
  };
}

/** Each face turns about the line to its centre: dA/dt = {A, V} = ½ c × A, with the bracket {Aˣ, Aʸ} = Aᶻ. */
export const turning = ({ areas, centres }: Solid): number[] =>
  centres.flatMap((c, i) => {
    const a = part(areas, i);
    return [
      (c[1] * a[2] - c[2] * a[1]) / 2,
      (c[2] * a[0] - c[0] * a[2]) / 2,
      (c[0] * a[1] - c[1] * a[0]) / 2,
    ];
  });

/** The solid after the time dt: one step of Runge and Kutta. Nothing if it has become too flat to be built. */
export function later(s: Solid, dt: number): Solid | null {
  const plus = (k: readonly number[], by: number) => s.areas.map((x, i) => x + by * k[i]);
  const k1 = turning(s);
  const b = solid(plus(k1, dt / 2), s.heights);
  const k2 = b && turning(b);
  const c = k2 && solid(plus(k2, dt / 2), b.heights);
  const k3 = c && turning(c);
  const d = k3 && solid(plus(k3, dt), c.heights);
  if (!d) return null;
  const k4 = turning(d);
  return solid(
    plus(
      k1.map((x, i) => x + 2 * k2![i] + 2 * k3[i] + k4[i]),
      dt / 6,
    ),
    d.heights,
  );
}

/**
 * The same areas in directions near these that close up. All faces give way together, but for one that is held: the
 * shift c with Σ |Aᵢ| (Aᵢ − c)/|Aᵢ − c| = 0 is the least value of a convex function, by Newton's method.
 */
export function closed(areas: Areas, sizes: readonly number[], held = -1): number[] | null {
  const a = sizes.map((_, i) => part(areas, i));
  let c: Place = [0, 0, 0];
  const at = (c: Place) => {
    const sum = held < 0 ? [0, 0, 0] : a[held].map((x) => x);
    let value = held < 0 ? 0 : -dot(a[held], c);
    const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; // prettier-ignore
    a.forEach((p, i) => {
      if (i === held) return;
      const d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
      const r = Math.hypot(...d) || 1e-12;
      value += sizes[i] * r;
      for (let k = 0; k < 3; k++) {
        sum[k] += (sizes[i] * d[k]) / r;
        for (let l = 0; l < 3; l++)
          M[k][l] += (sizes[i] / r) * ((k === l ? 1 : 0) - (d[k] * d[l]) / r ** 2);
      }
    });
    return { value, sum, M };
  };
  let now = at(c);
  for (let times = 0; times < 80 && Math.hypot(...now.sum) > 1e-15 * a.length; times++) {
    const by = solve(
      now.M.map((row, k) => row.map((x, l) => x + (k === l ? 1e-9 : 0))),
      now.sum,
    );
    let found = false;
    for (let s = 1; s > 1e-6 && !found; s /= 2) {
      const next = c.map((x, k) => x + s * by[k]) as unknown as Place;
      const then = at(next);
      const better = then.value < now.value || Math.hypot(...then.sum) < Math.hypot(...now.sum);
      if (better) [c, now, found] = [next, then, true];
    }
    if (!found) break;
  }
  if (!(Math.hypot(...now.sum) < 1e-9)) return null;
  return a.flatMap((p, i) => {
    if (i === held) return [...p];
    const d = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
    const r = Math.hypot(...d);
    return d.map((x) => (x * sizes[i]) / r);
  });
}

/** How many edges there are: where more than three faces meet in a corner, those without a length do not count. */
export const edgesOf = ({ corners }: Solid): number =>
  corners.reduce((n, ring) => n + ring.filter((p, k) => { const q = ring[(k + 1) % ring.length]; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1e-7; }).length, 0) / 2; // prettier-ignore

/** One of many grains with so many faces of area 1, the same for the same seed. */
export function grown(faces: number, seed: number): Solid {
  const { uniform } = chance(seed, faces);
  for (;;) {
    const list = Array.from({ length: faces }, () => {
      const [z, f] = [2 * uniform() - 1, 2 * Math.PI * uniform()];
      const r = Math.sqrt(1 - z * z);
      return [r * Math.cos(f), r * Math.sin(f), z];
    }).flat();
    const areas = closed(list, new Array<number>(faces).fill(1));
    const made = areas && solid(areas);
    if (made) return made;
  }
}

/** How far apart two grains with the same faces are. */
export const apart = (a: Areas, b: Areas): number => Math.hypot(...a.map((x, i) => x - b[i]));

/**
 * The time after which a grain with four faces of area 1 and this volume is back where it was. With p = |A₁ + A₂| its
 * motion is that of a point: (2V dp/dt)² = (p (4 − p²)/18)² − V⁴ (Bianchi and Haggard 1208.2228).
 */
export function swing(volume: number): number {
  const over = (p: number) => (p * (4 - p * p)) / 18;
  const top = 2 / Math.sqrt(3);
  const edge = (low: number, high: number) => {
    for (let i = 0; i < 100; i++) {
      const p = (low + high) / 2;
      if (over(p) < volume ** 2) low = p;
      else high = p;
    }
    return (low + high) / 2;
  };
  const [least, most] = [edge(0, top), edge(2, top)];
  const [middle, wide] = [(least + most) / 2, (most - least) / 2];
  // With p = middle + half sin θ what is under the root vanishes like cos² θ at both ends; the midpoint rule is then exact.
  let sum = 0;
  const steps = 400;
  for (let i = 0; i < steps; i++) {
    const th = Math.PI * ((i + 0.5) / steps - 0.5);
    const p = middle + wide * Math.sin(th);
    sum += (wide * Math.cos(th)) / Math.sqrt(over(p) ** 2 - volume ** 4);
  }
  return (4 * volume * sum * Math.PI) / steps;
}
