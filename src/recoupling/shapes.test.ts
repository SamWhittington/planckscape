import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import gold from '../../oracles/node.json';
import { js32 } from '../kernel/js32';
import type { Vec2, Vec3, Vec4 } from '../kernel/types';
import { amplitudes, levelState, show, steps } from './coherent';
import { ladder, likeness, ratio, states } from './likeness';
import { closure, grain, vectors, type Grain } from './grain';
import { channel, height, heights, sixJs, type Four } from './node';
import { action, wave } from './regge';
import * as shapes from './shapes';
import { chord, Shapes } from './space';

const { pierce, square } = shapes;
const dot = (a: readonly number[], b: readonly number[]) => a.reduce((s, x, i) => s + x * b[i], 0);
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const areasOf = (node: Four) => node.map((j) => j + 0.5) as unknown as Four;

test('the surface is the determinant of four points on a sphere (oracles/node.py)', () => {
  for (const [e, sides, P, S, det] of gold.sphere as [number, number[], number, number, number][])
    expect(square(P, S, sides as unknown as Vec4, e)[0]).toBeCloseTo(det, 9);
});

test('and, without curvature, the triple product of the area vectors', () => {
  const areas: Four = [0.9, 1.1, 1.3, 0.7];
  const space = new Shapes(areas);
  for (const [p, turn] of [
    [1.1, 0.4],
    [1.5, -2],
    [0.7, 3],
  ]) {
    const A = vectors(areas, p, turn);
    const [P, S, q] = space.place(p, turn);
    const both = (a: Vec3, b: Vec3) => dot(a, a) + 2 * dot(a, b) + dot(b, b);
    expect(
      A[0].map((x, i) => x + A[1][i] + A[2][i] + A[3][i]).every((x) => Math.abs(x) < 1e-14),
    ).toBe(true);
    A.forEach((v, i) => expect(Math.hypot(...v)).toBeCloseTo(areas[i], 14));
    expect(both(A[0], A[1])).toBeCloseTo(P, 13);
    expect(both(A[1], A[2])).toBeCloseTo(S, 13);
    expect(dot(A[0], cross(A[1], A[2]))).toBeCloseTo(q, 13);
    const [back, angle] = space.read([P, S, q]);
    expect([back, angle].map((x, i) => Math.abs(x - [p, turn][i])).every((x) => x < 1e-12)).toBe(
      true,
    );
  }
});

test('its area, as Kapovich and Millson measure it, is 2 pi times the number of states', () => {
  // dP dS / (4 q) over both halves; for each P the integral over S is known: pi over the root of the
  // leading coefficient.
  for (const node of [
    [6, 6, 6, 7],
    [3, 7, 5, 4],
    [10, 10, 10, 10],
  ] as Four[]) {
    const space = new Shapes(areasOf(node));
    const [low, high] = space.ends;
    const n = 4000;
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const p = low + ((high - low) * (i + 0.5)) / n;
      const [, half, top] = space.circle(p * p);
      sum += (((high - low) / n) * 2 * p * Math.PI * half) / top / 2;
    }
    expect(sum / (2 * Math.PI)).toBeCloseTo(channel(node).length, 2);
  }
});

const single = js32<typeof shapes>('src/recoupling/shapes.ts');
/** Evenly between 0 and 1: fc.double would draw almost only tiny numbers. */
const part = fc.nat(1_000_000).map((n) => n / 1_000_000);
test('a line through any inner point enters and leaves the egg, flat or curved, in 32 bits too', async () => {
  const list = fc.tuple(part, part, part, part).map((x) => x.map((y) => 0.6 + 0.8 * y));
  await fc.assert(
    fc.property(
      list,
      fc.constantFrom(0, 0, 0.3, 1),
      fc.array(part, { minLength: 6, maxLength: 6 }),
      (areas, bend, t) => {
        const e = (bend * 2.4) / Math.max(...areas) ** 2;
        const space = new Shapes(
          areas as unknown as Four,
          e ? (2 * Math.PI) / Math.sqrt(e) : Infinity,
        );
        const [low, high] = space.ends;
        const [P, S, q] = space.place(
          low + (high - low) * (0.02 + 0.96 * t[0]),
          Math.PI * (2 * t[1] - 1),
        );
        const middle = space.circle(P)[0];
        const depth = 0.95 * t[2];
        const inner: Vec3 = [P, middle + (S - middle) * depth, q * depth];
        const way: Vec3 = [
          Math.cos(6.3 * t[3]) * Math.sin(3 * t[4]),
          Math.sin(6.3 * t[3]) * Math.sin(3 * t[4]),
          Math.cos(3 * t[4]),
        ];
        const back = 2 * t[5] - 1;
        const from = inner.map((x, i) => x - back * way[i]) as unknown as Vec3;
        const [a, b] = pierce(from, way, space.squares, space.e, 9);
        expect(a).toBeLessThanOrEqual(back + 1e-9);
        expect(b).toBeGreaterThanOrEqual(back - 1e-9);
        for (const x of [a, b]) {
          const at = from.map((y, i) => y + x * way[i]);
          const [z, u, v] = square(at[0], at[1], space.squares, space.e);
          expect(Math.abs(z - at[2] ** 2)).toBeLessThan(1e-9 * (Math.hypot(u, v, 2 * at[2]) + 1));
        }
        const f = Math.fround;
        const near = single.pierce(
          from.map(f) as never,
          way.map(f) as never,
          space.squares.map(f) as never,
          f(space.e),
          9,
        );
        if (b - a > 0.05) expect(Math.abs(near[0] - a) + Math.abs(near[1] - b)).toBeLessThan(0.02);
      },
    ),
    { numRuns: 4000 },
  );
});

/** The area of a face from the angles at its corners, which this picture of curved space keeps. */
function area({ corners, k }: Grain, i: number): number {
  const c = corners.filter((_, n) => n !== i);
  if (k === 0) {
    const [u, v] = [1, 2].map((n) => c[n].map((x, m) => x - c[0][m]) as unknown as Vec3);
    return Math.hypot(...cross(u, v)) / 2;
  }
  const towards = (a: Vec3, b: Vec3) =>
    a.map((x, m) => (1 + k * dot(a, a)) * b[m] - (1 + 2 * k * dot(a, b) - k * dot(b, b)) * x);
  const angles = c.map((a, n) => {
    const [u, v] = [towards(a, c[(n + 1) % 3]), towards(a, c[(n + 2) % 3])];
    return Math.atan2(Math.hypot(...cross(u as never, v as never)), dot(u, v));
  });
  return (angles.reduce((x, y) => x + y) - Math.PI) / (4 * k);
}

test('every grain has the areas asked for: flat, in a sphere and in hyperbolic space', async () => {
  let closed = 0;
  await fc.assert(
    fc.property(
      fc.constantFrom<Four>([6, 6, 6, 7], [3, 7, 5, 4], [12, 9, 10, 14]),
      fc.constantFrom(Infinity, 1e4, 30, 12, 6),
      part,
      part,
      (node, far, t, turn) => {
        const areas = areasOf(node);
        const [low, high] = new Shapes(areas).ends;
        const g = grain(
          areas,
          low + (high - low) * (0.05 + 0.9 * t),
          Math.PI * (2 * turn - 1),
          far * Math.max(...areas),
        );
        if (!g) return;
        closed++;
        // In a space so large the angles hardly differ from flat ones, and flat grains lose digits.
        const most = far === 1e4 ? 2e-4 : 5e-6;
        areas.forEach((a, i) => expect(Math.abs(area(g, i) / a - 1)).toBeLessThan(most));
        // Digits are lost by the square of how near the centre lies to a face.
        const near = Math.min(...g.faces.map((f) => Math.abs(f[3])));
        g.corners.forEach((c, i) =>
          g.faces.forEach((f, n) => {
            const side = dot(f.slice(0, 3), c) + f[3] * (1 - g.k * dot(c, c));
            if (i === n) expect(side).toBeLessThan(0);
            else expect(Math.abs(side)).toBeLessThan(1e-12 / near ** 2);
          }),
        );
      },
    ),
    { numRuns: 1500 },
  );
  expect(closed).toBeGreaterThan(900);
});

test('four rotations about the faces make no rotation', () => {
  const O = closure([6.5, 6.5, 6.5, 7.5], 8, 1.2, 60);
  O.forEach(([, t], i) => expect(t).toBeCloseTo((4 * Math.PI * (i < 3 ? 6.5 : 7.5)) / 60, 12));
  const turn = ([n, t]: (typeof O)[number], v: Vec3): Vec3 => {
    const [w, c] = [cross(n, v), dot(n, v) * (1 - Math.cos(t))];
    return v.map((x, i) => x * Math.cos(t) + w[i] * Math.sin(t) + n[i] * c) as unknown as Vec3;
  };
  for (const v of [
    [1, 0, 0],
    [0, 1, 0],
    [0.6, 0, 0.8],
  ] as Vec3[])
    O.reduce((x, o) => turn(o, x), v).forEach((x, i) => expect(x).toBeCloseTo(v[i], 12));
});

test('coherent states are those of Livine and Speziale, built from four spins (oracles/node.py)', () => {
  for (const [js, p, turn, high, likely, overlap] of gold.states as [
    number[],
    number,
    number,
    number,
    number[],
    number,
  ][]) {
    const node = js.map((j) => j / 2) as unknown as Four;
    const space = new Shapes(areasOf(node));
    const place = space.place(p, turn);
    expect(place[2]).toBeCloseTo(high, 10);
    const by = steps(node, channel(node).length);
    const cross_ = (at: Vec3): Vec2 => ratio(...at, space.areas as unknown as Vec4);
    const c = amplitudes(cross_(place), by);
    c.forEach(([x, y], i) => expect(x * x + y * y).toBeCloseTo(likely[i], 11));
    ladder.splice(0, ladder.length, ...by);
    states.splice(0, states.length, ...c.map(([x, y]): Vec4 => [x, y, 0, 0]));
    expect(likeness(cross_(place), by.length)[0]).toBeCloseTo(1, 12);
    expect(likeness(cross_(space.place(p * 1.1, turn + 0.4)), by.length)[0]).toBeCloseTo(
      overlap,
      11,
    );
  }
});

test('light stands above for positive heights: coherent states and those of sharp volume', () => {
  const node: Four = [6, 6, 6, 7];
  const space = new Shapes(areasOf(node));
  const by = steps(node, 12);
  const b = height(node).off;
  const Z = (turn: number) => ratio(...space.place(8, turn), space.areas as unknown as Vec4);
  for (const turn of [1.2, -0.8]) {
    // The mean of the height, whose entry from k - 1 to k is i times b.
    const c = amplitudes(Z(turn), by);
    const mean = c.reduce(
      (sum, [x, y], k) => (k ? sum - 2 * b[k] * (x * c[k - 1][1] - y * c[k - 1][0]) : 0),
      0,
    );
    expect(mean / space.place(8, turn)[2]).toBeGreaterThan(0.85);
    expect(mean / space.place(8, turn)[2]).toBeLessThan(1);
  }
  const [top] = heights(node);
  show(node, space, levelState(node, top), levelState(node, -top));
  const [up, down] = likeness(Z(Math.PI / 2), 12);
  expect(up).toBeGreaterThan(100 * down);
});

test('Ponzano and Regge: a formula for 6j symbols that gets better as 1/j, at any level', () => {
  const worst = (node: Four, r: number) => {
    const { ks, ls, all } = sixJs(node, r);
    const e = r === Infinity ? 0 : ((2 * Math.PI) / r) ** 2;
    const squares = areasOf(node).map((a) => chord(a, r)) as unknown as Vec4;
    const height = (k: number, l: number) =>
      square(chord(k + 0.5, r), chord(l + 0.5, r), squares, e)[0];
    const top = Math.max(...ks.flatMap((k) => ls.map((l) => height(k, l))));
    let [wrong, all_] = [0, 0];
    ls.forEach((l, i) =>
      ks.forEach((k, j) => {
        if (height(k, l) < 0.6 * top) return;
        const w = wave(node, k, l, height(k, l), r);
        wrong += (w - all[i * ks.length + j]) ** 2;
        all_ += w * w;
      }),
    );
    return Math.sqrt(wrong / all_);
  };
  for (const curved of [false, true]) {
    const at = (n: number) => worst([5 * n, 6 * n, 7 * n, 6 * n], curved ? 30 * n : Infinity);
    expect(at(16)).toBeLessThan(0.0025);
    expect(at(4) / at(16)).toBeGreaterThan(3.2);
    expect(at(4) / at(16)).toBeLessThan(5);
  }
  // The numbers of the two papers' formulas at one place, from a program of the research.
  const one = (node: Four, k: number, l: number, r: number) => {
    const N = (n: number) =>
      r === Infinity ? n : Math.sin((Math.PI * n) / r) / Math.sin(Math.PI / r);
    const e = r === Infinity ? 0 : ((2 * Math.PI) / r) ** 2;
    const q2 = square(
      chord(k + 0.5, r),
      chord(l + 0.5, r),
      areasOf(node).map((a) => chord(a, r)) as never,
      e,
    )[0];
    return wave(node, k, l, q2, r) / Math.sqrt(N(2 * k + 1) * N(2 * l + 1));
  };
  expect(one([100, 100, 100, 100], 100, 100, Infinity)).toBeCloseTo(-4.698241e-4, 10);
  expect(one([60, 68, 72, 52], 56, 64, 480)).toBeCloseTo(-1.11585428e-3, 9);
});

test("Regge's action changes with a diagonal by the angle there (Schläfli)", () => {
  for (const r of [Infinity, 90]) {
    const f = (p: number) => action([8, 9, 10, 9], p, 11, r);
    const slope = (f(9.01) - f(8.99)) / 0.02;
    const again = (f(9.001) - f(8.999)) / 0.002;
    expect(slope).toBeCloseTo(again, 4);
    expect(slope).toBeGreaterThan(0);
    expect(slope).toBeLessThan(Math.PI);
  }
});
