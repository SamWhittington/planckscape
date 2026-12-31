/**
 * The body that carries a surface through space. It is made to be looked at: only what is painted on it means
 * something. Each vertex knows its point of the hyperbolic plane, by its products with the lines that are drawn.
 */
import type { Vec3 } from '../../kernel/types';
import type { Shape as Mesh } from '../../look/bodies';
import { tube } from '../../look/shapes';
import { along, hexagon, inner, over, rim, type Hexagon } from './pants';
import { direction, LEG, of, type Surface } from './surface';

/** The legs part within this distance of the middle, and are as thick as this there. */
const CORE = 0.74;
export const THICK = 0.3;
/** How sharply they meet. */
const BLEND = 6.5;
const CORE_ROWS = 9;
const TUBE_ROWS = 22;
const COLUMNS = 20;
/** The part of the way from the middle to a cuff that lies within the core. */
const SHARE = 0.5;

const add = (a: Vec3, b: Vec3, x = 1): Vec3 => [a[0] + b[0] * x, a[1] + b[1] * x, a[2] + b[2] * x];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Vec3): Vec3 => {
  const n = Math.hypot(...a) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
};
const smooth = (x: number) => x * x * (3 - 2 * x);

/** The radius of a cuff in space: longer ones are thicker, but none closes its hole. */
export const girth = (length: number): number => (0.5 * length) / (length + 2);

/** The core of a pair of pants, the same for all: places and normals for each row, column and side. */
const CORE_MESH = (() => {
  const legs = [0, 1, 2].map((i): Vec3 => [...direction([0, 0, 0], i), 0]);
  return Array.from({ length: CORE_ROWS + 1 }, (_, row) => {
    const t = row / CORE_ROWS;
    const others = 1 - smooth(t);
    const terms = (p: Vec3) =>
      legs.map((e, i) => {
        const off = add(p, e, -Math.max(0, dot(p, e)));
        const d = Math.hypot(...off);
        return { off, d, w: (i ? others : 1) * Math.exp(-BLEND * (d - THICK)) };
      });
    return Array.from({ length: COLUMNS + 1 }, (_, column) => {
      const f = (Math.PI * column) / COLUMNS;
      const [c, s] = [Math.cos(f), Math.sin(f)];
      // In the middle the rays fill the half planes between this leg and its neighbours, at the end a circle.
      const ahead = (1 - t) * 0.5 * Math.hypot(c, 0.4 * t);
      const way = unit([ahead, c * (1 - (1 - t) * (1 - Math.sqrt(0.75))), s]);
      let [low, high] = [0, 2];
      for (let k = 0; k < 40; k++) {
        const r = (low + high) / 2;
        const sum = terms(add([t * CORE, 0, 0], way, r)).reduce((x, { w }) => x + w, 0);
        if (sum > 1) low = r;
        else high = r;
      }
      const at = add([t * CORE, 0, 0], way, low);
      const normal = unit(
        terms(at).reduce((n, { off, d, w }) => add(n, off, w / Math.max(d, 1e-9)), [
          0, 0, 0,
        ] as Vec3),
      );
      return { at, normal };
    });
  });
})();

/** The middle line of a leg from the end of the core to its cuff. */
export interface Leg {
  points: Vec3[];
  ways: Vec3[];
}
/** Cubic curves between two ends with given directions; the lift is highest half way. */
function curve(a: Vec3, u: Vec3, b: Vec3, v: Vec3, reach: number, lift: number, to: number): Leg {
  const at = (t: number): Vec3 => {
    const [h, k] = [t * t * (3 - 2 * t), t * (1 - t)];
    const p = add([0, 0, lift * Math.sin(Math.PI * t) ** 2], a, 1 - h);
    return add(add(add(p, b, h), u, reach * k * (1 - t)), v, reach * k * t);
  };
  const n = TUBE_ROWS;
  const step = 1e-4;
  const times = Array.from({ length: n + 1 }, (_, i) => (to * i) / n);
  return {
    points: times.map(at),
    ways: times.map((t) => unit(add(at(t + step), at(t - step), -1))),
  };
}

const ends = (s: Surface, c: number): [at: Vec3, way: Vec3] => {
  const spot = s.spots[of(c)];
  const [x, y] = direction(spot, c % 3);
  return [
    [spot[0] + CORE * x, spot[1] + CORE * y, 0],
    [x, y, 0],
  ];
};
/** The hand pulls an open cuff to this place. */
export interface Pull {
  cuff: number;
  to: Vec3;
}

/** The lines of all legs. Where two tubes would cross on the table, one passes above the other. */
export function legs(s: Surface, pull?: Pull): Leg[] {
  const whole = new Map<number, (lift: number, to: number, from: number) => Leg>();
  s.joins.forEach((d, c) => {
    if (d < c) return;
    const [[a, u], [b, v]] = [ends(s, c), ends(s, d)];
    const gap = Math.hypot(a[0] - b[0], a[1] - b[1]);
    const turned = 1 + dot(u, v);
    // A pair of pants sewn to itself needs a wide loop.
    const reach = of(c) === of(d) ? 7 : gap * (1 + 0.55 * turned) + 0.9 * turned;
    whole.set(c, (lift, to, from) =>
      from === c ? curve(a, u, b, v, reach, lift, to) : curve(b, v, a, u, reach, lift, to),
    );
  });
  const drawn: Vec3[][] = [];
  const out: Leg[] = [];
  for (const [c, make] of whole) {
    const line = make(0, 1, c).points;
    let near = 1;
    for (const other of drawn)
      for (const p of line.slice(2, -2))
        for (const q of other.slice(2, -2))
          near = Math.min(near, Math.hypot(p[0] - q[0], p[1] - q[1]) / (2.4 * THICK));
    drawn.push(line);
    const lift = 0.95 * (1 - smooth(near));
    out[c] = make(lift, 0.5, c);
    out[s.joins[c]] = make(lift, 0.5, s.joins[c]);
  }
  s.joins.forEach((d, c) => {
    if (d >= 0) return;
    const [a, u] = ends(s, c);
    const b = pull?.cuff === c ? pull.to : add(a, u, LEG - CORE);
    const far = unit(add(b, a, -1));
    const way = unit(add(far, u, 0.6));
    const reach = Math.hypot(...add(b, a, -1));
    out[c] = curve(a, u, b, [-way[0], -way[1], -way[2]], reach, 0, 1);
  });
  return out;
}

/** The middle of the body on the table, and its size by that of one in a picture. */
export function extent(lines: readonly Leg[]): [x: number, y: number, size: number] {
  const [xs, ys] = [0, 1].map((k) => lines.flatMap((l) => l.points.map((p) => p[k])));
  const [w, e, u, v] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return [(w + e) / 2, (u + v) / 2, (Math.max(e - w, v - u) / 2 + 0.75) / 2.7];
}

const ROWS = CORE_ROWS + TUBE_ROWS + 1;
const ALL = COLUMNS + 1;
/**
 * What each vertex of one leg knows of its point of the hexagon: the products with the lines of its two seams and of
 * its altitude, and how far it is on the way from the end of its piece (0) to the cuff (1).
 */
function threads(h: Hexagon, i: number): Float32Array {
  const out = new Float32Array(4 * ROWS * ALL);
  const feet = Array.from({ length: ALL }, (_, j) => along(h, i, rim(h, i, j / COLUMNS)));
  for (let row = 0, at = 0; row < ROWS; row++) {
    const share =
      row <= CORE_ROWS
        ? (SHARE * row) / CORE_ROWS
        : SHARE + ((1 - SHARE) * (row - CORE_ROWS)) / TUBE_ROWS;
    for (let j = 0; j < ALL; j++, at += 4) {
      // Even steps along the cuff; where the piece ends, even steps along the altitudes.
      const foot = feet[j] + ((h.half[i] * j) / COLUMNS - feet[j]) * smooth(share);
      const q = over(h, i, foot, 1 - share);
      out[at] = inner(q, h.seams[i]);
      out[at + 1] = inner(q, h.seams[(i + 2) % 3]);
      out[at + 2] = inner(q, h.altitudes[i]);
      out[at + 3] = share;
    }
  }
  return out;
}
/** The threads of the pants that were asked for last: they stay while the body only moves. */
const kept = new Map<string, Float32Array[]>();
function threaded(lengths: readonly number[]): Float32Array[] {
  const key = lengths.join();
  let found = kept.get(key);
  if (!found) {
    const h = hexagon(lengths);
    found = [0, 1, 2].map((i) => threads(h, i));
    if (kept.size > 24) kept.clear();
    kept.set(key, found);
  }
  return found;
}

/** The whole surface as a mesh; `extra` holds the products with the lines that are painted on it. */
export function body(s: Surface, lines: readonly Leg[]): Mesh {
  const [rows, columns] = [ROWS, ALL];
  const cuffs = s.joins.length;
  const count = cuffs * 2 * rows * columns;
  const [places, normals, tints] = [0, 1, 2].map(() => new Float32Array(3 * count));
  const extra = new Float32Array(4 * count);
  const index = new Uint32Array(cuffs * 2 * (rows - 1) * COLUMNS * 6);
  let [at, face] = [0, 0];
  for (let c = 0; c < cuffs; c++) {
    const [p, i] = [of(c), c % 3];
    const threads = threaded(s.shape.lengths.slice(3 * p, 3 * p + 3))[i];
    const leg = lines[c];
    const [e, spot] = [direction(s.spots[p], i), s.spots[p]];
    const place = (v: Vec3, x: number, y: number): Vec3 => [
      x + v[0] * e[0] - v[1] * e[1],
      y + v[0] * e[1] + v[1] * e[0],
      v[2],
    ];
    const wide = girth(s.shape.lengths[c]);
    // Half of the twist is wound up on either side of the cuff; at half a turn the seams meet unwound.
    const wound = s.joins[c] < 0 ? 0 : Math.PI * (s.shape.twists[c] - 0.5);
    const thick = CORE_MESH[CORE_ROWS][0].at[1];
    for (const side of [1, -1]) {
      const first = at;
      extra.set(threads, 4 * at);
      for (let row = 0; row < rows; row++) {
        const t = Math.max(0, row - CORE_ROWS) / TUBE_ROWS;
        const way = row > CORE_ROWS ? leg.ways[row - CORE_ROWS] : leg.ways[0];
        const middle = leg.points[Math.max(0, row - CORE_ROWS)];
        const left = unit([-way[1], way[0], 0]);
        const up: Vec3 = [-left[1] * way[2], left[0] * way[2], left[1] * way[0] - left[0] * way[1]];
        const radius = thick + (wide - thick) * smooth(t);
        const before = leg.points[Math.max(0, row - CORE_ROWS - 1)];
        const after = leg.points[Math.min(TUBE_ROWS, Math.max(0, row - CORE_ROWS + 1))];
        const step = Math.hypot(...add(after, before, -1)) || 1;
        const k = Math.max(0, row - CORE_ROWS);
        const [k0, k1] = [Math.max(0, k - 1), Math.min(TUBE_ROWS, k + 1)];
        const slope = ((wide - thick) * (smooth(k1 / TUBE_ROWS) - smooth(k0 / TUBE_ROWS))) / step;
        const bend = add(leg.ways[k1], leg.ways[k0], -1);
        for (let j = 0; j < columns; j++, at++) {
          const f = (Math.PI * j) / COLUMNS;
          // The front runs from the seam on the left over the top to the right, the back below.
          const angle = side * f + wound * smooth(t);
          let x: Vec3;
          let n: Vec3;
          if (row <= CORE_ROWS) {
            const m = CORE_MESH[row][j];
            x = place([m.at[0], m.at[1], side * m.at[2]], spot[0], spot[1]);
            n = place([m.normal[0], m.normal[1], side * m.normal[2]], 0, 0);
          } else {
            const out = add(add([0, 0, 0], left, Math.cos(angle)), up, Math.sin(angle));
            x = add(middle, out, radius);
            n = unit(add(add([0, 0, 0], out, 1 - (radius * dot(bend, out)) / step), way, -slope));
          }
          places.set(x, 3 * at);
          normals.set(n, 3 * at);
          tints.set([side, side, side], 3 * at);
        }
      }
      for (let row = 0; row + 1 < rows; row++)
        for (let j = 0; j < COLUMNS; j++) {
          const a = first + row * columns + j;
          const [b, d] = [a + 1, a + columns];
          index.set(side > 0 ? [a, b, d + 1, a, d + 1, d] : [a, d + 1, b, a, d, d + 1], face);
          face += 6;
        }
    }
  }
  return { places, normals, index, tints, extra };
}

/** The gold ring of a cuff. */
export function ring(leg: Leg, length: number, thick: number): Mesh {
  const [at, way] = [leg.points.at(-1)!, leg.ways.at(-1)!];
  const left = unit([-way[1], way[0], 0]);
  const up: Vec3 = [-left[1] * way[2], left[0] * way[2], left[1] * way[0] - left[0] * way[1]];
  const r = girth(length) + 0.2 * thick;
  return tube(
    Array.from({ length: 36 }, (_, i) => {
      const f = (i * Math.PI) / 18;
      return add(add(at, left, r * Math.cos(f)), up, r * Math.sin(f));
    }),
    thick,
    true,
    10,
  );
}
