import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import gold from '../../../oracles/films.json';
import type { Vec2, Vec3 } from '../../kernel/types';
import {
  APART,
  fromStroke,
  gap,
  parted,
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
import { cap, discs, films, FINE, joined, ROUGH } from './film';
import { along, crowd } from './kernel';
import { mean } from './relax';

const disc = (x: number, y: number, r: number) => [x, y, ...new Array<number>(SIZE - 2).fill(r)];
const number = (min: number, max: number) => fc.double({ min, max, noNaN: true });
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

/** How much two discs have in common, by the exact films. */
const common = (x2: number, r1: number, r2: number) => {
  const close = inversive({ x1: 0, r1, x2, r2 });
  return close < SNAP ? finite(constantOf(ratioFor(close))) - 4 * Math.PI : 0;
};
test('two regions have at least in common what discs within them have, and at most what discs round them have', async () => {
  let [met, rings] = [0, 0];
  await fc.assert(
    fc.property(lists, lists, number(0, 1), fc.boolean(), (list, second, f, inside) => {
      // The other region is moved until it nearly touches the first, or put within it.
      const one = [0, 0, ...list.slice(2)];
      const [c, s] = [Math.cos(6.3 * f), Math.sin(6.3 * f)];
      const size = inside ? (0.5 + 0.4 * f) * (Math.min(...one.slice(2)) / Math.max(...second.slice(2))) : 1; // prettier-ignore
      const put = (d: number) => [d * c, d * s, ...second.slice(2).map((r) => r * size)];
      const a = regionOf(one);
      let far = inside ? 0 : 3.2;
      while (!inside && far > 0.1 && gap(a, regionOf(put(far - 0.02)), false) > 0.065) far -= 0.02;
      const other = put(far);
      const b = regionOf(other);
      if (gap(a, b, inside) < APART) return;
      const found = films(one, other, false);
      const sum = found.apart.reduce((x, film) => x + film.F, 0);
      const mutual = found.joined ? Math.max(0, found.joined.F - sum) : 0;
      let least: number;
      let most = Infinity;
      if (inside) {
        const ends = [one, other].map((l) => [Math.min(...l.slice(2)), Math.max(...l.slice(2))]);
        // The spline goes a little beyond the radii.
        if (1.05 * ends[1][1] < 0.95 * ends[0][0]) most = common(0, 0.95 * ends[0][0], 1.05 * ends[1][1]); // prettier-ignore
        least = common(0, 1.05 * ends[0][1], 0.95 * ends[1][0]);
        rings++;
      } else {
        const [p, q] = discs(a, b);
        const [u, v] = discs(a, b, true);
        const way = (x: typeof p, y: typeof p) => Math.hypot(x.middle[0] - y.middle[0], x.middle[1] - y.middle[1]); // prettier-ignore
        least = common(way(p, q), p.r, q.r);
        if (way(u, v) > u.r + v.r) most = common(way(u, v), u.r, v.r);
      }
      if (mutual > 0) met++;
      // What the coarse net of this test may be off.
      const slack = [...found.apart, ...(found.joined ? [found.joined] : [])].reduce((x, film) => x + film.error, 0); // prettier-ignore
      expect(mutual).toBeGreaterThan(least - slack);
      expect(mutual).toBeLessThan(most + slack);
      if (least > slack) expect(found.open).toBe(false);
    }),
    { numRuns: 24 },
  );
  expect(met).toBeGreaterThan(2);
  expect(rings).toBeGreaterThan(2);
}, 60_000);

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
