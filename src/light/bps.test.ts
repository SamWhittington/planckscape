import { describe, expect, test } from 'vitest';
import gold from '../../oracles/company.json';
import { js32 } from '../kernel/js32';
import type { Vec3, Vec4 } from '../kernel/types';
import { arrange, REST, type Company } from './bps-holes';
import * as bps from './bps';

type Name = keyof typeof gold.worlds;
/** Sets one of the companies of the reference into the table. */
const world = (name: Name): Company => {
  const { places, charges, far } = gold.worlds[name];
  const holes = places.map((at, i) => ({
    at: at as unknown as Vec3,
    charges: charges[i] as unknown as Vec4,
  }));
  return arrange(holes, name === 'dyons' ? (far as unknown as Vec4) : REST);
};
const follow = (c: Company, eye: Vec3, look: Vec3, fine: number, k = bps) => {
  bps.centres.forEach((row, i) => (k.centres[i] = row));
  const { far, count, whole, one, two, still } = c;
  const ray = k.start(eye, look, far, count, still);
  return k.trace(ray, far, count, whole, one, two, still, fine, 20000);
};
const rays = gold.rays.map((r) => ({
  ...r,
  world: r.world as Name,
  eye: r.eye as unknown as Vec3,
  look: r.look as unknown as Vec3,
}));
const apart = (a: readonly number[], b: readonly number[]) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('against geodesics that know only the metric (oracles/company.py)', () => {
  /** Errors of the directions, sorted; every ray must have the right fate. */
  const errors = (fine: number, k = bps) =>
    rays
      .flatMap((r) => {
        const [to, fate] = follow(world(r.world), r.eye, r.look, fine, k);
        expect(fate, JSON.stringify(r)).toBe(r.to ? 1 : -1 - r.hole!);
        return r.to ? [apart(to, r.to)] : [];
      })
      .sort((a, b) => a - b);

  test('rays end where they should', () => {
    const e = errors(8);
    expect(e.length).toBeGreaterThan(40);
    expect(e.at(-1)).toBeLessThan(1.5e-4);
  });

  test('the usual step sends every ray to the right hole, in 32 bits too', () => {
    const single = js32<typeof bps>('src/light/bps.ts');
    for (const k of [bps, single]) {
      const e = errors(1, k);
      expect(e[e.length >> 1]).toBeLessThan(1e-3);
      expect(e[Math.floor(0.9 * e.length)]).toBeLessThan(2e-2);
    }
  });

  test('halving the step divides the error by sixteen', () => {
    for (const name of ['five', 'dyons'] as const) {
      const { far, count, still } = world(name);
      const { eye, look } = rays.find((r) => r.world === name && r.to)!;
      const end = (n: number) => {
        let r = bps.start(eye, look, far, count, still);
        for (let i = 0; i < n; i++) r = bps.stride(r, 14 / n, far, count, still);
        return r[0];
      };
      const best = end(6000);
      expect(apart(end(300), best) / apart(end(600), best)).toBeGreaterThan(13);
    }
  });
});

describe('what must hold by itself', () => {
  test('the speed of light stays F', () => {
    for (const name of ['five', 'dyons'] as const) {
      const { far, count, still } = world(name);
      for (const { eye, look } of rays.filter((r) => r.world === name && r.to)) {
        let r = bps.start(eye, look, far, count, still);
        for (let i = 0; i < 160; i++) r = bps.stride(r, bps.pace(r) / 4, far, count, still);
        expect(Math.abs(Math.hypot(...r[1]) / r[2][0][3] - 1)).toBeLessThan(2e-5);
      }
    }
  });

  test('holes at rest are dyons whose charges are alike', () => {
    const { far, count } = world('five');
    for (const x of [
      [1, 2, 3],
      [-0.7, 0.2, -2],
      [9, -4, 1],
    ] as unknown as Vec3[]) {
      const [a, b] = [true, false].map((still) => bps.field(x, far, count, still).flat());
      a.forEach((value, i) => expect(value).toBeCloseTo(b[i], 10));
    }
  });

  test('one hole alone keeps all light with an impact parameter below 4 M', () => {
    const M = 1.3;
    const c = arrange([{ at: [0.4, -0.2, 0.1], charges: [M, 0, 0, M] }], REST);
    const r = 1e5;
    const falls = (b: number) =>
      follow(c, [0.4 - r, -0.2, 0.1], [Math.sqrt(1 - (b / r) ** 2), b / r, 0], 4)[1] < 0;
    let [lo, hi] = [3 * M, 5 * M];
    for (let i = 0; i < 30; i++) {
      const b = (lo + hi) / 2;
      if (falls(b)) lo = b;
      else hi = b;
    }
    expect(lo / M).toBeCloseTo(4, 3);
  });
});
