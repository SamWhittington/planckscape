import type { Shape } from '../../look/bodies';
import { sheet } from '../../look/shapes';

/**
 * The event horizon while a small spinning hole falls through a horizon so large that it is flat
 * (Emparan and Martinez 1603.00712; with spin Gadioux, Hennigar and Reall 2407.07962). G = c = 1, and
 * the small hole has mass 1.
 *
 * Near the small hole space is exactly that of Kerr. The horizon consists of the light that arrives
 * far away, in the direction of the large hole, all at once (t - r - 2 ln r = 0): followed back, each
 * ray is on the horizon until it meets another one, and there is a crease. A ray is named by its place
 * (x, y) on the sky of that distant observer; its path is that of light/kerr.ts, with the time added.
 */

/** Where a ray is, in the coordinates of the drawing, and when. */
export type Event = readonly [x: number, y: number, z: number, t: number];

export interface Setting {
  spin: number;
  /** The angle between the spin and the direction of the large hole. */
  tilt: number;
}

/** A ray under way: 1/r, n, their rates, the phase, and the regular part of its time. */
type Way = [number, number, number, number, number, number, number, number, number, number];

const start = ({ tilt }: Setting, x: number, y: number): Way => {
  const [s, c] = [Math.sin(tilt), Math.cos(tilt)];
  return [0, 1, s, 0, c, -y * c, x, y * s, 0, 0];
};

/** The rates of all of these in Mino time, backwards. */
function rates({ spin: a, tilt }: Setting, x: number, y: number): (w: Way, out: Way) => void {
  const L = -x * Math.sin(tilt);
  const Q = (x * x - a * a) * Math.cos(tilt) ** 2 + y * y;
  const [A, B, C] = [a * a - Q - L * L, 2 * (Q + (L - a) ** 2), -a * a * Q];
  const a2 = a * a;
  const q = a2 - a * L;
  const k = Q + L * L;
  return (y, out) => {
    const [w, v, , , z] = y;
    const D = 1 - w * (2 - a2 * w);
    const pull = k + 2 * a2 * z * z;
    out[0] = v;
    out[1] = w * (A + w * (1.5 * B + 2 * C * w));
    out[2] = y[5];
    out[3] = y[6];
    out[4] = y[7];
    out[5] = -pull * y[2];
    out[6] = -pull * y[3];
    out[7] = (a2 - pull) * z;
    out[8] = (-a * w * (2 - a * L * w)) / D;
    // t = r + 2 ln r + U; here is the rate of U, which stays finite at w = 0.
    out[9] =
      ((1 + 2 * w) * (A + w * (B + C * w))) / (1 + v) -
      (q + 4 - 2 * a2 * w + a2 * q * w * w) / D -
      a * L +
      a2 * (1 - z * z);
  };
}

const [K1, K2, K3, K4, M] = Array.from({ length: 5 }, () => new Array(10).fill(0) as Way);
/** One step of the classical method of order 4. */
function advance(f: (w: Way, out: Way) => void, y: Way, h: number, out: Way): Way {
  f(y, K1);
  for (let i = 0; i < 10; i++) M[i] = y[i] + (h / 2) * K1[i];
  f(M, K2);
  for (let i = 0; i < 10; i++) M[i] = y[i] + (h / 2) * K2[i];
  f(M, K3);
  for (let i = 0; i < 10; i++) M[i] = y[i] + h * K3[i];
  f(M, K4);
  for (let i = 0; i < 10; i++) out[i] = y[i] + (h / 6) * (K1[i] + 2 * K2[i] + 2 * K3[i] + K4[i]);
  return out;
}

const timeOf = (y: Way) => 1 / y[0] - 2 * Math.log(y[0]) + y[9];

/** The place in coordinates in which both papers draw; not an embedding. */
function eventOf({ spin: a }: Setting, y: Way): Event {
  const [w, , nx, ny, nz, , , , p] = y;
  const r = 1 / w;
  const s2 = nx * nx + ny * ny;
  const wide = Math.sqrt(r * r + a * a + (2 * a * a * r * s2) / (r * r + a * a * nz * nz));
  const [c, s] = [Math.cos(p), Math.sin(p)];
  return [wide * (nx * c - ny * s), wide * (nx * s + ny * c), r * nz, timeOf(y)];
}

/** The ray after the Mino time tau, in so many equal steps: smooth in all that it depends on. */
function after(at: Setting, x: number, y: number, tau: number, steps = 90): Way {
  const f = rates(at, x, y);
  const w = start(at, x, y);
  for (let i = 0; i < steps; i++) advance(f, w, tau / steps, w);
  return w;
}

/** The ray at the time t. */
export function atTime(at: Setting, x: number, y: number, t: number): Event {
  const f = rates(at, x, y);
  const most = 0.16 / Math.sqrt(1 + x * x + y * y);
  const a2 = at.spin ** 2;
  let w = start(at, x, y);
  let next = [...w] as Way;
  let before = 1e6;
  for (let i = 0; i < 2000; i++) {
    // At the horizon of the small hole D is 0 and time has no end: steps get shorter, and never cross it.
    const D = 1 - w[0] * (2 - a2 * w[0]);
    const h = Math.min(most, (0.2 * D) / Math.max(1e-9, w[1] * (2 - 2 * a2 * w[0])));
    const now = timeOf(advance(f, w, h, next));
    if (now <= t) {
      // The last step ends when the time is met: found by false position (Illinois).
      let [lo, hi, a, b, side] = [0, h, before - t, now - t, 0];
      for (let k = 0; k < 40; k++) {
        const m = lo + ((hi - lo) * a) / (a - b);
        const e = timeOf(advance(f, w, m, next)) - t;
        if (Math.abs(e) < 1e-8) break;
        if (e > 0) {
          [lo, a] = [m, e];
          if (side > 0) b /= 2;
          side = 1;
        } else {
          [hi, b] = [m, e];
          if (side < 0) a /= 2;
          side = -1;
        }
      }
      return eventOf(at, next);
    }
    [w, next, before] = [next, w, now];
  }
  return eventOf(at, w);
}

/** A ray and its partner at the crease, where both are at one place at one time. */
export interface Pair {
  x: number;
  y: number;
  partner: readonly [x: number, y: number];
  /** Mino times of both on arrival. */
  tau: readonly [number, number];
  event: Event;
}

/** The partner of the ray (x, y), from a guess, by Newton's method; nothing if it is not found. */
export function meet(at: Setting, x: number, y: number, guess: readonly number[]): Pair | null {
  let v = [...guess];
  const e = 1e-5;
  for (let i = 0; i < 24; i++) {
    const one = eventOf(at, after(at, x, y, v[2]));
    const two = (a: number, b: number, c: number) => eventOf(at, after(at, a, b, c));
    const other = two(v[0], v[1], v[3]);
    const miss = one.map((p, k) => p - other[k]);
    const size = Math.max(...miss.map(Math.abs));
    if (size < 1e-9) return { x, y, partner: [v[0], v[1]], tau: [v[2], v[3]], event: one };
    if (!Number.isFinite(size)) return null;
    const slope = (f: (d: number) => Event) => {
      const [p, q] = [f(e), f(-e)];
      return p.map((z, k) => (z - q[k]) / (2 * e));
    };
    const columns = [
      slope((d) => two(v[0] + d, v[1], v[3])).map((z) => -z),
      slope((d) => two(v[0], v[1] + d, v[3])).map((z) => -z),
      slope((d) => eventOf(at, after(at, x, y, v[2] + d))),
      slope((d) => two(v[0], v[1], v[3] + d)).map((z) => -z),
    ];
    const step = solve4(columns, miss);
    const long = Math.max(...step.map(Math.abs));
    const fit = Math.min(1, 0.5 / long);
    v = v.map((z, k) => z - fit * step[k]);
  }
  return null;
}

/** Solves for the weights of four columns that make up b. */
function solve4(columns: number[][], b: number[]): number[] {
  const m = [0, 1, 2, 3].map((i) => [...columns.map((c) => c[i]), b[i]]);
  for (let i = 0; i < 4; i++) {
    let best = i;
    for (let k = i + 1; k < 4; k++) if (Math.abs(m[k][i]) > Math.abs(m[best][i])) best = k;
    [m[i], m[best]] = [m[best], m[i]];
    for (let k = 0; k < 4; k++) {
      if (k === i) continue;
      const c = m[k][i] / m[i][i];
      for (let j = i; j < 5; j++) m[k][j] -= c * m[i][j];
    }
  }
  return m.map((r, i) => r[4] / r[i]);
}

/** Half a turn in latitude takes about this long: far out, where rays meet. */
const halfTurn = (x: number, y: number) => Math.PI / Math.hypot(x, y);

/**
 * The rays that meet, on circles round the middle x = spin sin(tilt) of the sky: for each angle and
 * radius the event at which the ray ends. From far out inwards at the angles 0 and pi, then round
 * towards the angle at which partners become one and the crease ends in a caustic.
 */
export function creases(at: Setting, radii: readonly number[], angles: number): (Pair | null)[][] {
  const middle = at.spin * Math.sin(at.tilt);
  const table: (Pair | null)[][] = Array.from({ length: angles }, () => radii.map(() => null));
  const inwards = radii.map((r, i) => [r, i] as const).sort((a, b) => b[0] - a[0]);
  const label = (r: number, j: number) => {
    const f = (2 * Math.PI * j) / angles;
    return [middle + r * Math.cos(f), r * Math.sin(f)] as const;
  };
  const guessOf = (p: Pair) => [...p.partner, ...p.tau];
  for (const first of [0, angles / 2]) {
    let last: Pair | null = null;
    for (const [r, i] of inwards) {
      const [x, y] = label(r, first);
      const mirror = 2 * middle - x;
      const guess: number[] = last
        ? [
            last.partner[0] + (mirror - (2 * middle - last.x)),
            last.partner[1],
            ...last.tau.map((t) => (t * Math.hypot(last!.x - middle, last!.y)) / r),
          ]
        : [mirror, y, halfTurn(x, y), halfTurn(mirror, y)];
      const found: Pair | null = meet(at, x, y, guess);
      if (!found) break;
      table[first][i] = last = found;
    }
    for (const way of [1, -1])
      for (let i = 0; i < radii.length; i++) {
        let [before, here] = [null as Pair | null, table[first][i]];
        for (let k = 1; k < angles / 4 && here; k++) {
          const j = (first + way * k + angles) % angles;
          const [x, y] = label(radii[i], j);
          const g = guessOf(here);
          const old = before && guessOf(before);
          const next: Pair | null = meet(
            at,
            x,
            y,
            old
              ? g.map((v, m) => 2 * v - old[m])
              : [2 * here.x - x + (here.partner[0] - here.x), g[1] + y - here.y, g[2], g[3]],
          );
          // Partners that have run into one are no partners.
          if (!next || Math.hypot(next.partner[0] - x, next.partner[1] - y) < 0.25) break;
          table[j][i] = next;
          [before, here] = [here, next];
        }
      }
  }
  return table;
}

/** On which circles the rays are followed: closer together where the horizons touch. */
const RADII = [30, 20, 14, 10.5, 8.6, 7.4, 6.7, 6.2, 5.9, 5.7, 5.5, 5.3, 5.1, 4.9, 4.7, 4.5, 4.3];
const ANGLES = 32;

/** When each ray joins the horizon: for lines of rays at even angles round the middle of the sky. */
export interface Ends {
  middle: number;
  /** For each angle: radii, rising, and the times at which the rays end. */
  lines: { r: number[]; t: number[] }[];
}

/**
 * The ends of the rays for all angles. Next to the two angles at which partners become one, Newton's
 * method finds none; the time is smooth there, and four waves round the circle carry it across.
 */
export function endsOf(at: Setting): Ends {
  const table = creases(at, RADII, ANGLES);
  const angle = (j: number) => (2 * Math.PI * j) / ANGLES;
  const waves = (f: number) => [1, Math.cos(f), Math.sin(f), Math.cos(2 * f), Math.sin(2 * f)];
  const columns = RADII.map((r, i) => {
    const known = table.flatMap((line, j) =>
      line[i] ? [{ f: angle(j), t: line[i].event[3] }] : [],
    );
    if (known.length < 8) return null;
    // Least squares, with a hint of weight against waves that the known angles do not tell apart.
    const n = 5;
    const m = Array.from({ length: n }, (_, a) =>
      Array.from({ length: n + 1 }, (__, b) => (a === b && a > 2 ? 1e-3 : 0)),
    );
    for (const { f, t } of known) {
      const u = waves(f);
      for (let a = 0; a < n; a++) {
        for (let b = 0; b < n; b++) m[a][b] += u[a] * u[b];
        m[a][n] += u[a] * t;
      }
    }
    for (let a = 0; a < n; a++)
      for (let k = 0; k < n; k++) {
        if (k === a) continue;
        const c = m[k][a] / m[a][a];
        for (let b = a; b <= n; b++) m[k][b] -= c * m[a][b];
      }
    const weights = m.map((row, a) => row[n] / row[a]);
    return {
      r,
      at: (j: number) =>
        table[j][i]?.event[3] ?? waves(angle(j)).reduce((s, u, a) => s + u * weights[a], 0),
    };
  }).filter((c) => c !== null);
  columns.reverse();
  return {
    middle: at.spin * Math.sin(at.tilt),
    lines: Array.from({ length: ANGLES }, (_, j) => ({
      r: columns.map((c) => c.r),
      t: columns.map((c) => c.at(j)),
    })),
  };
}

/** The time at which the ray at this angle and radius ends: smooth between the lines and radii known. */
export function endAt({ lines }: Ends, angle: number, r: number): number {
  const n = lines.length;
  const j = ((((angle / (2 * Math.PI)) * n) % n) + n) % n;
  const first = Math.floor(j);
  const along = [-1, 0, 1, 2].map((k) => cubic(lines[(first + k + n) % n], r));
  return spline(along, j - first);
}
/** Catmull and Rom's cubic through four even values, between the middle two. */
const spline = ([a, b, c, d]: number[], u: number): number =>
  b + (u / 2) * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
function cubic({ r, t }: { r: number[]; t: number[] }, x: number): number {
  let i = 0;
  while (i < r.length - 2 && r[i + 1] < x) i++;
  const slope = (k: number) =>
    k <= 0
      ? (t[1] - t[0]) / (r[1] - r[0])
      : k >= r.length - 1
        ? (t.at(-1)! - t.at(-2)!) / (r.at(-1)! - r.at(-2)!)
        : parabola(k);
  const parabola = (k: number) => {
    const [h, g] = [r[k] - r[k - 1], r[k + 1] - r[k]];
    return ((t[k] - t[k - 1]) / h) * (g / (h + g)) + ((t[k + 1] - t[k]) / g) * (h / (h + g));
  };
  const h = r[i + 1] - r[i];
  const u = (x - r[i]) / h;
  const v = 1 - u;
  return (
    v * v * ((1 + 2 * u) * t[i] + u * h * slope(i)) +
    u * u * ((3 - 2 * u) * t[i + 1] - v * h * slope(i + 1))
  );
}

/** Where at this angle the rays that belong to the horizon at the time t end and begin again. */
export function gapAt(
  ends: Ends,
  angle: number,
  t: number,
): { inner: number; outer: number; last: number } {
  const { r } = ends.lines[0];
  const [lo, hi] = [r[0], r.at(-1)!];
  let best = lo;
  for (let i = 0; i <= 120; i++) {
    const x = lo + (Math.min(hi, 9) - lo) * (i / 120);
    if (endAt(ends, angle, x) > endAt(ends, angle, best)) best = x;
  }
  let width = 0.05;
  for (let i = 0; i < 24; i++, width *= 0.6)
    for (const x of [best - width, best + width])
      if (x > lo && endAt(ends, angle, x) > endAt(ends, angle, best)) best = x;
  const last = endAt(ends, angle, best);
  if (t >= last) return { inner: best, outer: best, last };
  const root = (a: number, b: number) => {
    if (endAt(ends, angle, a) > t) return a;
    for (let i = 0; i < 40; i++) {
      const m = (a + b) / 2;
      if (endAt(ends, angle, m) > t) b = m;
      else a = m;
    }
    return (a + b) / 2;
  };
  return { inner: root(lo, best), outer: root(hi, best), last };
}

/** The horizon at the time t: the small hole, the wall, and the line along which each ends. `extra` is the place of each ray on the sky. */
export interface Front {
  hole: Shape;
  wall: Shape;
  creases: number[][][];
  /** Where the horizons touch first, and when. */
  touch: readonly [number, number, number];
  meeting: number;
}
const ROUND = 112;
const ROWS = [34, 56];
/** Radius on the sky of the part of the wall that is drawn. */
const WIDE = 26;

export function frontAt(at: Setting, ends: Ends, t: number): Front {
  const angle = (j: number) => (2 * Math.PI * j) / ROUND;
  const gaps = Array.from({ length: ROUND }, (_, j) => gapAt(ends, angle(j), t));
  /** Rows of rays from one circle on the sky to another, closer together towards the crease, where the surface bends most. */
  const between = (rows: number, r: (row: number, column: number) => number): Shape => {
    const extra = new Float32Array(4 * (rows + 1) * ROUND);
    const part = sheet(
      rows + 1,
      ROUND,
      (i, j) => {
        const [x, y] = [r(i, j) * Math.cos(angle(j)), r(i, j) * Math.sin(angle(j))];
        extra.set([x, y], 4 * (i * ROUND + j));
        const [a, b, c] = atTime(at, ends.middle + x, y, t);
        return [a, b, c];
      },
      true,
    );
    return { ...part, extra };
  };
  const hole = between(ROWS[0], (i, j) => gaps[j].inner * (1 - (i / ROWS[0]) ** 2));
  const wall = between(
    ROWS[1],
    (i, j) => gaps[j].outer + (WIDE - gaps[j].outer) * (1 - i / ROWS[1]) ** 2,
  );
  const first = gaps.reduce((a, b, j) => (b.last < gaps[a].last ? j : a), 0);
  const [px, py, pz] = atTime(
    at,
    ends.middle + gapAt(ends, angle(first), Infinity).inner * Math.cos(angle(first)),
    gapAt(ends, angle(first), Infinity).inner * Math.sin(angle(first)),
    gaps[first].last,
  );
  // The ends of the lines that have a gap: a loop before the horizons touch, afterwards two arcs.
  const line = (s: Shape, row: number) => {
    const at = (j: number) =>
      Array.from(s.places.subarray(3 * (row * ROUND + j), 3 * (row * ROUND + j) + 3));
    const open = gaps.map((g) => t < g.last);
    if (open.every(Boolean)) return [[...gaps.keys(), 0].map(at)];
    const arcs: number[][][] = [];
    for (let j = 0; j < ROUND; j++) {
      if (!open[j] || open[(j + ROUND - 1) % ROUND]) continue;
      const arc: number[][] = [];
      for (let k = j; open[k % ROUND]; k++) arc.push(at(k % ROUND));
      arcs.push(arc);
    }
    return arcs;
  };
  return {
    hole,
    wall,
    touch: [px, py, pz],
    meeting: gaps[first].last,
    creases: [...line(hole, 0), ...line(wall, ROWS[1])].filter((l) => l.length > 1),
  };
}
