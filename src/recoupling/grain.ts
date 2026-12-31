/**
 * The tetrahedron that belongs to a point of the space of shapes: flat by Minkowski's theorem, in
 * curved space by that of Haggard, Han and Riello (1506.03053), whose equations are followed here.
 */
import type { Vec3, Vec4 } from '../kernel/types';
import type { Four } from './node';

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const times = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const plus = (...list: Vec3[]): Vec3 =>
  list.reduce((s, v) => [s[0] + v[0], s[1] + v[1], s[2] + v[2]]);
const unit = (a: Vec3) => times(a, 1 / Math.hypot(...a));
/** The place where three planes n · y = d meet. */
const meet = ([a, b, c]: Vec3[], [d, e, f]: number[]): Vec3 =>
  times(
    plus(times(cross(b, c), d), times(cross(c, a), e), times(cross(a, b), f)),
    1 / dot(a, cross(b, c)),
  );

/**
 * A tetrahedron about its centre, in the conformal picture of its space. Face (n, h) is the plane or
 * sphere n · y + h (1 - k |y|²) = 0, negative inside; 4k is the curvature. Corner i is opposite face i.
 */
export interface Grain {
  faces: Vec4[];
  corners: Vec3[];
  k: number;
}

/** The four area vectors: A1 + A2 has the length p and points along z, and `turn` is the angle about it. */
export function vectors(areas: Four, p: number, turn: number): Vec3[] {
  const [a, b, c, d] = areas;
  const side = (near: number, far: number): [number, number] => {
    const z = (p * p + near * near - far * far) / (2 * p);
    return [Math.sqrt(Math.max(0, near * near - z * z)), z];
  };
  const [x, z] = side(a, b);
  const [y, w] = side(d, c);
  const last: Vec3 = [-y * Math.cos(turn), y * Math.sin(turn), -w];
  return [[x, 0, z], [-x, 0, p - z], times(plus([0, 0, p], last), -1), last];
}

/** The grain with these areas at the point (p, turn), or null where no such grain closes. */
export function grain(areas: Four, p: number, turn: number, r = Infinity): Grain | null {
  return r === Infinity ? flat(vectors(areas, p, turn)) : curved(areas, p, turn, r);
}

function flat(A: Vec3[]): Grain | null {
  const Q = Math.abs(dot(A[0], cross(A[1], A[2])));
  if (Q < 1e-9) return null;
  const n = A.map(unit);
  // Each face lies a quarter of its height from the centre: 3 V / 4 over its area.
  const d = A.map((v) => Math.sqrt(Q / 8) / Math.hypot(...v));
  const others = [0, 1, 2, 3].map((i) => [0, 1, 2, 3].filter((k) => k !== i));
  return {
    faces: n.map((v, i) => [...v, -d[i]]),
    corners: others.map((o) =>
      meet(
        o.map((i) => n[i]),
        o.map((i) => d[i]),
      ),
    ),
    k: 0,
  };
}

type Turn = readonly [axis: Vec3, angle: number];
const rotate = ([n, t]: Turn, v: Vec3): Vec3 =>
  plus(
    times(v, Math.cos(t)),
    times(cross(n, v), Math.sin(t)),
    times(n, (1 - Math.cos(t)) * dot(n, v)),
  );

/** The four rotations about the faces, whose product 4 3 2 1 is no turn at all: their axes and angles. */
export function closure(areas: Four, p: number, turn: number, r: number): Turn[] {
  // A quadrilateral of great arcs on the 3-sphere, with sides 2 pi (j + 1/2) / r; its sides, as
  // elements of SU(2), are the rotations.
  const e = (2 * Math.PI) / r;
  const [a, b, c, d] = areas.map((x) => x * e);
  const q = p * e;
  const corner = (near: number, far: number, about: number): Vec4 => {
    const w = Math.cos(near);
    const z = (Math.cos(far) - w * Math.cos(q)) / Math.sin(q);
    const x = Math.sqrt(Math.max(0, 1 - w * w - z * z));
    return [x * Math.cos(about), x * Math.sin(about), z, w];
  };
  const g: Vec4[] = [
    [0, 0, 0, 1],
    corner(a, b, 0),
    [0, 0, Math.sin(q), Math.cos(q)],
    corner(d, c, -turn),
  ];
  return g.map((from, i) => {
    const to = g[(i + 1) % 4];
    const [u, v]: Vec3[] = [
      [to[0], to[1], to[2]],
      [from[0], from[1], from[2]],
    ];
    const axis = plus(times(u, from[3]), times(v, -to[3]), times(cross(u, v), -1));
    return [unit(axis), 2 * Math.atan2(Math.hypot(...axis), to[3] * from[3] + dot(u, v))];
  });
}

function curved(areas: Four, p: number, turn: number, r: number): Grain | null {
  const O = closure(areas, p, turn, r);
  let n = O.map(([axis]) => axis);
  const across = rotate(O[0], n[3]);
  const triple = (a: Vec3, b: Vec3, c: Vec3) => dot(cross(a, b), c);
  const signs = [
    triple(n[0], n[1], n[2]),
    triple(n[0], n[2], n[3]),
    triple(n[1], n[0], across),
    triple(n[2], n[1], rotate([n[2], -O[2][1]], n[3])),
  ].map(Math.sign);
  // Outward normals of a spherical grain turn to the right at each corner, and those of a hyperbolic
  // one, whose rotations go the other way round, to the left.
  const s = signs[0];
  if (signs.some((x) => x !== s) || s === 0) return null;
  n = n.map((v) => times(v, s));
  const fourth = meet(n.slice(0, 3), [dot(n[0], n[3]), s * dot(n[1], across), dot(n[2], n[3])]);
  const left = 1 - dot(fourth, fourth);
  if (Math.sign(left) !== s) return null;
  const h = -Math.sqrt(Math.abs(left));

  // In four dimensions, with the corner 4 at the pole (1, 0, 0, 0): products are x0 y0 + s x · y.
  type Place = readonly [number, Vec3];
  const product = (a: Place, b: Place) => a[0] * b[0] + s * dot(a[1], b[1]);
  const corners: Place[] = [];
  for (let i = 0; i < 3; i++) {
    const way = unit(
      times(
        cross(n[(i + 1) % 3], n[(i + 2) % 3]),
        -s * s * Math.sign(triple(n[(i + 1) % 3], n[(i + 2) % 3], n[i])),
      ),
    );
    const c = dot(fourth, way);
    if (s < 0 && c <= -h) return null; // beyond infinity
    const t = s > 0 ? Math.atan2(-h, c) : Math.atanh(-h / c);
    corners.push(
      s > 0 ? [Math.cos(t), times(way, Math.sin(t))] : [Math.cosh(t), times(way, Math.sinh(t))],
    );
  }
  corners.push([1, [0, 0, 0]]);
  const sum: Place = [corners.reduce((x, c) => x + c[0], 0), plus(...corners.map((c) => c[1]))];
  const size = Math.sqrt(product(sum, sum));
  const centre: Place = [sum[0] / size, times(sum[1], 1 / size)];
  /** The motion that brings the centre to the pole. */
  const move = (x: Place): Place => {
    const k = (x[0] + product(x, centre)) / (1 + centre[0]);
    return [x[0] - k * (1 + centre[0]) + 2 * product(x, centre), plus(x[1], times(centre[1], -k))];
  };
  const radius = Math.sqrt(r / (4 * Math.PI));
  const planes: Place[] = [
    ...n.slice(0, 3).map((v): Place => [0, times(v, s)]),
    [h, times(fourth, s)],
  ];
  return {
    faces: planes.map((x) => {
      const [y, v] = move(x);
      return [...times(v, s), y * radius] as unknown as Vec4;
    }),
    corners: corners.map((c) => {
      const [y, v] = move(c);
      return times(v, (2 * radius) / (1 + y));
    }),
    k: (s * Math.PI) / r,
  };
}
