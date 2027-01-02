import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import gold from '../../../oracles/branes.json';
import { close, layOut } from '../../surface/alexandrov';
import {
  apart,
  bodyFrom,
  bodyOf,
  FINE,
  fullness,
  further,
  MIDDLE,
  ROUGH,
  solve,
  type Body,
  type Step,
} from './body';
import {
  angles,
  balance,
  distance,
  fibration,
  pace,
  pair,
  periods,
  periodsAt,
  placesOf,
  stacks,
  type Vec,
} from './fibre';
import { CUBE, ICOSAHEDRON, OCTAHEDRON, PEAR, settled, TETRAHEDRON } from './models';
import { missing, type Net } from '../../surface/net';
import { lengthOf, meshOf } from './mesh';
import { field, Glide } from './glide';
import { drawn } from './pull';
import { skin } from './skin';

const at = (x: number, y: number): Vec => {
  const n = 1 + x * x + y * y;
  return [(2 * x) / n, (2 * y) / n, (x * x + y * y - 1) / n];
};
/** Directions spread evenly over the sphere, from a seed. */
const directions = (seed: number, count: number): Vec[] =>
  Array.from({ length: count }, (_, i) => {
    const [a, b] = [0, 1].map(
      (k) => (Math.abs(Math.sin(seed * 12.9898 + (2 * i + k) * 78.233)) * 43758.5453) % 1,
    );
    const [z, t] = [2 * a - 1, 2 * Math.PI * b];
    return [Math.sqrt(1 - z * z) * Math.cos(t), Math.sqrt(1 - z * z) * Math.sin(t), z];
  });
const seeds = fc.integer({ min: 1, max: 1e6 });
const zeros = fc
  .tuple(
    seeds,
    fc.double({ min: 0.02, max: 0.98, noNaN: true }),
    fc.double({ min: -3.1, max: 3.1, noNaN: true }),
  )
  .map(([seed, share, phase]) => {
    const all = directions(seed, 20);
    return { f: all.slice(0, 8), g: all.slice(8), share, phase };
  });
/** f = z⁸ + 14z⁴ + 1 and g = 3(z¹⁰ − 2z⁶ + z²), the example of the oracles. */
const ring = (n: number, r: number, turn = 0) =>
  Array.from({ length: n }, (_, k) => {
    const t = turn + (2 * Math.PI * k) / n;
    return at(r * Math.cos(t), r * Math.sin(t));
  });
const F = [-7 + Math.sqrt(48), -7 - Math.sqrt(48)].flatMap((q) =>
  ring(4, Math.abs(q) ** 0.25, Math.PI / 4),
);
const G: Vec[] = [[0, 0, -1], [0, 0, -1], [0, 0, 1], [0, 0, 1], ...ring(4, 1), ...ring(4, 1)]; // prettier-ignore
const known = (() => {
  const power = (n: number) => [Math.hypot(0.3, 0.2) ** n, n * Math.atan2(0.2, 0.3)];
  const sum = (...list: [number, number][]) =>
    list.reduce(([x, y], [c, n]) => [x + c * power(n)[0] * Math.cos(power(n)[1]), y + c * power(n)[0] * Math.sin(power(n)[1])] as [number, number], [0, 0] as [number, number]); // prettier-ignore
  return balance(F, G, at(0.3, 0.2), sum([1, 8], [14, 4], [1, 0]), sum([3, 10], [-6, 6], [3, 2]));
})();

test('the area of a fibre is that of the lattice of its periods (oracles/branes.py)', () => {
  for (const { f, g, value } of gold.area) {
    const w = periods(f as [number, number], g as [number, number]);
    expect((4 * (w[0] * w[3] - w[1] * w[2])) / value).toBeCloseTo(1, 12);
  }
});

test('distances are those of the shortest ways', () => {
  const m = fibration(F, G, known.share, known.phase);
  const branes = stacks(F, G, m);
  for (const { from, to, value, unit } of gold.distances) {
    const [a, b] = [at(from[0], from[1]), at(to[0], to[1])];
    const near = branes.reduce((x, y) => (distance(y.at, a) < distance(x.at, a) ? y : x));
    const speed = pace(m, pair(a))[0] / (1 + from[0] ** 2 + from[1] ** 2);
    // Of the fourth order in the length: here less than a thousandth.
    expect(lengthOf(m, near, pair(a), pair(b)) / speed / (value / unit)).toBeCloseTo(1, 3);
  }
});

test('24 branes, where 4f³ + 27g² vanishes, whatever f and g', async () => {
  await fc.assert(
    fc.property(zeros, ({ f, g, share, phase }) => {
      const m = fibration(f, g, share, phase);
      const branes = stacks(f, g, m);
      expect(branes.reduce((n, b) => n + b.count, 0)).toBe(24);
      for (const b of branes)
        if (b.fibre === 'I₁') expect(pace(m, pair(b.at))[1]).toBeGreaterThan(1e4);
    }),
    { numRuns: 60 },
  );
});

test('the metric is positively curved at every corner, and in all by 4π', async () => {
  await fc.assert(
    fc.property(zeros, ({ f, g, share, phase }) => {
      const m = fibration(f, g, share, phase);
      const angles = missing(meshOf(m, stacks(f, g, m), ROUGH));
      expect(angles.reduce((a, b) => a + b)).toBeCloseTo(4 * Math.PI, 8);
      // In theory never below zero; the lengths are good to the fourth order only.
      expect(Math.min(...angles)).toBeGreaterThan(-3e-3);
    }),
    { numRuns: 25 },
  );
});

test('two branes too close to be told apart look from outside like a stack', () => {
  // They lie on both sides of a zero of g, a hundred thousandth from each other.
  const all = directions(122, 20);
  const m = fibration(all.slice(0, 8), all.slice(8), 0.33296, -1.333);
  const branes = stacks(all.slice(0, 8), all.slice(8), m);
  const k = branes.findIndex((b) => b.fibre === 'I₁ I₁');
  const angles = missing(meshOf(m, branes, ROUGH));
  expect(angles[k]).toBeCloseTo(Math.PI / 3, 3);
  expect(Math.min(...angles)).toBeGreaterThan(-1e-3);
});

test('stacks turn the sphere by the angles of Kodaira’s list', () => {
  for (const [f, g, share, count] of [
    [CUBE, ICOSAHEDRON, 1, 3],
    [CUBE, ICOSAHEDRON, 0, 2],
    [CUBE, OCTAHEDRON, 0, 4],
    [TETRAHEDRON.f, TETRAHEDRON.g, 0.5, 6],
    [PEAR.f, PEAR.g, 0.5, 9],
  ] as const) {
    const [a, b] = [placesOf(f), placesOf(g)];
    const m = fibration(a, b, share, 0.4);
    const branes = stacks(a, b, m);
    const angles = missing(meshOf(m, branes, ROUGH));
    branes.forEach(({ count: n }, i) => {
      if (n > 1) expect(angles[i] / (Math.PI / 6)).toBeCloseTo(n, 6);
    });
    expect(Math.max(...branes.map((x) => x.count))).toBe(count);
  }
});

test('Platonic solids', () => {
  for (const [f, g, share, exact, corners] of [
    [CUBE, ICOSAHEDRON, 1, 6 ** -1.5, 8],
    [CUBE, ICOSAHEDRON, 0, (5 * (3 + Math.sqrt(5))) / 12 / (5 * Math.sqrt(3)) ** 1.5, 12],
    [CUBE, OCTAHEDRON, 0, Math.SQRT2 / 3 / (2 * Math.sqrt(3)) ** 1.5, 6],
    [TETRAHEDRON.f, TETRAHEDRON.g, 0.5, 1 / (6 * Math.SQRT2) / Math.sqrt(3) ** 1.5, 4],
  ] as const) {
    const { body } = solve(placesOf(f), placesOf(g), share, 0.4, ROUGH);
    expect(fullness(body!)).toBeCloseTo(exact, 6);
    expect(body!.corners).toBe(corners);
  }
});

test('four stacks of six on any four points are a torus folded in four (oracles/branes.py)', () => {
  const p = gold.disphenoid.roots.map(([x, y]) => at(x, y));
  const { body } = solve([...p, ...p], [...p, ...p, ...p], 0.5, 0.4, ROUGH);
  expect(fullness(body!)).toBeCloseTo(gold.disphenoid.fullness, 7);
});

test('a body with 24 single branes agrees with another way to find it', () => {
  const { body, branes } = solve(F, G, known.share, known.phase, MIDDLE);
  expect(branes.length).toBe(24);
  expect(Math.abs(fullness(body!) - gold.generic.fullness)).toBeLessThan(3e-4);
});

test('any convex polyhedron comes back from the lengths on its surface', async () => {
  await fc.assert(
    fc.property(seeds, fc.integer({ min: 9, max: 50 }), (seed, many) => {
      const list = directions(seed, many);
      const points = list.filter((p, i) => list.slice(0, i).every((q) => distance(p, q) > 0.15));
      const net = hull(points);
      fc.pre(net !== null);
      const stretched = points.map(([x, y, z]) => [1.6 * x, y, 0.5 * z]);
      const n = net!;
      n.from.forEach((v, h) => {
        const w = n.from[n.twin[h]];
        n.length[h] = Math.hypot(...stretched[v].map((x, k) => x - stretched[w][k]));
      });
      const found = close(n, Float64Array.from(points.flat()));
      expect(found).not.toBeNull();
      const X = layOut(found!);
      for (let i = 0; i < points.length; i++)
        for (let j = 0; j < i; j++)
          expect(Math.hypot(X[3 * i] - X[3 * j], X[3 * i + 1] - X[3 * j + 1], X[3 * i + 2] - X[3 * j + 2])).toBeCloseTo(Math.hypot(...stretched[i].map((x, k) => x - stretched[j][k])), 4); // prettier-ignore
    }),
    {
      numRuns: 40,
      // A stride too long leads astray on these.
      examples: [
        [17, 18],
        [53814, 11],
        [87422, 9],
        [253447, 11],
      ],
    },
  );
});

test('a brane follows the hand', () => {
  // Now and then one slips: where two zeros pull at it from both sides, Newton’s method may lose it.
  let slipped = 0;
  for (let seed = 1; seed <= 100; seed++) {
    const all = directions(seed, 21);
    const [f, g] = [all.slice(0, 8), all.slice(8, 20)];
    const [share, phase] = [0.1 + 0.8 * ((seed * 0.618) % 1), (seed % 6) - 3];
    const [q] = stacks(f, g, fibration(f, g, share, phase));
    // A step of the hand from the first brane.
    const x = q.at.map((v, k) => v + 0.06 * all[20][k]);
    const p = x.map((v) => v / Math.hypot(...x)) as unknown as Vec;
    const now = drawn({ ...asState(f, g), share, phase: (phase * 180) / Math.PI }, q.at, p);
    const [a, b] = [placesOf(now.f), placesOf(now.g)];
    const branes = stacks(a, b, fibration(a, b, share, phase));
    expect(branes.reduce((n, c) => n + c.count, 0)).toBe(24);
    if (Math.min(...branes.map((c) => distance(c.at, p))) > 1e-3) slipped++;
  }
  expect(slipped).toBeLessThan(6);
});

test('a brane goes wherever it is drawn, also from places opposite to one another', () => {
  // The cube and the icosahedron together look the same from both sides.
  const s = { f: CUBE, g: ICOSAHEDRON, share: 0.5, phase: 180 };
  const [f, g] = [placesOf(s.f), placesOf(s.g)];
  const from = stacks(f, g, fibration(f, g, 0.5, Math.PI));
  const to = directions(5, 6);
  let [missed, moved] = [0, 0];
  for (const { at: start } of from)
    for (const end of to) {
      const now = drawn(s, start, end);
      expect([...now.f, ...now.g].every(Number.isFinite)).toBe(true);
      const [a, b] = [placesOf(now.f), placesOf(now.g)];
      const there = stacks(a, b, fibration(a, b, 0.5, Math.PI));
      if (Math.min(...there.map((c) => distance(c.at, end))) > 1e-3) missed++;
      moved += distance(start, end);
    }
  expect(moved).toBeGreaterThan(100);
  // Where a zero lies on the way it may slip.
  expect(missed).toBeLessThan(0.05 * from.length * to.length);
  // A hand that stays where it is moves nothing.
  expect(drawn(s, from[0].at, from[0].at)).toEqual({ f: f.flatMap(angles), g: g.flatMap(angles) });
});

test('what would lie infinitely far away is kept apart', () => {
  const pole = [0, 1.5706];
  const crowd = { f: [...pole, ...pole, ...pole, ...pole, ...CUBE.slice(8)], g: [...pole, ...pole, ...pole, ...pole, ...pole, ...pole, ...ICOSAHEDRON.slice(12)] }; // prettier-ignore
  const near = settled(crowd, 0.5);
  const [f, g] = [placesOf(near.f), placesOf(near.g)];
  const m = fibration(f, g, 0.5, 0);
  const branes = stacks(f, g, m);
  expect(Math.max(...branes.map((b) => b.count))).toBe(10);
  expect(settled(near, 0.5)).toEqual(near);
  expect(bodyOf(m, branes, ROUGH)).not.toBeNull();
});

test('periods do not depend on the way to the point', () => {
  const m = fibration(F, G, known.share, known.phase);
  const w = periodsAt(m, pair(at(0.3, 0.2)));
  const v = periodsAt(
    m,
    pair(at(0.3, 0.2)).map((x, i) => [x, x, -x, x][i]),
  );
  expect(v[0] * v[3] - v[1] * v[2]).toBeGreaterThan(0);
  expect(w[0] * w[3] - w[1] * w[2]).toBeGreaterThan(0);
});

const asState = (f: readonly Vec[], g: readonly Vec[]) => {
  const flat = (list: readonly Vec[]) =>
    list.flatMap(([x, y, z]) => [Math.atan2(y, x), Math.atan2(z, Math.hypot(x, y))]);
  return { f: flat(f), g: flat(g) };
};
/** The convex hull of points on a sphere, by brute force. */
function hull(points: readonly Vec[]): Net | null {
  const faces: number[][] = [];
  const n = points.length;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++)
      for (let k = 0; k < n; k++) {
        if (i >= j || i >= k || j === k) continue;
        const [a, b, c] = [points[i], points[j], points[k]];
        const u = b.map((x, q) => x - a[q]);
        const v = c.map((x, q) => x - a[q]);
        const m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const over = points.map(
          (p) => m[0] * (p[0] - a[0]) + m[1] * (p[1] - a[1]) + m[2] * (p[2] - a[2]),
        );
        if (over.every((x, q) => q === i || q === j || q === k || x < 0)) faces.push([i, j, k]);
      }
  if (faces.length !== 2 * n - 4) return null;
  const from = Int32Array.from(faces.flat());
  const ends = (h: number) => [from[h], from[h % 3 === 2 ? h - 2 : h + 1]];
  const twin = from.map((_, h) =>
    from.findIndex((_, k) => ends(k)[0] === ends(h)[1] && ends(k)[1] === ends(h)[0]),
  );
  return { n, faces: faces.length, from, twin, length: new Float64Array(from.length), within: new Int32Array(0), weights: new Float64Array(0) }; // prettier-ignore
}

test('a body glides to the next: nothing that is seen leaps, and in the end it is the next one', () => {
  const shape = (share: number) => {
    const { body, branes } = solve(placesOf(CUBE), placesOf(ICOSAHEDRON), share, 1.3, ROUGH);
    return skin(body!, branes.length);
  };
  const [one, two] = [shape(0.5), shape(0.56)];
  const glide = new Glide();
  glide.to(field(one));
  expect(glide.moving).toBe(false);
  const seen = (s: typeof one) => field({ ...s, ...(([places, normals]) => ({ places, normals }))(glide.seen(s.extra, 4, s.places, s.normals)) }); // prettier-ignore
  /** How far places differ: of all but so many, and at most. */
  const far = (a: Float32Array, b: Float32Array): [number, number] => {
    const all: number[] = [];
    for (let i = 0; i < a.length; i += 6) all.push(Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2])); // prettier-ignore
    all.sort((x, y) => x - y);
    return [all[Math.floor(0.95 * all.length)], all.at(-1)!];
  };
  const before = field(one);
  glide.to(field(two));
  const [all] = far(before, field(two));
  expect(all).toBeGreaterThan(0.01);
  // Another net, and yet one sees what one saw: only the very tip of a cone, under its stud, cannot be kept.
  let last = seen(two);
  const [most, tip] = far(before, last);
  expect(most).toBeLessThan(0.2 * all);
  expect(tip).toBeLessThan(0.015);
  while (glide.moving) {
    glide.step(1 / 60);
    const now = seen(two);
    expect(far(now, last)[0]).toBeLessThan(0.16 * all);
    last = now;
  }
  const [places] = glide.seen(two.extra, 4, two.places, two.normals);
  expect(places).toEqual(two.places);
});

test('while the hand moves one net goes along with the branes: nothing flickers, and it is the same body', () => {
  const [f, g] = [placesOf(CUBE), placesOf(ICOSAHEDRON)];
  const at = (body: Body) => {
    const shape = field(skin(body, 24));
    return Array.from({ length: shape.length / 6 }, (_, i) => shape.subarray(6 * i + 3, 6 * i + 6));
  };
  const middle = (a: Float32Array[], b: Float32Array[]) =>
    a.map((n, i) => Math.hypot(...n.map((x, k) => x - b[i][k]))).sort((x, y) => x - y)[Math.floor(0.95 * a.length)]; // prettier-ignore
  let last: Step | null = null;
  const [along, anew]: number[][] = [[], []];
  let [one, two]: (Float32Array[] | null)[] = [null, null];
  for (let k = 0; k < 6; k++) {
    const share = 0.5 + 0.003 * k;
    const now: Step = further(f, g, share, 1.3, last);
    if (last) expect(now.mesh.from).toBe(last.mesh.from);
    last = now;
    // From the body before one finds what one finds from nothing.
    expect(apart(now.body!, bodyFrom(now.mesh)!, 24)).toBeLessThan(1.5e-3);
    const [a, b] = [at(now.body!), at(solve(f, g, share, 1.3, ROUGH).body!)];
    if (one && two) {
      along.push(middle(one, a));
      anew.push(middle(two, b));
    }
    [one, two] = [a, b];
  }
  const mean = (list: number[]) => list.reduce((a, b) => a + b) / list.length;
  expect(mean(along)).toBeLessThan(0.25 * mean(anew));
  // It is as good as the one that is found at rest.
  const fine = solve(f, g, 0.515, 1.3, FINE);
  const order = last!.branes.map((b) => fine.branes.findIndex((x) => Math.hypot(...x.at.map((v, i) => v - b.at[i])) < 1e-6)); // prettier-ignore
  const way = (X: Float64Array, i: number, j: number) => Math.hypot(...[0, 1, 2].map((a) => X[3 * i + a] - X[3 * j + a])); // prettier-ignore
  for (let i = 0; i < 24; i++)
    for (let j = 0; j < i; j++)
      expect(Math.abs(way(last!.body!.points, i, j) - way(fine.body!.points, order[i], order[j]))).toBeLessThan(0.006); // prettier-ignore
});

test('branes that come together, or leap, get a net of their own', () => {
  const [f, g] = [placesOf(CUBE), placesOf(ICOSAHEDRON)];
  const first = further(f, g, 0.5, 1.3, null);
  const cube = further(f, g, 1, 1.3, first);
  expect(cube.branes).toHaveLength(8);
  expect(fullness(cube.body!)).toBeCloseTo(6 ** -1.5, 6);
  const other = further(f, g, 0.5, -1.3, first);
  expect(other.mesh.from).not.toBe(first.mesh.from);
  expect(other.body).not.toBeNull();
});
