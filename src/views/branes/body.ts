import { close, layOut } from '../../surface/alexandrov';
import { fibration, stacks, type Fibration, type Stack, type Vec } from './fibre';
import { areaOf, delaunay, next, prune, type Net } from '../../surface/net';
import { carried, meshOf, type Fineness, type Mesh } from './mesh';

/** The convex body whose surface has the metric of the branes, with the area 4π. */
export interface Body {
  /** Points on it, and where each is on the sphere of z; branes first. */
  points: Float64Array;
  places: Float64Array;
  /** Triangles between them, counterclockwise from outside. */
  triangles: Uint32Array;
  /** The flat pieces of the convex polyhedron on which the points lie, by their corners. */
  pieces: Uint32Array;
  /** How many corners that polyhedron has. */
  corners: number;
  /** How far each point is from a place within, by which the next body is found sooner. */
  out: Float64Array;
}

/** What stands out by less than this share of the radius is left to its neighbours: more, if the solver finds no way. */
const LEAST = [4e-4, 1.2e-3, 4e-3];

export const bodyOf = (m: Fibration, branes: readonly Stack[], fine: Fineness): Body | null =>
  bodyFrom(meshOf(m, branes, fine));
/** `near` is how far the points were from within on a body much like it, if there is such. */
export function bodyFrom(mesh: Mesh, near?: Float64Array): Body | null {
  for (const least of LEAST) {
    const { net, corners } = prune(mesh, least);
    const places = new Float64Array(3 * net.n);
    corners.forEach((v, i) => places.set(mesh.places.subarray(3 * v, 3 * v + 3), 3 * i));
    // Three corners make a body without inside: two equal triangles, back to back.
    const solved =
      net.n === 3
        ? { net }
        : (near && close(net, places, Float64Array.from(corners, (v) => near[v]))) || close(net, places); // prettier-ignore
    if (!solved) continue;
    const X = 'r' in solved ? layOut(solved) : triangle(net);
    if (!holds(solved.net, X)) continue;
    const points = new Float64Array(3 * mesh.n);
    corners.forEach((v, i) => points.set(X.subarray(3 * i, 3 * i + 3), 3 * v));
    const { within, weights, from } = solved.net;
    within.forEach((f, v) => {
      if (f < 0) return;
      for (let k = 0; k < 3; k++) {
        const c = 3 * from[3 * f + k];
        for (let a = 0; a < 3; a++) points[3 * v + a] += weights[3 * v + k] * X[c + a];
      }
    });
    const out = Float64Array.from({ length: mesh.n }, (_, v) => Math.hypot(points[3 * v], points[3 * v + 1], points[3 * v + 2])); // prettier-ignore
    settle(points, mesh.places, areaOf(solved.net));
    const pieces = solved.net.from.map((v) => corners[v]);
    const triangles = even(fill(solved.net, corners), points);
    return { points, places: mesh.places, triangles, pieces: Uint32Array.from(pieces), corners: net.n, out }; // prettier-ignore
  }
  return null;
}

function triangle({ from, length }: Net): Float64Array {
  const [l, m, k] = length;
  const x = (l * l + (k - m) * (k + m)) / (2 * l);
  const X = new Float64Array(9);
  X[3 * from[1]] = l;
  X.set([x, Math.sqrt(k * k - x * x), 0], 3 * from[2]);
  return X;
}

/** Whether the edges have their lengths in space too. */
const holds = ({ from, twin, length }: Net, X: Float64Array): boolean =>
  from.every((v, h) => {
    const [a, b] = [3 * v, 3 * from[twin[h]]];
    const l = Math.hypot(X[a] - X[b], X[a + 1] - X[b + 1], X[a + 2] - X[b + 2]);
    return Math.abs(l - length[h]) < 1e-3;
  });

/** Turns the body as nearly as it can into the attitude of the sphere of z, and to the middle, with the area 4π. */
function settle(X: Float64Array, P: Float64Array, area: number): void {
  const n = X.length / 3;
  const mean = [0, 1, 2].map((k) => {
    let s = 0;
    for (let i = k; i < 3 * n; i += 3) s += X[i] / n;
    return s;
  });
  // The rotation in the polar decomposition of Σ P Xᵀ (Higham 1986).
  let M = Array.from({ length: 9 }, (_, k) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += P[3 * i + ((k / 3) | 0)] * (X[3 * i + (k % 3)] - mean[k % 3]);
    return s;
  });
  for (let i = 0; i < 60; i++) {
    const C = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => {
      const [r, c] = [(k / 3) | 0, k % 3];
      const at = (a: number, b: number) => M[3 * ((r + a) % 3) + ((c + b) % 3)];
      return at(1, 1) * at(2, 2) - at(1, 2) * at(2, 1);
    });
    const d = M[0] * C[0] + M[1] * C[1] + M[2] * C[2];
    const g = Math.sqrt(Math.hypot(...C) / Math.hypot(...M) / Math.abs(d));
    M = M.map((x, k) => (g * x + C[k] / (g * d)) / 2);
  }
  const scale = Math.sqrt((4 * Math.PI) / area);
  for (let i = 0; i < n; i++) {
    const x = [X[3 * i], X[3 * i + 1], X[3 * i + 2]];
    for (let r = 0; r < 3; r++)
      X[3 * i + r] = scale * (M[3 * r] * x[0] + M[3 * r + 1] * x[1] + M[3 * r + 2] * x[2]);
  }
  for (let k = 0; k < 3; k++) {
    let [lo, hi] = [Infinity, -Infinity];
    for (let i = k; i < 3 * n; i += 3) [lo, hi] = [Math.min(lo, X[i]), Math.max(hi, X[i])];
    for (let i = k; i < 3 * n; i += 3) X[i] -= (lo + hi) / 2;
  }
}

/** Whether the last point is well within the circle through the other three. */
function encircled(flat: Map<number, [number, number]>, three: number[], d: number): boolean {
  const [x, y] = flat.get(d)!;
  const [a, b, c] = three.map((i) => flat.get(i)!).map(([u, w]) => [u - x, w - y]);
  const [A, B, C] = [a, b, c].map(([u, w]) => u * u + w * w);
  const deep = A * (b[0] * c[1] - b[1] * c[0]) + B * (c[0] * a[1] - c[1] * a[0]) + C * (a[0] * b[1] - a[1] * b[0]); // prettier-ignore
  return deep > 1e-10 * (A + B + C) ** 2;
}
/** Triangles between all points: in each flat piece those of Delaunay, by turning edges (Lawson 1977). */
function fill(net: Net, corners: Int32Array): number[] {
  const { from, length, within, weights, faces } = net;
  const inside: number[][] = Array.from({ length: faces }, () => []);
  within.forEach((f, v) => f >= 0 && inside[f].push(v));
  const all: number[] = [];
  for (let f = 0; f < faces; f++) {
    const ends = [0, 1, 2].map((k) => corners[from[3 * f + k]]);
    const [l, m, k] = [length[3 * f], length[3 * f + 1], length[3 * f + 2]];
    const x = (l * l + (k - m) * (k + m)) / (2 * l);
    const y = Math.sqrt(Math.max(0, k * k - x * x));
    const flat = new Map<number, [number, number]>([
      [ends[0], [0, 0]],
      [ends[1], [l, 0]],
      [ends[2], [x, y]],
    ]);
    const list = [ends];
    /** Twice the area of a triangle. */
    const area = (i: number, j: number, k: number) => {
      const [[a, b], [c, d], [e, f]] = [flat.get(i)!, flat.get(j)!, flat.get(k)!];
      return (c - a) * (f - b) - (d - b) * (e - a);
    };
    const tiny = 1e-12 * l * l;
    for (const v of inside[f]) {
      flat.set(v, [weights[3 * v + 1] * l + weights[3 * v + 2] * x, weights[3 * v + 2] * y]);
      // Into the triangle where it lies deepest; edges opposite to it are turned while a circle holds a fourth point.
      const depth = list.map(([a, b, c]) => Math.min(area(a, b, v), area(b, c, v), area(c, a, v)));
      const [a, b, c] = list.splice(depth.indexOf(Math.max(...depth)), 1)[0];
      const rim = [[a, b], [b, c], [c, a]]; // prettier-ignore
      while (rim.length) {
        const [i, j] = rim.pop()!;
        const t = list.findIndex((t) => t.includes(i) && t[(t.indexOf(i) + 2) % 3] === j);
        const d = t < 0 ? -1 : list[t][(list[t].indexOf(i) + 1) % 3];
        if (
          d >= 0 &&
          area(v, i, d) > tiny &&
          area(v, d, j) > tiny &&
          encircled(flat, [i, j, v], d)
        ) {
          list.splice(t, 1);
          rim.push([i, d], [d, j]);
        } else list.push([i, j, v]);
      }
    }
    for (const t of list) all.push(...t);
  }
  return all;
}

/** Pieces that lie so much alike are one round surface (radians). */
const ROUND = 0.35;
/** The triangles made even, across the edges of the pieces too where they hardly turn. */
function even(triangles: number[], X: Float64Array): Uint32Array {
  const ends = new Map<string, number>();
  const from = Int32Array.from(triangles);
  const to = (h: number) => from[h % 3 === 2 ? h - 2 : h + 1];
  from.forEach((v, h) => ends.set(`${v} ${to(h)}`, h));
  const twin = from.map((v, h) => ends.get(`${to(h)} ${v}`) ?? -1);
  if (twin.includes(-1)) return Uint32Array.from(triangles);
  const at = (h: number) => [0, 1, 2].map((k) => X[3 * from[h] + k]);
  const length = Float64Array.from(from, (_, h) => {
    const [a, b] = [at(h), at(twin[h])];
    return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  });
  const none = { within: new Int32Array(0), weights: new Float64Array(0) };
  const net = { n: X.length / 3, faces: from.length / 3, from, twin, length, ...none };
  const outwards = (h: number) => {
    const [a, b, c] = [at(h), at(next(h)), at(next(next(h)))];
    const [u, v] = [b.map((x, k) => x - a[k]), c.map((x, k) => x - a[k])];
    return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  };
  delaunay(
    net,
    [...from.keys()],
    () => {},
    (h) => {
      const [n, m] = [outwards(h), outwards(twin[h])];
      const [size, dot] = [Math.hypot(...n) * Math.hypot(...m), n[0] * m[0] + n[1] * m[1] + n[2] * m[2]]; // prettier-ignore
      return dot >= Math.cos(ROUND) * size;
    },
  );
  return Uint32Array.from(from);
}

/** Everything from the zeros on: for the worker, the tests and the drawer. */
export function solve(
  f: readonly Vec[],
  g: readonly Vec[],
  share: number,
  phase: number,
  fine: Fineness,
): { body: Body | null; branes: Stack[] } {
  const m = fibration(f, g, share, phase);
  const branes = stacks(f, g, m);
  return { body: bodyOf(m, branes, fine), branes };
}

/** A body with the net on which it was found, for the next. */
export interface Step {
  body: Body | null;
  mesh: Mesh;
  branes: Stack[];
}
/** The same for a hand that moves: on the net of the step before, if that can go along. */
export function further(
  f: readonly Vec[],
  g: readonly Vec[],
  share: number,
  phase: number,
  last: Step | null,
): Step {
  const m = fibration(f, g, share, phase);
  const branes = stacks(f, g, m);
  const along = last && carried(last.mesh, last.branes, m, branes);
  const body = along && bodyFrom(along.mesh, last.body?.out);
  if (body) return { ...along, body };
  const mesh = meshOf(m, branes, SWIFT);
  return { mesh, branes, body: bodyFrom(mesh) };
}
/** For a hand that moves. */
const SWIFT: Fineness = { long: 0.22, shift: 1, short: 0.16, round: 1.6 };
export const ROUGH: Fineness = { long: 0.45, shift: 0.7, short: 0.08 };
export const MIDDLE: Fineness = { long: 0.3, shift: 0.5, short: 0.05 };
export const FINE: Fineness = { long: 0.16, shift: 0.3, short: 0.025 };

/** Volume over area to the power 3/2: 1/(6√π) for a ball, less for any other body. */
export function fullness({ points: X, triangles: T }: Body): number {
  let volume = 0;
  let area = 0;
  for (let f = 0; f < T.length; f += 3) {
    const [a, b, c] = [T[f], T[f + 1], T[f + 2]].map((i) => X.subarray(3 * i, 3 * i + 3));
    const n = [0, 1, 2].map((k) => {
      const [i, j] = [(k + 1) % 3, (k + 2) % 3];
      return (b[i] - a[i]) * (c[j] - a[j]) - (b[j] - a[j]) * (c[i] - a[i]);
    });
    area += Math.hypot(...n) / 2;
    volume += (n[0] * a[0] + n[1] * a[1] + n[2] * a[2]) / 6;
  }
  return volume / area ** 1.5;
}
/** The most by which the distances between the branes through space differ on two bodies with the same branes. */
export function apart(a: Body, b: Body, branes: number): number {
  let most = 0;
  const d = (x: Float64Array, i: number, j: number) => Math.hypot(x[3 * i] - x[3 * j], x[3 * i + 1] - x[3 * j + 1], x[3 * i + 2] - x[3 * j + 2]); // prettier-ignore
  for (let i = 0; i < branes; i++)
    for (let j = 0; j < i; j++)
      most = Math.max(most, Math.abs(d(a.points, i, j) - d(b.points, i, j)));
  return most;
}
