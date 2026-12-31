import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import gold from '../../../oracles/necklace.json';
import { fault, small } from './check';
import { critical, HELD, History, middle, MIDDLE, round, SLICES } from './history';
import { pack, sizes, type Skin } from './skin';
import { Universe } from './universe';

const sum = (list: ArrayLike<number>) => Array.from(list).reduce((a, b) => a + b, 0);

describe('against a count of all small triangulations (oracles/necklace.py)', () => {
  test.each(gold.small)('three moments at k0 = $k0', ({ k0, k3, ratio, split }) => {
    const runs = Array.from({ length: 8 }, (_, i) => small(k0, k3, 1.2e7, i + 1));
    for (const [name, value] of [
      ['ratio', ratio],
      ['ties', split],
    ] as const) {
      const list = runs.map((r) => r[name]);
      const mean = sum(list) / list.length;
      const error = Math.sqrt(sum(list.map((x) => (x - mean) ** 2)) / 8 / 7);
      expect(Math.abs(mean - value), `${name}: ${mean} ± ${error}`).toBeLessThan(4 * error);
      expect(error / value, name).toBeLessThan(0.015);
    }
  });

  test('the shares of the slabs with so many ties', () => {
    const u = new Universe(3, 36, 3, 0);
    u.couple({ k0: 2, k3: 1.7 });
    const seen = new Map<number, number>();
    let all = 0;
    for (let i = 0; i < 6e6; i++) {
      u.run(4);
      if (u.vertices.size > 12) continue;
      // Of the three slabs the first.
      let n = 0;
      for (const t of u.cells.list.subarray(0, u.cells.size))
        if (u.kind[t] === 1 && u.time[u.corner[4 * t]] === 0) n++;
      seen.set(n, (seen.get(n) ?? 0) + 1);
      all++;
    }
    const weights = Object.entries(gold.fillings44).map(([n, c]) => [+n, c * Math.exp(-1.7 * +n)]);
    const total = sum(weights.map(([, w]) => w));
    for (const [n, w] of weights)
      expect(Math.abs((seen.get(n) ?? 0) / all - w / total), `${n}`).toBeLessThan(0.004);
    expect([...seen.keys()].sort((a, b) => a - b)).toEqual(weights.map(([n]) => n));
  });
});

test('the published values at 5 of the published program, 3 moments: k3 = 1.703, ties 0.75', () => {
  const [volume, k0] = [4000, 5 - Math.LN2];
  const u = new Universe(3, volume, 1);
  // Ties come slowly and go quickly: begin with too many.
  u.couple({ k0: 2, k3: critical(2) });
  u.run(1500 * volume);
  u.couple({ k0, k3: 1.7 });
  u.run(1000 * volume);
  let [cells, ties] = [0, 0];
  const looks = 6000;
  for (let i = 0; i < looks; i++) {
    u.run(volume);
    cells += u.cells.size / looks;
    ties += (u.cells.size / u.bases.size - 2) / looks;
  }
  // The sample configuration of their program, and figure 3 of 2208.12718, read by eye.
  expect(Math.abs(1.7 + 2 * u.spring * (cells - volume) - 1.703)).toBeLessThan(0.006);
  expect(Math.abs(ties - 0.75)).toBeLessThan(0.03);
});

test('whatever happens, it stays a universe', async () => {
  await fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 9999 }),
      fc.integer({ min: 3, max: 9 }),
      fc.double({ min: 0, max: 8, noNaN: true }),
      fc.integer({ min: 1, max: 60000 }),
      (seed, slices, k0, attempts) => {
        const u = new Universe(slices, 1200, seed);
        expect(fault(u)).toBeUndefined();
        u.couple({ k0, k3: critical(k0) });
        for (let i = 0; i < 4; i++) {
          u.run(attempts);
          expect(fault(u)).toBeUndefined();
        }
      },
    ),
    { numRuns: 40 },
  );
});

test('a broken one is found out', () => {
  const u = new Universe(4, 300, 1);
  u.couple({ k0: 3, k3: critical(3) });
  u.run(20000);
  expect(fault(u)).toBeUndefined();
  const k = 4 * u.cells.list[7];
  const [f, g] = u.mate.subarray(k, k + 2);
  u.mate.set([g, f], k);
  expect(fault(u)).toBe('glued wrongly');
  u.mate.set([f, g], k);
  u.area[0]++;
  expect(fault(u)).toBe('areas');
});

describe('a history', () => {
  test('is the same however one comes to it', () => {
    const straight = new History(2000, 4, 7);
    straight.reach(1500);
    const other = new History(2000, 7, 7);
    while (!other.reach(300, performance.now() + 3));
    other.turn(4);
    other.reach(1800);
    other.reach(1100);
    other.reach(1500);
    expect(other.universe.save()).toEqual(straight.universe.save());
    expect(other.mean()).toEqual(straight.mean());
    expect(fault(other.universe)).toBeUndefined();
  });

  test('begins as a round sphere, stays one universe at k0 = 3, and falls apart at 7', () => {
    const h = new History(8000, 3, 1);
    const spread = () => {
      const { area } = h.universe;
      // Neighbours are alike in one universe.
      const mean = sum(area) / SLICES;
      let [near, all] = [0, 0];
      for (let i = 0; i < SLICES; i++) {
        near += (area[i] - mean) * (area[(i + 1) % SLICES] - mean);
        all += (area[i] - mean) ** 2;
      }
      return near / all;
    };
    h.reach(0);
    const { area } = h.universe;
    expect(Math.abs(middle(area) - MIDDLE)).toBeLessThan(0.3);
    round(sum(area)).forEach((x, i) => expect(Math.abs(area[i] - x)).toBeLessThan(40));
    h.reach(2000);
    expect(spread()).toBeGreaterThan(0.75);
    expect(Math.abs(h.universe.cells.size / 8000 - 1)).toBeLessThan(0.06);
    h.turn(7);
    h.reach(3000);
    expect(spread()).toBeLessThan(0.4);
    expect(h.universe.cells.size / h.universe.bases.size - 2).toBeLessThan(0.1);
    expect(HELD).toBe(600);
  });

  test('neither grows nor shrinks at the critical coupling', () => {
    for (const k0 of [0.5, 2.5, 4.25, 5.25, 7]) {
      const h = new History(8000, k0, 3);
      h.reach(700);
      let mean = 0;
      for (let i = 1; i <= 100; i++) {
        h.reach(700 + 5 * i);
        mean += h.universe.cells.size / 100;
      }
      expect(Math.abs(mean / 8000 - 1), `k0 = ${k0}`).toBeLessThan(0.06);
    }
  });
});

describe('circles that touch', () => {
  /** How far the worst pair of neighbours is from touching, by the size of the circles. */
  const gap = ({ triangles, circles }: Skin) => {
    let worst = 0;
    triangles.forEach((v, t) => {
      const [i, j] = [4 * v, 4 * triangles[t % 3 === 2 ? t - 2 : t + 1]];
      const dot = [0, 1, 2].reduce((s, k) => s + circles[i + k] * circles[j + k], 0);
      worst = Math.max(worst, Math.abs(dot - circles[i + 3] * circles[j + 3] + 1));
    });
    return worst;
  };
  const corner = ({ circles }: Skin, v: number) => {
    const s = 1 / Math.hypot(1, circles[4 * v + 3]);
    return [0, 1, 2].map((k) => s * circles[4 * v + k]);
  };

  test.each(gold.packings)('radii found by least squares', ({ triangles, radii }) => {
    const skin = pack(Int32Array.from(triangles.flat()), radii.length);
    expect(gap(skin)).toBeLessThan(1e-9);
    sizes(skin).forEach((r, i) => expect(r).toBeCloseTo(radii[i], 8));
  });

  test('on every bead of a universe: outwards, once round the sphere, and all touch', () => {
    const h = new History(3000, 3, 2);
    h.reach(200);
    const { bases, corner: at, time } = h.universe;
    for (let s = 0; s < SLICES; s++) {
      const list = [...bases.list.subarray(0, bases.size)]
        .filter((t) => time[at[4 * t]] === s)
        .flatMap((t) => [...at.subarray(4 * t, 4 * t + 3)]);
      const names = [...new Set(list)];
      const skin = pack(
        Int32Array.from(list, (v) => names.indexOf(v)),
        names.length,
      );
      expect(gap(skin)).toBeLessThan(1e-3);
      let round = 0;
      for (let t = 0; t < skin.triangles.length; t += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => corner(skin, skin.triangles[t + k]));
        const dot = (p: number[], q: number[]) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
        const cross = [
          b[1] * c[2] - b[2] * c[1],
          b[2] * c[0] - b[0] * c[2],
          b[0] * c[1] - b[1] * c[0],
        ];
        const area = 2 * Math.atan2(dot(a, cross), 1 + dot(a, b) + dot(b, c) + dot(c, a));
        expect(area).toBeGreaterThan(0);
        round += area;
      }
      expect(round).toBeCloseTo(4 * Math.PI, 6);
    }
  });
});
