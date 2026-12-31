import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import gold from '../../../oracles/bounce.json';
import { js32 } from '../../kernel/js32';
import { eye, trace } from '../../light/kerr';
import * as kernel from './kernel';
import { surface } from './penrose';
import { ALPHA, metric, placeOf, space, timeAt } from './space';

const { earlier, falling, lag, lags, radius, river, source } = kernel;
/** The kernel, in the space of a star of this mass. */
const around = (mass: number, k = kernel) => {
  const room = space(mass);
  k.lags.splice(0, k.lags.length, ...room.lags);
  return (c: number, time: number, steps = 260) =>
    k.source(c, time, room.a, room.ends, room.horizons !== null, steps);
};

test('horizons, least radius and curvature are those of the paper (oracles/bounce.py)', () => {
  expect(ALPHA).toBeCloseTo(gold.alpha, 12);
  for (const h of gold.holes) {
    const { a, turn, horizons } = space(h.M);
    expect(horizons![0] * h.M).toBeCloseTo(h.inner, 10);
    expect(horizons![1] * h.M).toBeCloseTo(h.outer, 10);
    expect(turn * h.M).toBeCloseTo(h.turn, 12);
    // The river has the speed of light at the horizons, and stops where the star turns.
    for (const r of horizons!) expect(river(1 / r, a)).toBeCloseTo(1, 9);
    expect(river(1 / turn, a)).toBeLessThan(1e-7);
    expect(metric(h.ring / h.M, a) / (h.ring / h.M) ** 2).toBeCloseTo(1 / h.shadow ** 2, 12);
  }
  expect(space(0.83).horizons).toBeNull();
  expect(space(0.832).horizons).not.toBeNull();
});

test('the surface of the star falls freely, and the slider meets its radius', () => {
  const room = space(1.7);
  for (const s of [-1, -0.4, 0.1, 0.9]) {
    const [t, h] = [timeAt(s, room), 1e-5];
    const speed = (radius(t + h, room.a) - radius(t - h, room.a)) / (2 * h);
    expect(Math.abs(speed)).toBeCloseTo(river(1 / radius(t, room.a), room.a), 7);
    expect(falling(radius(t, room.a), room.a)).toBeCloseTo(Math.abs(t), 12);
    expect(placeOf(radius(t, room.a), room)).toBeCloseTo(Math.abs(s), 9);
  }
  expect(radius(timeAt(1, room), room.a)).toBeCloseTo(room.far, 10);
});

test('the difference of the two times has the slope that the metric says', async () => {
  await fc.assert(
    fc.property(
      fc.double({ min: 0.86, max: 10, noNaN: true }),
      fc.double({ min: 0.02, max: 0.98, noNaN: true }),
      (mass, share) => {
        // prettier-ignore
        const { a, ends, lags: series } = space(mass);
        lags.splice(0, lags.length, ...series);
        const r = ends[0] + share * (ends[1] - ends[0]);
        const h = 1e-5 * (ends[1] - ends[0]) * (1 - share);
        const slope = (lag(r + h, ends) - lag(r - h, ends)) / (2 * h);
        expect(slope / ((2 * river(1 / r, a)) / metric(r, a))).toBeCloseTo(1, 4);
      },
    ),
  );
});

describe('light, against an integration that knows only the metric', () => {
  test.each([
    ['64', kernel],
    ['32', js32<typeof kernel>('src/views/bounce/kernel.ts')],
  ])('comes from where it should, in %s bits', (_, k) => {
    const errors: number[] = [];
    for (const c of gold.rays) {
      const [angle, energy, at, kind] = around(c.M, k)(c.c, c.time);
      const name = JSON.stringify(c);
      expect(kind, name).toBe(c.kind);
      if (c.kind === 0) continue;
      // The star at the edge of the horizon is too red to be seen; how red does not matter.
      if (c.energy! > 15) {
        expect(energy, name).toBeGreaterThan(10);
        continue;
      }
      errors.push(Math.abs(angle - c.angle!));
      expect(Math.abs(angle - c.angle!), name).toBeLessThan(0.02);
      expect(Math.abs(energy / c.energy! - 1), name).toBeLessThan(0.1);
      if (c.kind === 3) expect(at / c.at!, name).toBeCloseTo(1, 1);
    }
    errors.sort((a, b) => a - b);
    expect(errors.length).toBeGreaterThan(100);
    expect(errors[errors.length >> 1]).toBeLessThan(1e-4);
    expect(errors[Math.floor(0.9 * errors.length)]).toBeLessThan(2e-3);
  });

  test('without the quantum term it is that of the black hole of Schwarzschild', () => {
    const { a, ends } = space(1, 1e-9);
    for (const time of [-5, -2, -0.8])
      for (const c of [0.1, 0.5, 0.9]) {
        const r = radius(time, a);
        const look = [c, 0, Math.sqrt(1 - c * c)] as const;
        const [, , [x, y]] = trace(eye(r, Math.PI / 2, 0, 0, look, true), 0, 0, 1, 2, false, true, 6, 4000); // prettier-ignore
        const [angle, energy, , kind] = source(c, time, a, ends, true, 400);
        expect(kind).toBe(1);
        expect(energy).toBeCloseTo(eye(r, Math.PI / 2, 0, 0, look, true)[2][0], 6);
        expect(angle).toBeCloseTo(Math.atan2(y, x), 3);
      }
  });
});

test('through the star light goes straight: the time that it takes', () => {
  const { a } = space(1);
  // dη = dτ / R, by many small steps.
  for (const time of [-2, 0.1, 1.5]) {
    let far = 0;
    const then = earlier(time, 1.3, a, 8);
    const h = (time - then) / 4000;
    for (let i = 0; i < 4000; i++) far += h / radius(then + (i + 0.5) * h, a);
    expect(far).toBeCloseTo(1.3, 3);
  }
});

test('in the conformal diagram the star is slower than light and crosses every horizon', () => {
  const room = space(1);
  const way = Array.from({ length: 200 }, (_, i) => surface(room, timeAt(i / 99.5 - 1, room)));
  way.slice(1).forEach(([x, y], i) => {
    const [p, q] = way[i];
    expect(y).toBeGreaterThan(q);
    expect(Math.abs(x - p)).toBeLessThan((y - q) * (1 + 1e-6));
  });
  const [low, high] = room.horizons!;
  const Q = (r: number) => surface(room, -falling(r, room.a)).reduce((x, y) => y - x) / 2;
  for (const [r, line] of [
    [high * (1 + 1e-9), 1],
    [low * (1 - 1e-9), 2],
  ])
    // prettier-ignore
    expect(Math.abs(Q(r) - line)).toBeLessThan(0.06);
});
