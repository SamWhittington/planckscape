/** Where lanterns are seen, against what special relativity and the redshift between bodies at rest say. */
import { describe, expect, test } from 'vitest';
import { dot, plus, unit, upright } from '../../causal/motion';
import { Still, type Walker } from '../../causal/still';
import type { Stage } from '../../gpu/stage';
import type { Vec3 } from '../../kernel/types';
import { chance } from '../../maths/random';
import { frequency, Lanterns, root, type Image } from './lanterns';
import type { Lantern } from './swarm';

const name = () => '';
const flat = new Still({ inner: 'centre', size: 3, cell: 5, reach: 400, name });
const hole = new Still({ law: [1, 0, 0, 0], even: 9, cell: 6, name });

/** A lantern that always hangs at a radius in a direction. */
const hung = (space: Still, r: number, n: Vec3): Lantern => {
  const line: number[] = [];
  for (let t = -300; t < 120; t += 0.5) {
    const m = space.load([0, 0, r, t, 1, 0, ...n, 0, 0, 0]);
    const [X, T] = space.at(m);
    line.push(T, X, m.E, m.p, Math.abs(m.E) * t);
  }
  return { id: 0, n, line: new Float64Array(line) };
};
function see(space: Still, m: Walker, lanterns: Lantern[]): Image[] {
  const all = new Lanterns({ resting: true, invalidate() {} } as unknown as Stage);
  all['swarm'] = { near: () => ({ lanterns, whole: true }) } as never;
  all.sight.look(space, m, true);
  return all.see(space, m, null);
}

test('the root of a cubic is found where it is, and that of a line too', () => {
  const x = [0, 0.1, 0.25, 0.4, 0.6];
  const y = (t: number) => (t - 0.31) * (t + 2) * (t - 3);
  const [at, steep] = root(x, new Float64Array(x.map(y)), 3);
  expect(at).toBeCloseTo(0.31, 6);
  expect(steep).toBeCloseTo(2.31 * -2.69, 2);
  const gaps = new Float64Array([NaN, NaN, -1, 2, NaN]);
  expect(root(x, gaps, 3)[0]).toBeCloseTo(0.3, 7);
});

test('the frequency for a body that falls is that of the metric, also next to a horizon', () => {
  for (const [r, E, e, n] of [[6, 1, 1, 0.2], [2.5, 0.8, 1.3, 0.05], [1.5, 0.3, 0.9, 0.4]]) {
    const f = 1 - 2 / r;
    const [p, q] = [-Math.sqrt(E * E - f * n), -Math.sqrt(e * e - f)];
    expect(frequency([E, p], [e, q], n)).toBeCloseTo((E * e - p * q) / f, 9);
  }
  // At the horizon itself the metric gives nothing by nothing; the limit is known from both sides.
  const at = (r: number) => {
    const f = 1 - 2 / r;
    return frequency([1, -Math.sqrt(1 - 0.1 * f)], [1.2, -Math.sqrt(1.44 - f)], 0.1);
  };
  expect(at(2)).toBeCloseTo((at(2.0001) + at(1.9999)) / 2, 6);
}); // prettier-ignore

describe('in flat space', () => {
  const random = chance(4).uniform;
  const way = (): Vec3 => unit([random() - 0.5, random() - 0.5, random() - 0.5]);
  test('each is seen where aberration puts it, as red or blue as Doppler says', () => {
    const misses: number[] = [];
    const radii = [2, 5, 9, 15];
    for (const r0 of radii)
      for (let k = 0; k < 6; k++) {
        const own = Array.from({ length: 10 }, () => ({ r: 2 + 14 * random(), n: way() }));
        const turn: Vec3 = [0, (random() - 0.5) * r0, (random() - 0.5) * r0];
        const m = flat.load([0, 0, r0, 3, 1, 1.2 * (random() - 0.5), 1, 0, 0, ...turn]);
        // The four-velocity, in the axes of space.
        const { V } = upright(m, r0);
        const u = plus(V, m.n, m.p);
        const g = Math.sqrt(1 + dot(u, u));
        expect(g).toBeCloseTo(m.E, 9);
        for (const { r, n } of own) {
          const images = see(flat, m, [hung(flat, r, n)]);
          expect(images).toHaveLength(1);
          const d = unit(plus(plus([0, 0, 0], n, r), m.n, -r0));
          const s = dot(d, u);
          const blue = g + s;
          // The window shows directions for somebody who goes up or down with the traveller.
          const seen = unit(plus(d, u, 1 + s / (1 + g)));
          expect(Math.abs(images[0].shift / blue - 1)).toBeLessThan(0.012);
          // Two boosts, first upwards and then sideways, differ from one by a turn, and that is known.
          const up = plus([0, 0, 0], m.n, m.p / Math.hypot(1, Math.hypot(...V)));
          const h = Math.sqrt(1 + dot(up, up));
          const first = unit(plus(d, up, 1 + dot(d, up) / (1 + h)));
          const w = Math.sqrt(1 + dot(V, V));
          const both = unit(plus(first, V, 1 + dot(first, V) / (1 + w)));
          expect(Math.acos(Math.min(1, dot(images[0].way, both)))).toBeLessThan(2e-3);
          expect(dot(both, seen)).toBeGreaterThan(0.9);
          // A ball looks round however it moves, and smaller where it is bluer.
          const size = Math.min(
            0.09,
            (0.055 * 3) / Math.hypot(...plus(plus([0, 0, 0], n, r), m.n, -r0)) / blue,
          );
          misses.push(...images[0].size.map((x) => Math.abs(x / size - 1)));
        }
      }
    misses.sort((a, b) => a - b);
    expect(misses[misses.length >> 1]).toBeLessThan(0.01);
    // Straight ahead and behind it is known less well.
    expect(misses[Math.floor(0.95 * misses.length)]).toBeLessThan(0.12);
  });
});

describe('round a hole', () => {
  test('light between two who hang is as red as their heights say, whichever way it takes', () => {
    for (const [r0, r] of [[6, 12], [12, 6], [4, 3.2], [10, 2.3]]) {
      const m = hole.load([0, 0, r0, 10, 1, 0, 1, 0, 0, 0, 0, 0]);
      const images = see(hole, m, [hung(hole, r, unit([-1, 0.4, 0.3])), hung(hole, r, unit([0.3, 1, 0]))]);
      // One directly, and one round the other side.
      expect(images.length).toBeGreaterThanOrEqual(4);
      const red = Math.sqrt((1 - 2 / r) / (1 - 2 / r0));
      // Light that all but circles the hole is known less well: it is faint, and its colour by a few per cent.
      const misses = images.map(({ shift }) => Math.abs(shift / red - 1)).sort((a, b) => a - b);
      expect(misses[misses.length >> 1]).toBeLessThan(0.02);
      expect(misses.at(-1)).toBeLessThan(0.08);
    }
  }); // prettier-ignore

  test('a lantern behind it is stretched along the ring of light, and its image lies where the light goes', () => {
    const m = hole.load([0, 0, 10, 10, 1, 0, 1, 0, 0, 0, 0, 0]);
    const n = unit([-1, 0.1, 0]);
    const [near, far] = see(hole, m, [hung(hole, 10, n)]).sort((a, b) => b.size[1] - a.size[1]);
    expect(near.size[1] / near.size[0]).toBeGreaterThan(3);
    for (const image of [near, far]) {
      const psi = Math.acos(dot(image.way, m.n));
      const sweep = dot(image.way, [0, 1, 0]) > 0 ? Math.acos(dot(n, m.n)) : 2 * Math.PI - Math.acos(dot(n, m.n)); // prettier-ignore
      let [before, found] = [[10, 0], NaN];
      hole.look(m, psi, (r, angle) => {
        if (before[1] < sweep && angle >= sweep)
          found = before[0] + ((r - before[0]) * (sweep - before[1])) / (angle - before[1]);
        before = [r, angle];
      });
      expect(Math.abs(found - 10)).toBeLessThan(0.15);
    }
  });
});
