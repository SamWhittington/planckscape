import { expect, test } from 'vitest';
import gold from '../../../oracles/vases.json';
import { bend, closedBetween, curveFrom, still, type Space } from './kernel';

const one: Space = { kind: 'falling', holes: [{ z: 0, m: 1 }] };
const two: Space = {
  kind: 'resting',
  holes: [
    { z: 0, m: 0.8 },
    { z: 0.65, m: 0.2 },
  ],
};

test('the heights at which it closes, the areas and the loops (oracles/vases.py)', () => {
  const found = closedBetween(one, 0.37, 1.2, 160, 1);
  expect(found.length).toBe(gold.one.length);
  found.forEach((c, i) => {
    expect(c.z).toBeCloseTo(gold.one[i].z, 6);
    expect(c.area).toBeCloseTo(gold.one[i].area, 5);
    expect(c.low).toBeCloseTo(-c.z, 3);
    expect(c.loops).toBe(gold.one[i].loops);
  });
});

test('the horizon of one hole is one of them, in both spaces', () => {
  // r = 2 M for those who fall, r = M/2 at a moment of rest; both of area 16 pi.
  for (const [space, z] of [
    [one, 2],
    [{ kind: 'resting', holes: [{ z: 0, m: 1 }] }, 0.5],
  ] as [Space, number][]) {
    const points = curveFrom(space, z, { far: 3 * z });
    const low = points.findIndex((p) => p.s > (Math.PI - 0.05) * z);
    for (const p of points.slice(0, low)) expect(Math.hypot(p.P, p.Z) / z).toBeCloseTo(1, 4);
    expect(points[low].area / (16 * Math.PI)).toBeCloseTo((1 - Math.cos(points[low].s / z)) / 2, 3);
  }
});

test('published heights of two holes bring the curve back to the axis (2104.11343)', () => {
  for (const z of gold.published) {
    const back = curveFrom(two, z, { fine: 0.002 }).filter((p) => p.s > 0.3);
    expect(Math.min(...back.map((p) => p.P)), String(z)).toBeLessThan(4e-3);
  }
});

test('two holes that rest have a common horizon only if they are close', () => {
  const both = (d: number) => {
    const space: Space = {
      kind: 'resting',
      holes: [
        { z: 0, m: 0.5 },
        { z: d, m: 0.5 },
      ],
    };
    // Above the horizon of either hole alone.
    return closedBetween(space, d + 0.2, d + 0.36, 80, 1).some((c) => c.low < -0.05);
  };
  expect(both(gold.critical - 0.004)).toBe(true);
  expect(both(gold.critical + 0.004)).toBe(false);
});

test('the inner horizon round two holes, and it stays while they move', () => {
  const [inner] = closedBetween(two, 0.726, 0.734, 3, 1);
  expect(inner.z).toBeCloseTo(gold.published[0], 6);
  // As published: a hair more than a round hole of the same mass has.
  expect(inner.area).toBeCloseTo(1.00006, 4);
  const [a, b] = two.holes;
  const moved = still({ ...two, holes: [a, { ...b, z: 0.66 }] }, inner)!;
  expect(moved.low).toBeLessThan(-0.3);
  expect(Math.abs(moved.z - inner.z)).toBeLessThan(0.03);
});

test('all heights scale with the mass', () => {
  const heavy: Space = { kind: 'falling', holes: [{ z: 0, m: 3 }] };
  expect(bend(heavy, 0.6, 0.9, 0.4) * 3).toBeCloseTo(bend(one, 0.2, 0.3, 0.4), 12);
});
