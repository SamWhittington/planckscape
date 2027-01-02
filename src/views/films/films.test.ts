import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import gold from '../../../oracles/films.json';
import type { Vec2, Vec3 } from '../../kernel/types';
import {
  APART,
  fromStroke,
  gap,
  parted,
  TABLE,
  regionOf,
  rim,
  SIZE,
  tamed,
  within,
  type Rim,
} from './curve';
import {
  carry,
  constantOf,
  finite,
  inversive,
  LAST_K,
  LEAST,
  profile,
  ratioFor,
  ratioOf,
  SNAP,
} from './exact';
import { initial } from '../../app/store';
import view from './view';
import { band, dome, seat, sides, upright } from './carry';
import { bounds, cap, films, FINE, further, joined, ROUGH, search } from './film';
import { along, crowd } from './kernel';
import { mean } from './relax';

const disc = (x: number, y: number, r: number) => [x, y, ...new Array<number>(SIZE - 2).fill(r)];
/** Evenly distributed: fc.double would draw mostly the ends, and the numbers next to 0. */
const number = (min: number, max: number) =>
  fc.nat(1_000_000).map((n) => min + ((max - min) * n) / 1_000_000);
const lists = fc
  .tuple(
    number(-1.5, 1.5),
    number(-1.5, 1.5),
    fc.array(number(0.1, 1.6), { minLength: 10, maxLength: 10 }),
  )
  .map(([x, y, r]) => tamed([x, y, ...r]));

test('the exact film between two circles is that of the differential equation', () => {
  for (const { ratio, F } of gold.rings) expect(finite(constantOf(ratio))).toBeCloseTo(F, 3);
  expect(finite(constantOf(ratioFor(gold.snap ** 2 / 2 - 1)))).toBeCloseTo(4 * Math.PI, 8);
  expect(Math.sqrt(2 + LEAST + 1 / LEAST)).toBeCloseTo(gold.last, 9);
  expect(finite(constantOf(ratioFor(SNAP)))).toBeCloseTo(4 * Math.PI, 9);
  // It is the last: for a little more or less of K the ratio is greater.
  for (const k of [0.99, 1.01]) expect(ratioOf(LAST_K * k)).toBeGreaterThan(LEAST);
});

test('a conformal map takes both circles where they belong, and lengths in hyperbolic space with it', async () => {
  await fc.assert(
    fc.property(
      number(0.2, 1.4),
      number(0.2, 1.4),
      number(1.02, 2),
      fc.boolean(),
      (r1, r2, k, nested) => {
        if (nested && Math.abs(r1 - r2) < 0.1) return;
        const x2 = nested ? 0.8 * Math.abs(r1 - r2) * (k - 1) : k * (r1 + r2);
        const pair = { x1: 0, r1, x2, r2 };
        const move = carry(pair);
        const ratio = ratioFor(inversive(pair));
        const off = (p: Vec3) => Math.min(Math.abs(Math.hypot(p[0], p[1]) - r1), Math.abs(Math.hypot(p[0] - x2, p[1]) - r2)); // prettier-ignore
        for (const f of [0.3, 1.9, 4]) {
          expect(off(move([Math.cos(f), Math.sin(f), 0]))).toBeLessThan(1e-6);
          expect(off(move([ratio * Math.cos(f), ratio * Math.sin(f), 0]))).toBeLessThan(1e-6);
        }
        const far = (p: Vec3, q: Vec3) => ((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2) / (p[2] * q[2]); // prettier-ignore
        const [p, q]: [Vec3, Vec3] = [[0.5, 0.2, 0.3], [-0.1, 0.6, 0.7]]; // prettier-ignore
        expect(far(move(p), move(q)) / far(p, q)).toBeCloseTo(1, 7);
      },
    ),
  );
});

test('the profile runs from one circle to the other, and rises between them', () => {
  const lines = profile(0.8, 41, 0.01);
  expect(lines[0][0]).toBeCloseTo(ratioOf(0.8), 3);
  expect(lines.at(-1)![0]).toBeCloseTo(1, 3);
  const top = Math.max(...lines.map(([r, z]) => z / r));
  expect(top ** 2).toBeCloseTo((0.8 + Math.sqrt(0.8 * 4.8)) / 2, 9);
});

test('the integral of 1/z² over a triangle, and its slopes', async () => {
  await fc.assert(
    fc.property(
      number(0.05, 2),
      number(0.05, 2),
      number(0.05, 2),
      number(0, 1),
      (a, b, c, close) => {
        // Also heights that are nearly the same, where differences would lose their digits.
        const z = [a, a + (b - a) * close ** 8, a + (c - a) * close ** 8] as const;
        const out = new Float64Array(4);
        mean(...z, out);
        const n = 60;
        let sum = 0;
        for (let i = 0; i < n; i++)
        for (let j = 0; i + j < n; j++)
          for (const [u, v] of i + j < n - 1 ? [[1 / 3, 1 / 3], [2 / 3, 2 / 3]] : [[1 / 3, 1 / 3]]) // prettier-ignore
            sum += 1 / (z[0] + ((z[1] - z[0]) * (i + u) + (z[2] - z[0]) * (j + v)) / n) ** 2 / (2 * n * n); // prettier-ignore
        expect(out[0] / sum).toBeCloseTo(1, 1);
        const h = 1e-6 * Math.min(...z);
        const [up, down] = [new Float64Array(4), new Float64Array(4)];
        for (let k = 0; k < 3; k++) {
          mean(z[0] + (k === 0 ? h : 0), z[1] + (k === 1 ? h : 0), z[2] + (k === 2 ? h : 0), up);
          mean(z[0] - (k === 0 ? h : 0), z[1] - (k === 1 ? h : 0), z[2] - (k === 2 ? h : 0), down);
          expect((up[0] - down[0]) / (2 * h) / out[k + 1]).toBeCloseTo(1, 4);
        }
      },
    ),
  );
});

const ellipse = (a: number, n: number): Rim[] =>
  Array.from({ length: n }, (_, i) => {
    const [c, s] = [Math.cos((2 * Math.PI * i) / n), Math.sin((2 * Math.PI * i) / n)];
    const l = Math.hypot(c, a * s);
    return { at: [a * c, s], normal: [c / l, (a * s) / l], curvature: a / l ** 3 };
  });

test('films over one region: half spheres, and ellipses as another program finds them', () => {
  const ball = cap(ellipse(1, FINE), [0, 0], 1)!;
  expect(ball.F / (2 * Math.PI)).toBeCloseTo(1, 3);
  expect(Math.max(...ball.bend)).toBeLessThan(0.07);
  for (let i = 0; i < ball.places.length; i += 3)
    expect(Math.hypot(...ball.places.subarray(i, i + 3))).toBeCloseTo(1, 2);
  for (const [a, F] of Object.entries(gold.ellipse))
    expect(cap(ellipse(Number(a), FINE), [0, 0], Math.sqrt(Number(a)))!.F / F).toBeCloseTo(1, 2.6);
  const star = Array.from({ length: FINE }, (_, i) => {
    const f = (2 * Math.PI * i) / FINE;
    const [r, d, dd] = [1 + 0.1 * Math.cos(5 * f), -0.5 * Math.sin(5 * f), -2.5 * Math.cos(5 * f)];
    const region = { middle: [0, 0] as Vec2, mean: 1, knots: [[], []] as [number[], number[]] };
    return rim({ ...region, radius: () => [r, d, dd] }, f);
  });
  expect(Math.abs(cap(star, [0, 0], 1)!.F / gold.star - 1)).toBeLessThan(0.003);
});

test('films that join two discs have the area of the exact one, the closer the finer the net', () => {
  const off = (x: number, r: number, nested: boolean) => {
    const exact = finite(constantOf(ratioFor(inversive({ x1: 0, r1: 1, x2: x, r2: r }))));
    return [FINE, ROUGH].map((n) =>
      Math.abs(joined(regionOf(disc(0, 0, 1)), regionOf(disc(x, 0, r)), nested, n)!.F / exact - 1),
    );
  };
  for (const [x, r, nested] of [
    [2.06, 1, false],
    [gold.snap, 1, false],
    [2.24, 1, false],
    [1.6, 0.5, false],
    [0, 0.45, true],
    [0.2, 0.6, true],
    // Thin rings, where the film is as low as they are narrow.
    [0, 0.93, true],
    [0.003, 0.957, true],
  ] as const) {
    // prettier-ignore
    const [fine, rough] = off(x, r, nested);
    expect(fine, `${x} ${r}`).toBeLessThan(2.5e-3);
    expect(rough, `${x} ${r}`).toBeLessThan(1.2e-2);
  }
});

test('where theory has no joined film none is found', () => {
  const [a, b] = [regionOf(disc(0, 0, 1)), regionOf(disc(2.3, 0, 1))];
  expect(joined(a, b, false, ROUGH)).toBeNull();
  expect(joined(a, regionOf(disc(0, 0, 0.34)), true, ROUGH)).toBeNull();
});

test('its curvature is that of the exact film', () => {
  const film = joined(regionOf(disc(0, 0, 1)), regionOf(disc(0, 0, 0.6)), true, FINE)!;
  for (let i = FINE; i < film.bend.length - FINE; i += 41) {
    const [x, y, z] = film.places.subarray(3 * i, 3 * i + 3);
    const [a, b, c] = film.normals.subarray(3 * i, 3 * i + 3);
    expect(
      Math.abs(film.bend[i] - Math.abs(c - (z * (a * x + b * y)) / (x * x + y * y))),
    ).toBeLessThan(0.03);
  }
});

test('threads: geodesics of the length asked for, that part as the program of the oracles finds', () => {
  for (const { bend, way, crowd: share } of gold.threads)
    expect(crowd(bend, way)).toBeCloseTo(share, 5);
  const [p, n]: [Vec3, Vec3] = [[0.3, -0.2, 0.8], [0.48, 0.64, 0.6]]; // prettier-ignore
  for (const s of [-3, -0.4, 1, 4]) {
    const q = along(p, n, s);
    const cosh =
      1 + ((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2) / (2 * p[2] * q[2]);
    expect(cosh).toBeCloseTo(Math.cosh(s), 9);
  }
});

test('an outline passes through its radii, is round if they are equal, and its curvature is that of its places', async () => {
  const round = rim(regionOf(disc(0.2, -0.1, 0.7)), 1.234);
  expect(round.curvature).toBeCloseTo(1 / 0.7, 9);
  await fc.assert(
    fc.property(lists, number(0, 6.28), (list, f) => {
      const region = regionOf(list);
      const h = 1e-4;
      const [a, b, c] = [-h, 0, h].map((d) => rim(region, f + d));
      expect(Math.hypot(b.at[0] - list[0], b.at[1] - list[1])).toBeCloseTo(region.radius(f)[0], 9);
      const turn = (Math.atan2(c.normal[1], c.normal[0]) - Math.atan2(a.normal[1], a.normal[0]) + 3 * Math.PI) % (2 * Math.PI) - Math.PI; // prettier-ignore
      const long = Math.hypot(c.at[0] - a.at[0], c.at[1] - a.at[1]);
      expect(Math.abs(turn / long - b.curvature)).toBeLessThan(0.02 * (1 + Math.abs(b.curvature)));
    }),
  );
});

test('whatever two regions one asks for, they keep clear of one another', async () => {
  await fc.assert(
    fc.property(lists, lists, (one, other) => {
      const second = parted(one, other);
      const nested = within(one, second);
      expect(gap(regionOf(one), regionOf(second), nested)).toBeGreaterThan(0.6 * APART);
      expect(second).toHaveLength(SIZE);
      for (const x of second.slice(0, 2)) expect(Math.abs(x)).toBeLessThanOrEqual(TABLE);
    }),
    { numRuns: 200 },
  );
});

test('a stroke of the hand becomes the region that it goes round', () => {
  const line = Array.from({ length: 50 }, (_, i): Vec2 => {
    const f = (2 * Math.PI * i) / 50;
    return [0.4 + 0.9 * Math.cos(f), -0.3 + 0.7 * Math.sin(f)];
  });
  const region = fromStroke(line)!;
  expect(region[0]).toBeCloseTo(0.4, 2);
  expect(region[1]).toBeCloseTo(-0.3, 2);
  expect(region[2]).toBeCloseTo(0.9, 1);
  expect(fromStroke(line.slice(0, 2))).toBeNull();
});

test('crooked rims are joined too, where a net that is not as dense as they are close would tear', () => {
  // The values are those to which nets of up to 192 corners round the film tend.
  for (const [one, other, F] of [
    [
      [0, 0, 1.08, 0.91, 1.22, 1.14, 1.21, 1.18, 1.18, 1.06, 1.02, 1.34],
      [0.01, 0, 0.72, 0.8, 0.64, 0.53, 0.58, 0.77, 0.72, 0.7, 0.68, 0.59],
      23.79,
    ],
    [
      [-0.8, 0, 0.57, 0.61, 0.82, 1.11, 0.82, 0.85, 1.11, 1.03, 0.76, 0.76],
      [0.65, 0.29, 0.35, 0.47, 0.63, 0.85, 0.82, 0.67, 0.9, 0.75, 0.56, 0.47],
      17.63,
    ],
  ] as const) {
    // prettier-ignore
    const film = films(one, other, true).joined!;
    expect(Math.abs(film.F - F)).toBeLessThan(film.error);
    expect(film.error / F).toBeLessThan(0.055);
  }
});

test('two regions have at least in common what discs within them have, and at most what discs round them have', async () => {
  await fc.assert(
    fc.property(lists, lists, number(0, 1), (list, second, f) => {
      for (const inside of [false, true]) {
        // The other region is moved until it nearly touches the first, or grows within it until then.
        const one = [0, 0, ...list.slice(2)];
        const [c, s] = [Math.cos(6.3 * f), Math.sin(6.3 * f)];
        const put = (d: number, size: number) => [d * c, d * s, ...second.slice(2).map((r) => r * size)]; // prettier-ignore
        const a = regionOf(one);
        let [far, size] = inside ? [0, 0.1] : [3.2, 1];
        const free = (d: number, size: number) => gap(a, regionOf(put(d, size)), inside) > 0.065;
        while (inside && free(0, size * 1.02)) size *= 1.02;
        while (!inside && far > 0.1 && free(far - 0.02, 1)) far -= 0.02;
        const other = put(far, size);
        const b = regionOf(other);
        if (gap(a, b, inside) < APART) continue;
        // While a hand drags a region the search is short, and says so if it has found nothing.
        let found = films(one, other, false);
        if (found.open) found = films(one, other, true);
        const sum = found.apart.reduce((x, film) => x + film.F, 0);
        const mutual = found.joined ? Math.max(0, found.joined.F - sum) : 0;
        const [least, most] = bounds(a, b, inside);
        // What the coarse net of this test may be off.
        const slack = [...found.apart, ...(found.joined ? [found.joined] : [])].reduce((x, film) => x + film.error, 0); // prettier-ignore
        if (found.open) {
          // It was not found, and that is said; for a ring, where the net is not stretched, that means there is none.
          expect(found.open).toEqual([least, most]);
          if (inside) expect(least).toBeLessThan(slack);
          continue;
        }
        expect(mutual).toBeGreaterThan(least - slack);
        expect(mutual).toBeLessThan(most + slack);
      }
    }),
    { numRuns: 8 },
  );
});

test('a dome is found over every shape', async () => {
  await fc.assert(
    fc.property(lists, (list) => {
      const { apart } = films(list, [], false);
      expect(apart).toHaveLength(1);
      expect(apart[0].F).toBeGreaterThan(2 * Math.PI * 0.99);
      expect(apart[0].error / apart[0].F).toBeLessThan(0.03);
    }),
    { numRuns: 30 },
  );
});

test('a region that was mended has no horns, and is not mended again', async () => {
  const places = fc.tuple(fc.double({ min: -2.4, max: 2.4, noNaN: true }), fc.double({ min: -2.4, max: 2.4, noNaN: true })); // prettier-ignore
  const radii = fc.array(fc.double({ min: 0.1, max: 1.6, noNaN: true }), { minLength: 10, maxLength: 10 }); // prettier-ignore
  const steepest = (list: readonly number[]) =>
    Math.max(...list.slice(2).map((x, i, r) => Math.max(x / r[(i + 1) % 10], r[(i + 1) % 10] / x)));
  const settles = (first: readonly number[], second: readonly number[]) => {
    const once = view.repair!({ ...initial(view.controls), first, second, two: true });
    for (const list of [once.first, once.second]) expect(steepest(list)).toBeLessThan(1.355);
    expect(view.repair!(once)).toEqual(once);
  };
  await fc.assert(
    fc.property(places, radii, places, radii, fc.boolean(), (a, r, b, q, near) =>
      settles([...a, ...r], [...(near ? a : b), ...q]),
    ),
    { numRuns: 4000 },
  );
  // Outlines whose two ways round met in a horn, and regions that were only just clear of one another.
  settles(
    [-1.8292, -2.4, 0.4543, 0.6134, 0.4543, 0.6134, 0.4543, 0.6134, 0.6134, 0.4543, 0.4543, 0.4543],
    [-1.7446, -2.3065, 0.239, 0.177, 0.239, 0.3172, 0.235, 0.12, 0.12, 0.12, 0.1443, 0.1949],
  );
  settles(
    [0, -2.4, 0.598, 0.649, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1],
    [0, -2.4, 0.221, 0.298, 1.6, 0.1, 1.6, 0.1, 0.1, 0.1, 0.1, 1.6],
  );
  settles(
    [0, 0, 0.87235, 0.1, 0.1, 0.64305, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1],
    [0, 0, 0.41305, 0.1, 0.41305, 0.55845, 0.1, 0.31205, 0.1, 0.30595, 0.1, 0.1],
  );
});

const crooked = tamed([-0.9, 0, 0.95, 0.9, 0.75, 0.8, 0.85, 0.9, 0.8, 0.7, 0.75, 0.85]);
const other = tamed([0.86, 0.1, 0.7, 0.8, 0.9, 0.8, 0.7, 0.6, 0.7, 0.8, 0.8, 0.7]);

test('wherever its rim goes a film goes with it, and that of a disc is the film of the other disc', () => {
  const regions = [regionOf(crooked), regionOf(other)];
  const moved = [regionOf([-1.1, 0.3, ...crooked.slice(2).map((r, i) => r * (1 + 0.1 * Math.sin(i)))]), regionOf([0.7, -0.4, ...other.slice(2).map((r) => 1.2 * r)])]; // prettier-ignore
  const { domes, bridge } = search(crooked, other, false);
  // The first row stands a little above the table, and as far within the rim as the film bends there.
  const same = (from: ArrayLike<number>, to: ArrayLike<number>, i: number, region: number) => {
    const [a, b] = [seat(regions[region], from[3 * i], from[3 * i + 1]), seat(moved[region], to[3 * i], to[3 * i + 1])]; // prettier-ignore
    expect(b[1]).toBeCloseTo(a[1], 3);
    expect(Math.cos(a[0] - b[0])).toBeCloseTo(1, 9);
  };
  domes.forEach((film, which) => {
    const out = new Float64Array(film!.places.length);
    dome(film!.places, which, regions[which])(moved, out);
    for (let i = 0; i < ROUGH; i++) same(film!.places, out, i, which);
  });
  const from = bridge!.places;
  const out = new Float64Array(from.length);
  band(from, ROUGH, regions)(moved, out);
  const [a, b] = sides(from, regions);
  for (let i = 0; i < ROUGH; i++) {
    same(from, out, i, a);
    same(from, out, out.length / 3 - ROUGH + i, b);
  }
  // A half sphere that is moved and grows is one.
  const ball = cap(ellipse(1, ROUGH), [0, 0], 1)!;
  const there = new Float64Array(ball.places.length);
  dome(ball.places, 0, regionOf(disc(0, 0, 1)))([regionOf(disc(0.4, -0.7, 1.3))], there);
  for (let i = 0; i < there.length; i += 3)
    expect(Math.hypot(there[i] - 0.4, there[i + 1] + 0.7, there[i + 2]) / 1.3).toBeCloseTo(Math.hypot(...ball.places.subarray(i, i + 3)), 9); // prettier-ignore
});

test('normals of a film that is carried along are those that the search finds', () => {
  const { domes, bridge } = search(crooked, other, false);
  for (const film of [...domes, bridge]) {
    const { places, index, normals, round } = film!;
    const own = new Float64Array(places.length);
    upright(places, index, round ?? 0, own);
    own.forEach((x, i) => expect(x).toBeCloseTo(normals[i], 9));
  }
});

test('a search that goes on from the films before finds what one from nothing finds, and keeps their corners', () => {
  for (const [a, b, step] of [
    [disc(-0.78, 0, 0.7), disc(0.68, 0, 0.7), 0.02],
    [crooked, other, 0.004],
    [disc(0, 0, 1.3), disc(0.12, 0.05, 0.62), 0.03],
  ] as const) {
    let last = search(a, b, true);
    let second = [...b];
    for (let k = 0; k < 3; k++) {
      second = [second[0] + step, ...second.slice(1)];
      const next = further(last, a, second)!;
      expect(next.films.same).toEqual({ apart: true, joined: true });
      const cold = films(a, second, true);
      next.films.apart.forEach((f, i) =>
        expect(Math.abs(f.F - cold.apart[i].F)).toBeLessThan(0.006),
      );
      expect(Math.abs(next.films.joined!.F - cold.joined!.F)).toBeLessThan(0.03);
      expect(next.bridge!.index).toBe(last.bridge!.index);
      last = next;
    }
  }
});

test('too far apart for a film that joins them there is none, however one comes there', () => {
  let last = search(disc(-0.78, 0, 0.7), disc(0.75, 0, 0.7), true);
  expect(last.films.joined).not.toBeNull();
  for (const x of [0.77, 0.79, 0.82, 0.9])
    last = further(last, disc(-0.78, 0, 0.7), disc(x, 0, 0.7))!;
  // 2.256 radii, says the exact film.
  expect((0.9 + 0.78) / 0.7).toBeGreaterThan(gold.last);
  expect(last.films.joined).toBeNull();
  expect(last.films.apart).toHaveLength(2);
});

test('a region that is pushed aside follows without steps', () => {
  const places: number[][] = [];
  for (let x = -0.9; x < -0.3; x += 0.004)
    places.push(parted(disc(x, 0, 0.7), disc(0.62, 0.05, 0.7)));
  const moves = places.slice(1).map((p, i) => Math.hypot(p[0] - places[i][0], p[1] - places[i][1]));
  expect(places.at(-1)![0]).toBeGreaterThan(1.1);
  // The hand went by 0.004 each time.
  expect(Math.max(...moves)).toBeLessThan(0.009);
});
