import { expect, test } from 'vitest';
import gold from '../../../oracles/globe.json';
import type { Vec2 } from '../../kernel/types';
import { empty, response } from './kernel';
import { arrivals, critical, crossing, reaching } from './rays';
import { DAMP, frequency, MODES, PLACES, respond, section, WAVES } from './wave';

const size = ([re, im]: readonly number[]) => Math.hypot(re, im);
const apart = (a: readonly number[], b: readonly number[]) => size([a[0] - b[0], a[1] - b[1]]);

test('the response with a hole, and without one (oracles/globe.py)', () => {
  for (const { hole, l, w, G } of gold.answer)
    expect(
      apart(response(l, w as unknown as Vec2, hole), G) / (size(w) ** 3 + l ** 3),
      `hole ${hole}, l ${l}, w ${w}`,
    ).toBeLessThan(1e-7);
  for (const { l, w, G } of gold.empty)
    expect(apart(empty(l, w as unknown as Vec2), G) / size(G)).toBeLessThan(1e-11);
});

test('a small hole is not felt by waves that pass far outside', () => {
  const w: Vec2 = [30, 0.5];
  const miss = (hole: number) => apart(response(60, w, hole), empty(60, w));
  expect(miss(0.02) / size(empty(60, w))).toBeLessThan(2e-7);
  // What is left is the pull of its mass, so half the mass does half.
  expect(miss(0.02) / miss(0.01)).toBeCloseTo(2, 1);
});

test('rays: angles, times and the photon sphere (oracles/globe.py)', () => {
  for (const { hole, b } of gold.photon) expect(critical(hole)).toBeCloseTo(b, 12);
  for (const { hole, turns, b, time } of gold.rays) {
    const ray = reaching(turns * Math.PI, hole);
    expect(ray.b).toBeCloseTo(b, 9);
    expect(ray.time).toBeCloseTo(time, 8);
  }
  // Those that hardly dip in go to the other side, and take as long as along the edge.
  const flat = crossing(1.9999, 0.3);
  expect(flat.angle).toBeCloseTo(Math.PI, 3);
  expect(flat.time).toBeCloseTo(Math.PI, 3);
  expect(flat.at(1)[0]).toBeCloseTo(0, 12);
});

test('no ray through the space is faster than the edge', () => {
  for (const hole of [0.1, 0.3, 1.2])
    for (const away of [0.3, 1.5, 2.5, Math.PI]) {
      const all = arrivals(away, hole, 14);
      expect(all[0].b).toBe(1);
      for (const { when, b } of all) if (b < 1) expect(when).toBeGreaterThan(away);
    }
  expect(arrivals(2, 0, 14).every(({ b }) => b === 1)).toBe(true);
});

const table = (hole: number, pitch: number) => {
  const G = new Float32Array(4 * WAVES * MODES);
  for (let l = 0; l < pitch + 42; l++)
    for (let j = 0; j < WAVES; j++)
      G.set(response(l, [frequency(j, pitch), DAMP], hole), 4 * (l * WAVES + j));
  return G;
};
const G = table(0.3, 80);
const field = new Float32Array(2 * PLACES);

test('the wave on the globe, against finer steps and another method (oracles/globe.py)', () => {
  for (const { time, mean, wave } of gold.waves.at) {
    const own = respond(G, 80, time, field);
    // Before anything has come out of the space, the wave is a hundredth of what it will be.
    const share = mean / 1.5e7;
    expect(Math.abs(own / 1.5e7 - share)).toBeLessThan(1e-3);
    gold.waves.angles.forEach((angle, i) => {
      const at = (angle / Math.PI) * (PLACES - 1);
      const [k, part] = [Math.floor(at), at % 1];
      const here = [0, 1].map((m) => field[2 * k + m] * (1 - part) + field[2 * k + 2 + m] * part);
      const miss =
        apart(
          here,
          wave[i].map((x) => x * mean),
        ) / 1.5e7;
      expect(miss, `time ${time}, angle ${angle}`).toBeLessThan(0.005);
    });
  }
});

test('the ring in the lens: another program, and rays that know no wave', () => {
  for (const { time, off, size: wide, s } of gold.rings['0.3']) {
    respond(G, 80, time, field);
    const { peak, light } = section(field, Math.PI - off, 80, wide);
    expect(peak).toBeCloseTo(Math.abs(s), 2);
    if (off) expect(light.indexOf(Math.max(...light)) < light.length / 2).toBe(s < 0);
    const now = arrivals(Math.PI - off, 0.3, 14).filter((a) => Math.abs(a.when - time) < 0.02);
    expect(Math.min(...now.map((a) => Math.abs(a.b - peak)))).toBeLessThan(0.01);
  }
});
