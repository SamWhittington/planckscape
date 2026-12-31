/**
 * Closed universes of three dimensions, in pictures that keep angles: the 3-sphere and what is left of
 * it when points are identified, seen by stereographic projection, and S² × S¹, seen as ordinary space
 * in which every shape is the same as its copy L times as large.
 */
import type { Vec3 } from '../kernel/types';

/** A place in a universe: a unit vector of four dimensions (w, x, y, z), or a place of the picture. */
export type Place = readonly number[];
/** The function a |x|² + b · x + c of the picture, as (a, b, c). */
export type Quadric = readonly [number, number, number, number, number];
/**
 * A place x of the picture as (|x|², x, 1), divided by 1 + |x|²: so that what is infinitely far away is
 * a place like any other. The value of a quadric there is the product of the two.
 */
export type Light = readonly [number, number, number, number, number];
export const value = (q: Quadric, y: Light): number =>
  q[0] * y[0] + q[1] * y[1] + q[2] * y[2] + q[3] * y[3] + q[4] * y[4];
/** The place of the picture itself. */
export const shown = (y: Light): Vec3 => [y[1] / y[4], y[2] / y[4], y[3] / y[4]];
export const light = ([x, y, z]: Vec3): Light => {
  const s = x * x + y * y + z * z;
  return [s, x, y, z, 1].map((v) => v / (1 + s)) as unknown as Light;
};

export interface Universe {
  /** How many numbers tell a place, and what makes any such numbers one. */
  dimensions: number;
  tidy(x: Place): Place;
  /** How many copies of everything the picture shows; the first is the thing itself. */
  copies: number;
  /** Copy number g of a place; the copies form a group, whose product and inverse these are. */
  copy(g: number, x: Place): Place;
  times(g: number, h: number): number;
  inverse(g: number): number;
  /** Its value is the greater, the nearer a place of the picture is to x; `size` makes it greater everywhere. */
  nearness(x: Place, size: number): Quadric;
  /** The size at which a bubble at x just appears, where the nearness of others has this value. */
  bud(x: Place, value: number): number;
  /** Where a place is in the picture, and the place there. */
  show(x: Place): Light;
  find(y: Light): Place;
  /** Everything moves by a part of the way once round the universe, and stays as far apart as it is. */
  fly(x: Place, part: number): Place;
}

type Four = readonly [number, number, number, number];
export const product = (p: Place, q: Place): Four => [
  p[0] * q[0] - p[1] * q[1] - p[2] * q[2] - p[3] * q[3],
  p[0] * q[1] + p[1] * q[0] + p[2] * q[3] - p[3] * q[2],
  p[0] * q[2] - p[1] * q[3] + p[2] * q[0] + p[3] * q[1],
  p[0] * q[3] + p[1] * q[2] - p[2] * q[1] + p[3] * q[0],
];

/** The direction in which one flies: everything streams along circles that are all linked. */
const COURSE = [0.36, 0.48, 0.8];

/** The 3-sphere, or what is left of it by a group of motions without fixed points. */
const spherical = (group: Pick<Universe, 'copies' | 'copy' | 'times' | 'inverse'>): Universe => ({
  ...group,
  dimensions: 4,
  tidy: (x) => x.map((v) => v / Math.hypot(...x)),
  nearness: ([w, x, y, z], size) => [w, 2 * x, 2 * y, 2 * z, -w].map((v) => v * size) as never,
  bud: (_, value) => value,
  show: ([w, x, y, z]) => [(1 + w) / 2, x / 2, y / 2, z / 2, (1 - w) / 2],
  find: ([a, x, y, z, c]) => [a - c, 2 * x, 2 * y, 2 * z],
  fly: (x, part) => {
    const [c, s] = [Math.cos(2 * Math.PI * part), Math.sin(2 * Math.PI * part)];
    // From the right, so that it goes with every group that acts from the left.
    return product(x, [c, ...COURSE.map((v) => s * v)]);
  },
});

/** The lens space L(p, q): (u, v) is the same as (u, v) turned by 1/p and q/p of a full turn. */
export const lens = (p: number, q: number): Universe => ({
  ...spherical({
    copies: p,
    copy: (g, [w, x, y, z]) => {
      const [a, b] = [1, q].map((n) => (2 * Math.PI * g * n) / p);
      return [
        w * Math.cos(a) - x * Math.sin(a),
        w * Math.sin(a) + x * Math.cos(a),
        y * Math.cos(b) - z * Math.sin(b),
        y * Math.sin(b) + z * Math.cos(b),
      ];
    },
    times: (g, h) => (g + h) % p,
    inverse: (g) => (p - g) % p,
  }),
  // Along the circles that the identification keeps.
  fly: ([w, x, y, z], part) => {
    const [c, s] = [Math.cos(2 * Math.PI * part), Math.sin(2 * Math.PI * part)];
    return [w * c - x * s, w * s + x * c, y * c - z * s, y * s + z * c];
  },
});

/** The sphere over the group that these quaternions generate. */
function over(...generators: Four[]): Universe {
  const all: Four[] = [[1, 0, 0, 0]];
  const find = (x: Place) =>
    all.findIndex((y) => y.reduce((s, v, i) => s + Math.abs(v - x[i]), 0) < 1e-6);
  for (const x of all)
    for (const g of generators) {
      const y = product(x, g);
      if (find(y) < 0) all.push(y);
    }
  const n = all.length;
  const table = Int16Array.from({ length: n * n }, (_, i) =>
    find(product(all[Math.floor(i / n)], all[i % n])),
  );
  const inverse = all.map(([w, x, y, z]) => find([w, -x, -y, -z]));
  return spherical({
    copies: n,
    copy: (g, x) => product(all[g], x),
    times: (g, h) => table[g * n + h],
    inverse: (g) => inverse[g],
  });
}

const GOLDEN = (1 + Math.sqrt(5)) / 2;
/** Poincaré's sphere: a dodecahedron, each of whose faces is glued to the opposite one after a tenth of a turn. */
export const poincare = (): Universe =>
  over([0.5, 0.5, 0.5, 0.5], [GOLDEN / 2, 1 / (2 * GOLDEN), 0.5, 0]);
/** The cube, each of whose faces is glued to the opposite one after a quarter of a turn. */
export const quaternions = (): Universe => over([0, 1, 0, 0], [0, 0, 1, 0]);

/** S² × S¹. Copies 0, 1, 2 … are 1, L, 1/L, L², 1/L² … times as large. */
export const ring = (L = 5, copies = 7): Universe => {
  const power = (g: number) => (g % 2 ? (g + 1) / 2 : -g / 2);
  const number = (n: number) => (n > 0 ? 2 * n - 1 : -2 * n);
  const scale = (x: Place, k: number) => x.map((v) => v * k);
  return {
    dimensions: 3,
    tidy: (x) => x,
    copies,
    copy: (g, x) => scale(x, L ** power(g)),
    times: (g, h) => number(power(g) + power(h)),
    inverse: (g) => number(-power(g)),
    nearness: ([x, y, z], size) => {
      const r = Math.hypot(x, y, z);
      const k = (2 + 2 * Math.log(size)) / r;
      return [-1 / r, k * x, k * y, k * z, -r];
    },
    bud: (x, value) => {
      const r = Math.hypot(...x);
      return Math.exp((value * (1 + r * r)) / (2 * r));
    },
    show: ([x, y, z]) => light([x, y, z]),
    find: shown,
    fly: ([x, y, z], part) => {
      const [c, s] = [Math.cos(2 * Math.PI * part), Math.sin(2 * Math.PI * part)];
      return scale([c * x - s * y, s * x + c * y, z], L ** part);
    },
  };
};
