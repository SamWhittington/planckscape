import { expect, test } from 'vitest';
import gold from '../../../oracles/charged.json';
import { horizonAt, radius, raysOf, type Cut, type Hole } from './charged';
import { holesOf, timeOf } from './picture';

const sets = gold.sets.map((s) => ({ ...s, holes: s.holes as unknown as Hole[] }));
const TETRAHEDRON = sets[0].holes;
const four = raysOf(TETRAHEDRON, 0.1, 30, 5);

/** How far a place lies from a surface made of triangles. */
function distance(p: readonly number[], { places, index }: Cut): number {
  let least = Infinity;
  for (let q = 0; q < index.length; q += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => places.subarray(3 * index[q + k], 3 * index[q + k] + 3));
    // Corners, middles of sides and the middle: enough for triangles this small.
    for (const [u, v, w] of [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
      [0.5, 0.5, 0],
      [0, 0.5, 0.5],
      [0.5, 0, 0.5],
      [1 / 3, 1 / 3, 1 / 3],
    ])
      least = Math.min(least, Math.hypot(...p.map((x, k) => x - u * a[k] - v * b[k] - w * c[k])));
  }
  return least;
}

test('passes the reference places at their times, for four configurations of holes', () => {
  for (const { holes, h, places } of sets) {
    const rays = holes === TETRAHEDRON ? four : raysOf(holes, h, 30, 4);
    const misses = places
      .filter(({ S }) => S < four.last - 1)
      .map(({ x, S }) => distance(x, horizonAt(rays, holes, h, S)));
    expect(misses.length).toBeGreaterThan(8);
    expect(Math.max(...misses), JSON.stringify(misses.map((m) => +m.toFixed(4)))).toBeLessThan(
      0.035,
    );
  }
});

const count = (rays: ReturnType<typeof raysOf>, holes: Hole[], s: number) =>
  horizonAt(rays, holes, 0.1, s).pieces;

test('a fifth piece is born between four holes, and all join at once', () => {
  const { centre, saddle } = gold.exact.tetrahedron;
  expect(
    [28, 1.01 * centre, 0.985 * centre, 1.01 * saddle, 0.99 * saddle, 6].map((s) =>
      count(four, TETRAHEDRON, s),
    ),
  ).toEqual([4, 4, 5, 5, 1, 1]);
});

test('two holes touch in one point, three through a saucer', () => {
  const two: Hole[] = [
    [0, 0, 1, 1],
    [0, 0, -1, 1],
  ];
  const pair = raysOf(two, 0.1, 30, 5);
  expect(
    [28, 1.01 * gold.exact.pair, 0.99 * gold.exact.pair].map((s) => count(pair, two, s)),
  ).toEqual([2, 2, 1]);
  const three = [90, 210, 330].map((f): Hole => [
    Math.cos((f * Math.PI) / 180),
    Math.sin((f * Math.PI) / 180),
    0,
    0.7,
  ]);
  const ring = raysOf(three, 0.1, 30, 5);
  // The saucer is there from 16.134 to 16.106 only: too short to be told apart here.
  expect(
    [28, 1.01 * gold.exact.triangle, 0.985 * gold.exact.triangle].map((s) => count(ring, three, s)),
  ).toEqual([3, 3, 1]);
});

test('every ray ends in a mirror plane of the regular tetrahedron, or on its focus', () => {
  const { end, other, way } = four;
  const planes = [
    [1, -1, 0],
    [1, 1, 0],
    [1, 0, -1],
    [1, 0, 1],
    [0, 1, -1],
    [0, 1, 1],
  ];
  const errors: number[] = [];
  end.forEach((e, i) => {
    if (other[i] < 0) return;
    const at = (k: number, p: number[]) =>
      p.reduce((s, c, a) => s + c * way[7 * (i * 91 + k) + a], 0);
    let first = Infinity;
    for (const p of planes)
      for (let k = 0; k < 90 && k < first; k++) {
        const [a, b] = [at(k, p), at(k + 1, p)];
        if (Math.abs(at(0, p)) > 1e-3 && a * b <= 0) first = Math.min(first, k + a / (a - b));
      }
    errors.push(Math.abs(e - first));
  });
  errors.sort((a, b) => a - b);
  expect(errors.length).toBeGreaterThan(7000);
  expect(errors[Math.floor(0.5 * errors.length)]).toBeLessThan(0.02);
  expect(errors[Math.floor(0.97 * errors.length)]).toBeLessThan(0.12);
});

test('the area grows all the time, up to that of the last hole', () => {
  for (const { holes, h } of sets) {
    const rays = raysOf(holes, h, 30, 4);
    const areas = Array.from(
      { length: 30 },
      (_, i) => horizonAt(rays, holes, h, 28 * 0.9 ** i).area,
    );
    const last =
      radius(
        holes.reduce((m, q) => m + q[3], 0),
        h,
      ) ** 2;
    areas
      .slice(1)
      .forEach((a, i) =>
        expect(
          a / areas[i],
          `${areas.map((x) => (x / last).toFixed(3)).join(' ')}`,
        ).toBeGreaterThan(0.99),
      );
    expect(areas.at(-1)! / last).toBeCloseTo(1, 2);
  }
});

test('no horizon is larger than the last one or shrinks, wherever the holes are and whenever it is asked for', () => {
  for (const [list, mass, shrink] of [
    [
      [0.577, 0.577, 0.577, 0.577, -0.577, -0.577, -0.577, 0.577, -0.577, -0.577, -0.577, 0.577],
      3,
      0.08,
    ],
    [[0, 0.4, 0, 0, -0.4, 0], 2, 0.1],
    [[0.05, 0, 0, -0.05, 0, 0], 0.4, 0.02],
    [[1.4, 1.4, 1.4, -1.4, -1.4, -1.4, 0, 0, 0, 1.4, -1.4, 0, 0.3, 0.2, 1.1], 2, 0.11],
    [[1.2, 0, 0, 0.4, 0.15, 0.1, -0.4, -0.15, 0.1, -1.2, 0, 0], 2, 0.1],
  ] as const) {
    const state = { holes: [...list], mass, shrink };
    const holes = holesOf(state);
    const rays = raysOf(holes, shrink, timeOf({ ...state, time: 0 }), 4);
    const areas = Array.from({ length: 26 }, (_, i) => {
      const { area } = horizonAt(rays, holes, shrink, timeOf({ ...state, time: i / 25 }));
      return area / radius(mass, shrink) ** 2;
    });
    const all = areas.map((x) => x.toFixed(3)).join(' ');
    expect(Math.max(...areas), all).toBeLessThan(1.005);
    // So rough a net knows the area to a few per cent while the creases are long.
    areas.slice(1).forEach((a, i) => expect(a / areas[i], all).toBeGreaterThan(0.94));
  }
});

test('four holes in a plane, or nearly so, stay four until a saucer appears between them', () => {
  for (const z of [0, 0.1]) {
    const holes = [[1, 0, z, 0.5], [0, -1, -z, 0.5], [0, 1, -z, 0.5], [-1, 0, z, 0.5]] as const; // prettier-ignore
    const rays = raysOf(holes, 0.1, 21, 5);
    expect([20, 17, 15, 14.2, 13.6, 13.2, 12, 10].map((s) => count(rays, [...holes], s))).toEqual([
      4, 4, 4, 4, 4, 1, 1, 1,
    ]);
  }
});

test('a single hole is a ball that never ends', () => {
  const one: Hole[] = [[0.3, -0.2, 0.1, 1]];
  const rays = raysOf(one, 0.1, 30, 4);
  expect(Math.min(...rays.end)).toBe(Infinity);
  const { places, normals, pieces, area } = horizonAt(rays, one, 0.1, 5);
  expect(pieces).toBe(1);
  expect(area / radius(1, 0.1) ** 2).toBeCloseTo(1, 2);
  for (let i = 0; i < places.length; i += 3) {
    const p = [0, 1, 2].map((a) => places[i + a] - one[0][a]);
    expect(Math.hypot(...p)).toBeCloseTo(radius(1, 0.1) ** 2 / 5, 4);
    expect(p.reduce((s, x, a) => s + x * normals[i + a], 0) / Math.hypot(...p)).toBeCloseTo(1, 5);
  }
});
