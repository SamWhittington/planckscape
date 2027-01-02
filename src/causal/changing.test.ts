import { describe, expect, test } from 'vitest';
import data from '../../oracles/penrose.json';
import type { Vec2 } from '../kernel/types';
import { Cosmos } from './cosmos';
import { Falling, type Story } from './falling';
import type { Space, Traveller } from './space';
import { passing, Star } from './star';
import { Wave } from './wave';

/** Mass that falls in until v = 6, rests until 10, and is carried off as by Hawking's radiation. */
const dying = (rate: number, core?: number): Story => {
  const closes = 10 + 1 / (3 * rate);
  const mass = (v: number) => {
    if (v <= 0 || v >= closes) return 0;
    return v < 6 ? (v / 6) ** 2 * (3 - v / 3) : v < 10 ? 1 : Math.cbrt(1 - 3 * rate * (v - 10));
  };
  const gain = (v: number) => {
    if (v <= 0 || v >= closes - 1e-6) return 0;
    return v < 6 ? (v / 6) * (1 - v / 6) : v < 10 ? 0 : -rate / mass(v) ** 2;
  };
  const knots = (u: number): Vec2[] => [[-14, 0.1], ...(core ? [] : [[u, 0.26] as Vec2]), [0, 0.42], [6, 0.51], [closes, 0.72], [closes + 60, 0.92]]; // prettier-ignore
  return {
    mass,
    gain,
    turns: [0, 6, 10, closes],
    core,
    closes: core ? undefined : closes,
    last: closes + 100,
    knots,
  };
};
const pour = (rate: number, bare: boolean): Story => ({
  mass: (v) => (v <= 0 ? 0 : Math.min(1, rate * v)),
  gain: (v) => (v > 0 && v < 1 / rate ? rate : 0),
  turns: [0, 1 / rate],
  bare: bare ? 1 / rate : undefined,
  last: 170,
  knots: (u) => [[-12, 0.12], ...(bare ? [] : [[u, 0.26] as Vec2]), [0, 0.36], [1 / rate, 0.58], [1 / rate + 70, 0.88]], // prettier-ignore
});
const wave = new Wave([{ strength: 0.16371, at: 5, wide: 2.2 }, { strength: 0.08, at: 12.5, wide: 1.6 }]); // prettier-ignore
const spaces: [string, Space, number[][]][] = [
  ['a star', new Star(), [[0, 0, 15, -9], [0, 0, 6, 1], [0, 0, 1.5, 3]]],
  ['a hole that evaporates', new Falling(dying(0.008))   , [[0, 0, 9, -8], [0, 0, 1, 20], [0, 0, 5, 50]]],
  ['a smooth core', new Falling(dying(0.009, 0.5))   , [[0, 0, 8, -8], [0, 0, 1, 12], [0, 0, 0.5, 30]]],
  ['a bare singularity', new Falling(pour(0.051, true))   , [[0, 0, 11, -6], [0, 0, 4, 18]]],
  ['a hidden one', new Falling(pour(0.1, false))   , [[0, 0, 11, -6], [0, 0, 1, 15]]],
  ['a wave', wave   , [[0, 0, 0.4, 8.4], [0, 0, 6, 14], [0, 0, 9, 13]]],
  ['our universe', new Cosmos()   , [[0, 0, 1, 20], [0, 0, 30, 40]]],
]; // prettier-ignore
const at = (place: number[], speed = 0): number[] => [...place, speed, 0, 1, 0, 0, 0, 0, 0];

describe.each(spaces)('the diagram of %s', (_, S, places) => {
  const look = (m: Traveller) => S.at(m);
  test('nobody outruns light, and the numbers of a traveller bring them back', () => {
    for (const place of places)
      for (const push of [0, 0.2, -0.2]) {
        const m = S.load(at(place));
        const back = S.load(S.save(m));
        expect(Math.hypot(look(back)[0] - look(m)[0], look(back)[1] - look(m)[1])).toBeLessThan(1e-6); // prettier-ignore
        const slow = S instanceof Cosmos ? 0.1 : 0.2;
        for (let i = 0, was = look(m); i < 120 && !m.end; i++) {
          S.go(m, slow, push ? (m) => [push * m.n[0], push * m.n[1], 0.1] : undefined);
          const now = look(m);
          if (m.end) break;
          expect([m.r, ...now].every(Number.isFinite)).toBe(true);
          expect(Math.abs(now[0] - was[0])).toBeLessThan(1.01 * (now[1] - was[1]) + 3e-3);
          was = now;
        }
      }
  });
  test('light runs at 45 degrees', () => {
    for (const place of places)
      for (const psi of [0, 0.7, 1.6, 2.6, 3, Math.PI]) {
        let was: Vec2 | undefined;
        let [radius, turned] = [0, 0];
        S.look(S.load(at(place)), psi, (r, turn, now) => {
          // At the centre its direction changes within a step.
          if (was && Math.min(r, radius) > 0.25 && Math.abs(turn - turned) < 0.7) {
            const [dx, dt] = [Math.abs(was[0] - now[0]), was[1] - now[1]];
            expect(dx, `${place} ${psi}`).toBeLessThan(1.02 * dt + 6e-3);
            if (psi === 0 || psi === Math.PI) expect(Math.abs(dx - dt)).toBeLessThan(1e-2);
          }
          [was, radius, turned] = [now, r, turn];
        });
      }
  });
  test('a place leads to an event, and back', () => {
    for (const place of places) {
      const x = look(S.load(at(place)));
      const m = S.put(x);
      if (!m) continue;
      expect(Math.hypot(look(m)[0] - x[0], look(m)[1] - x[1])).toBeLessThan(2e-3);
    }
  });
  test('whatever the numbers are, somebody is there', () => {
    for (const x of [-1e3, 0, 1e3])
      for (const y of [-1e3, 0, 1e3]) {
        const m = S.load([99, -99, x, y, x, y, x, 0, 0, y, x, 1]);
        expect([m.r, ...look(m)].every(Number.isFinite)).toBe(true);
      }
  });
  test('its drawing is whole', () => {
    const { bands, lines, box, words } = S.draw();
    expect(lines.flatMap((l) => l.points).flat().every(Number.isFinite)).toBe(true); // prettier-ignore
    for (const { rows, tone } of bands)
      for (const [V, low, high] of rows)
        expect(high - low, `${tone} at ${V}`).toBeGreaterThan(-2e-3);
    expect(box[1] - box[0]).toBeGreaterThan(0.3);
    expect(words.length).toBeGreaterThan(0);
  });
});

test('a star passes its horizon, and its last light leaves the centre, when dust says so', () => {
  expect(passing(1)).toBeCloseTo(data.dust.passes, 9);
  expect(passing(2)).toBeCloseTo(data.dust.last, 9);
  const S = new Star();
  expect(S.surface(passing(1.7))).toBeCloseTo(2 * 1.7 ** 2, 9);
  // Its light fades by a factor e in every 4 M (Ames and Thorne 1968).
  const far = 12 + 2 * Math.log(5);
  const [a, b] = [24, 28].map((t) => S.look(S.load(at([0, 0, 12, far + t])), Math.PI).E);
  expect(Math.log(b / a)).toBeCloseTo(1, 1);
});

test('the last light before a hole that evaporates', () => {
  const S = new Falling(dying(0.008));
  const last = S.draw().lines.find((l) => l.kind === 'horizon')!.points[0];
  // The name of the horizon is a knot of the drawing, at 0.26.
  expect((last[1] - last[0]) / 2).toBeCloseTo(0.26, 6);
  expect(S['horizon']).toBeCloseTo(data.evaporation.last, 4);
});

test('light that is poured slowly leaves its singularity bare', () => {
  const S = new Falling(pour(data.bare.mu, true));
  const first = S['beams'].at(-1)!.r;
  const v = 1 / data.bare.mu;
  const i = Math.round(((v + 40) / 210) * 1400);
  const moment = -40 + (210 * i) / 1400;
  expect(moment / first[i]).toBeCloseTo(data.bare.slope, 1);
  expect(first[1400]).toBeGreaterThan(20);
});

describe('a wave that falls in on itself', () => {
  const one = (strength: number, cells = 900) => new Wave([{ strength, at: 5, wide: 2.2 }], cells, 14); // prettier-ignore
  test.each(data.wave.curvature)('of strength %f is as strongly curved as by another method', (strength, curvature) => {
    expect(one(strength).knot.curvature / curvature).toBeCloseTo(1, 2);
  }); // prettier-ignore
  test.each(data.wave.mass)('of strength %f leaves a hole of the same mass', (strength, mass) => {
    const w = one(strength);
    expect(w.hole).toBe(true);
    expect(Math.abs(w.mass / mass - 1)).toBeLessThan(0.03);
  });
  test('becomes a hole at the same strength', () => {
    let [low, high] = [0.16, 0.168];
    for (let i = 0; i < 14; i++) {
      const middle = (low + high) / 2;
      if (one(middle, 600).hole) high = middle;
      else low = middle;
    }
    expect(low).toBeCloseTo(data.wave.critical, 4);
  });
  test('converges with the second order', () => {
    const [a, b, c] = [300, 600, 1200].map((n) => one(0.14, n).knot.curvature);
    expect(Math.log2(Math.abs((a - b) / (b - c)))).toBeGreaterThan(1.7);
  });
  test('grows in echoes, as Choptuik found', () => {
    // Just below the threshold the curvature goes as the distance from it to the power −2 × 0.374, with a
    // wiggle that comes back after 3.4453 / (2 × 0.374) = 4.61 in the logarithm.
    const find = (n: number) => (strength: number) =>
      new Wave([{ strength, at: 5, wide: 2.2 }], n, 10);
    const f = find(700);
    let [low, high] = [0.1638, 0.164];
    for (let i = 0; i < 30; i++) {
      const middle = (low + high) / 2;
      if (f(middle).hole) high = middle;
      else low = middle;
    }
    const grown = (x: number) => Math.log(f(low * (1 - Math.exp(x))).knot.curvature);
    const near = Math.log(3e-4);
    expect((grown(near - 4.61) - grown(near)) / 4.61).toBeCloseTo(0.748, 1);
    const wiggle = Array.from({ length: 29 }, (_, i) => -3.5 - i / 3).map((x) => [x, grown(x) + 0.748 * x]); // prettier-ignore
    const tops = wiggle.filter(([, y], i) => i && i < 28 && y > wiggle[i - 1][1] && y >= wiggle[i + 1][1]); // prettier-ignore
    expect(tops[0][0] - tops.at(-1)![0]).toBeGreaterThan(4.1);
    expect(tops[0][0] - tops.at(-1)![0]).toBeLessThan(5.1);
  });
  test('a late one hides the light of the first, or not, and never changes its collapse', () => {
    const two = (strength: number) =>
      new Wave([{ strength: 0.1638759 * 0.999, at: 5, wide: 2.2 }, { strength, at: 12.5, wide: 1.6 }]); // prettier-ignore
    const [weak, middling, strong] = [0.02, 0.08, 0.15].map(two);
    expect([weak, middling, strong].map((w) => w.hole)).toEqual([false, true, true]);
    expect(middling.horizon).toBeGreaterThan(middling.knot.at);
    expect(strong.horizon).toBeLessThan(strong.knot.at);
    expect(strong.knot).toEqual(weak.knot);
  });
});

test('our universe has the age and the horizons that its numbers give', () => {
  const S = new Cosmos();
  expect(S.now.time).toBeCloseTo(data.universe.age, 3);
  expect(S.clear.time).toBeCloseTo(data.universe.clear, 7);
  expect(S.now.eta).toBeCloseTo(data.universe.seen, 2);
  expect(S.end - S.now.eta).toBeCloseTo(data.universe.reach, 2);
});
