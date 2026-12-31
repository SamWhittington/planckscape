import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import gold from '../../../oracles/knot.json';
import type { Vec4 } from '../../kernel/types';
import {
  along,
  enters,
  leaves,
  lines,
  moves,
  onwards,
  reach,
  sine,
  strikes,
  tidy,
  walls,
} from './kernel';
import { amplitude, Z } from './quantum';
import { halfLength, universeOf, volumeOf, type Universe } from './universe';

const enterUniverse = (mass: number): Universe => {
  const space = universeOf(mass);
  space.walls.forEach((l, i) => (walls[i] = l));
  space.moves.flat().forEach((r, i) => (moves[i] = r));
  space.lines.forEach((l, i) => (lines[i] = l));
  return space;
};
const MASSES = [0.2499, 0.23, 0.2, 3 / 16, 0.17, 1 / 6, 0.165, 0.15, 0.13, 0.1251];
/** A ray from the middle, by two numbers between 0 and 1. */
const ray = (a: number, b: number): Vec4 => {
  const [z, f] = [2 * a - 1, 2 * Math.PI * b];
  const r = Math.sqrt(1 - z * z);
  return [r * Math.cos(f), r * Math.sin(f), z, 0];
};

test('the way of the particle and the volume agree with the group of the knot and with SnapPy', () => {
  for (const { alpha, length } of gold.ways) expect(2 * halfLength(alpha)).toBeCloseTo(length, 9);
  for (const { alpha, volume } of gold.volumes) expect(volumeOf(alpha)).toBeCloseTo(volume, 8);
});

test('the solid has the volume 1, whatever the mass', () => {
  for (const mass of MASSES.slice(1)) {
    const { k } = enterUniverse(mass);
    const q = Math.sqrt(Math.abs(k));
    const n = 20000;
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const r = reach(k, leaves([0, 0, 0, 1], ray((i + 0.5) / n, i * 0.6180339887))[0]);
      // The volume within r in one direction; in nearly flat space r^3 / 3.
      const v =
        Math.abs(k) < 1e-3
          ? r ** 3 / 3
          : k > 0
            ? (r / 2 - Math.sin(2 * q * r) / (4 * q)) / k
            : (Math.sinh(2 * q * r) / (4 * q) - r / 2) / -k;
      sum += (4 * Math.PI * v) / n;
    }
    expect(sum, `${mass}`).toBeCloseTo(1, 3);
  }
});

test('each wall is laid on its partner, turned inside out', () => {
  for (const mass of MASSES) {
    const space = enterUniverse(mass);
    space.walls.forEach((l, i) => {
      // l.(M' X) = -l'.X for the partner l' and the motion M' that belongs to it.
      const back = space.moves[i ^ 1];
      for (let j = 0; j < 4; j++)
        expect(back.reduce((s, r, a) => s + l[a] * r[j], 0)).toBeCloseTo(-space.walls[i ^ 1][j], 7);
    });
  }
});

test('light goes back the way that it came, through many walls', async () => {
  await fc.assert(
    fc.property(
      fc.constantFrom(...MASSES.slice(1)),
      fc.integer({ min: 1, max: 999 }),
      fc.integer({ min: 0, max: 999 }),
      (mass, a, b) => {
        const { k } = enterUniverse(mass);
        const go = (p0: Vec4, d0: Vec4, far: number): readonly [Vec4, Vec4] => {
          let [p, d] = [p0, d0];
          for (let left = far; ;) {
            const [T, wall] = leaves(p, d);
            const s = Math.min(left, reach(k, T));
            [p, d] = onwards(k, p, d, s);
            left -= s;
            if (left <= 0) return [p, d];
            [p, d] = enters(k, p, d, wall);
          }
        };
        const start = ray(a / 1000, b / 1000);
        const [p, d] = go([0, 0, 0, 1], start, 2.5);
        const [q, e] = go(p, d.map((x) => -x) as unknown as Vec4, 2.5);
        expect(Math.hypot(q[0], q[1], q[2])).toBeLessThan(1e-6);
        e.forEach((x, i) => expect(x).toBeCloseTo(-start[i], 5));
      },
    ),
  );
});

test('round the particle one comes back after the angle alpha', () => {
  for (const mass of MASSES.slice(1)) {
    const { k, alpha } = enterUniverse(mass);
    // A place near the middle of the first line, and small steps round it.
    const c = -lines[1][3] / lines[1][2];
    const r = 0.02;
    const up = (n: Vec4): Vec4 => [n[0], n[1], n[2], k * n[3]];
    const w = 1 / Math.sqrt(1 + k * c * c);
    const axis: Vec4 = [0, 0, c * w, w];
    let turned = 0;
    let furthest = 0;
    const [start] = onwards(k, axis, up(lines[1]), r);
    let p = start;
    const step = 2e-3;
    for (let i = 0; i < 4000 && turned < alpha; i++) {
      // Across to the axis, whichever line it is on now.
      const near = [0, 1].map((m) =>
        Math.hypot(along(lines[2 * m], p), along(lines[2 * m + 1], p)),
      );
      const m = near[0] < near[1] ? 0 : 1;
      const [x, y] = [along(lines[2 * m], p), along(lines[2 * m + 1], p)];
      expect(Math.hypot(x, y) / sine(k, r)).toBeCloseTo(1, 1);
      const round = [0, 1, 2, 3].map(
        (a) => (-y * up(lines[2 * m])[a] + x * up(lines[2 * m + 1])[a]) / Math.hypot(x, y),
      ) as unknown as Vec4;
      const [q, d] = tidy(k, p, round);
      const [T, wall] = leaves(q, d);
      const s = r * step;
      [p] = onwards(k, q, d, Math.min(s, reach(k, T)));
      if (reach(k, T) < s) [p] = enters(k, p, d, wall);
      turned += step;
      furthest = Math.max(furthest, Math.hypot(...p.map((x, a) => x - start[a])));
    }
    expect(furthest).toBeGreaterThan(0.03 * Math.sin(Math.min(alpha, Math.PI) / 4));
    expect(Math.hypot(...p.map((x, a) => x - start[a])), `${mass}`).toBeLessThan(5e-4);
  }
});

test('the particle is met where a finer search finds it', () => {
  const { k } = enterUniverse(0.2);
  for (let i = 0; i < 300; i++) {
    const d = ray((i + 0.5) / 300, i * 0.618);
    const [T] = strikes(k, [0, 0, 0, 1], d, sine(k, 0.05));
    if (T > 1) continue;
    const [p] = onwards(k, [0, 0, 0, 1], d, reach(k, T));
    const near = Math.min(
      ...[0, 1].map((m) => Math.hypot(along(lines[2 * m], p), along(lines[2 * m + 1], p))),
    );
    expect(near).toBeCloseTo(sine(k, 0.05), 7);
  }
});

test('the amplitude agrees with an integral of another kind, and its recursion with itself', () => {
  for (const { alpha, b, Z: expected } of gold.amplitudes)
    expect(Z(alpha, b)).toBeCloseTo(expected, 8);
  for (const b of [0.25, 0.35, 0.5])
    for (const { alpha, Z: value } of amplitude(b, 60).filter((_, i) => i % 9 === 0))
      if (alpha < 2.6) expect(value / Z(alpha, b)).toBeCloseTo(1, 5);
});
