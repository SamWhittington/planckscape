import type { Shape } from './bodies';

type Place = readonly number[];
const sub = (a: Place, b: Place) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Place, b: Place) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: Place, b: Place) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Place) => {
  const n = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
};

/** Several shapes as one. */
export function together(shapes: readonly Shape[]): Shape {
  const join = (part: (s: Shape) => Float32Array) => {
    const all = new Float32Array(shapes.reduce((n, s) => n + part(s).length, 0));
    let at = 0;
    for (const s of shapes) {
      all.set(part(s), at);
      at += part(s).length;
    }
    return all;
  };
  const index = new Uint32Array(shapes.reduce((n, s) => n + s.index.length, 0));
  let [at, first] = [0, 0];
  for (const s of shapes) {
    for (const i of s.index) index[at++] = i + first;
    first += s.places.length / 3;
  }
  const count = (s: Shape) => s.places.length / 3;
  return {
    places: join((s) => s.places),
    normals: join((s) => s.normals),
    index,
    ...(shapes.some((s) => s.tints) && {
      tints: join((s) => s.tints ?? new Float32Array(3 * count(s)).fill(1)),
    }),
    ...(shapes.some((s) => s.extra) && {
      extra: join((s) => s.extra ?? new Float32Array(4 * count(s))),
    }),
  };
}

/** A sheet of rows and columns, with normals from its own form; `wrap` joins the last column to the first. */
export function sheet(
  rows: number,
  columns: number,
  at: (row: number, column: number) => Place,
  wrap = false,
): Shape {
  const places = new Float32Array(3 * rows * columns);
  const normals = new Float32Array(3 * rows * columns);
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < columns; j++) places.set(at(i, j), 3 * (i * columns + j));
  const get = (i: number, j: number) => {
    const k =
      3 *
      (Math.min(rows - 1, Math.max(0, i)) * columns +
        (wrap ? (j + columns) % columns : Math.min(columns - 1, Math.max(0, j))));
    return [places[k], places[k + 1], places[k + 2]];
  };
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < columns; j++) {
      let n = cross(sub(get(i, j + 1), get(i, j - 1)), sub(get(i + 1, j), get(i - 1, j)));
      // Where a row has shrunk to a point its neighbours tell the normal.
      if (dot(n, n) < 1e-24) {
        const k = i === 0 ? 1 : i === rows - 1 ? rows - 2 : i;
        n = [0, 0, 0];
        for (let m = 0; m < columns; m++) {
          const c = cross(sub(get(k, m + 1), get(k, m - 1)), sub(get(k + 1, m), get(k - 1, m)));
          n = [n[0] + c[0], n[1] + c[1], n[2] + c[2]];
        }
      }
      normals.set(unit(n), 3 * (i * columns + j));
    }
  const index: number[] = [];
  for (let i = 0; i + 1 < rows; i++)
    for (let j = 0; j < (wrap ? columns : columns - 1); j++) {
      const [a, b] = [i * columns + j, i * columns + ((j + 1) % columns)];
      index.push(a, b, b + columns, a, b + columns, a + columns);
    }
  return { places, normals, index: new Uint32Array(index) };
}

/** A tube along a line, whose sides turn as little as they can; open ends are round. */
export function tube(
  line: readonly Place[],
  radius: number | ((i: number) => number),
  closed = false,
  sides = 14,
): Shape {
  const thick = typeof radius === 'number' ? () => radius : radius;
  const points = line.filter((p, i) => i === 0 || Math.hypot(...sub(p, line[i - 1])) > 1e-9);
  if (closed && points.length > 2 && Math.hypot(...sub(points[0], points.at(-1)!)) < 1e-9)
    points.pop();
  const n = points.length;
  const point = (i: number) => points[closed ? (i + n) % n : Math.min(n - 1, Math.max(0, i))];
  const along = points.map((_, i) => unit(sub(point(i + 1), point(i - 1))));
  // Carry a frame along the line by reflections (Wang et al. 2008).
  const first = Math.abs(along[0][2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const across = [unit(cross(along[0], first))];
  const carry = (p: Place, q: Place, t: Place, u: Place, r: Place) => {
    const v = sub(q, p);
    const c = dot(v, v) || 1;
    const mirror = (x: Place) => x.map((y, k) => y - (2 / c) * dot(v, x) * v[k]);
    const [r1, t1] = [mirror(r), mirror(t)];
    const w = sub(u, t1);
    const d = dot(w, w);
    return d < 1e-18 ? r1 : unit(r1.map((y, k) => y - (2 / d) * dot(w, r1) * w[k]));
  };
  for (let i = 1; i < n; i++)
    across.push(carry(points[i - 1], points[i], along[i - 1], along[i], across[i - 1]));
  // A closed tube must meet itself: what is missing is turned in evenly on the way round.
  let miss = 0;
  if (closed) {
    const back = carry(points[n - 1], points[0], along[n - 1], along[0], across[n - 1]);
    miss = Math.atan2(dot(cross(across[0], back), along[0]), dot(across[0], back));
  }
  const caps = closed ? 0 : 5;
  const rows = closed ? n + 1 : n + 2 * caps;
  return sheet(
    rows,
    sides,
    (row, j) => {
      const i = closed ? row % n : Math.min(n - 1, Math.max(0, row - caps));
      const before = closed ? 0 : Math.max(0, caps - row);
      const after = closed ? 0 : Math.max(0, row - (n - 1 + caps));
      const dome = ((before + after) / caps || 0) * (Math.PI / 2);
      const r = thick(i);
      const f = (2 * Math.PI * j) / sides - (closed ? (miss * i) / n : 0);
      const side = cross(along[i], across[i]);
      const out = (after ? 1 : -1) * r * Math.sin(dome);
      const wide = r * Math.cos(dome);
      return points[i].map(
        (x, k) =>
          x + wide * (Math.cos(f) * across[i][k] + Math.sin(f) * side[k]) + out * along[i][k],
      );
    },
    true,
  );
}

/** A ball. */
export const ball = ([x, y, z]: Place, r: number, fine = 24): Shape =>
  sheet(
    fine + 1,
    2 * fine,
    (i, j) => {
      const [t, f] = [(Math.PI * i) / fine, (Math.PI * j) / fine];
      return [
        x + r * Math.sin(t) * Math.cos(f),
        y + r * Math.sin(t) * Math.sin(f),
        z - r * Math.cos(t),
      ];
    },
    true,
  );
