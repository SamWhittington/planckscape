import { expect, test } from 'vitest';
import gold from '../../../oracles/trees.json';
import type { Vec3 } from '../../kernel/types';
import { move } from '../../maths/lorentz';
import { chance } from '../../maths/random';
import { exponent, foretold, hits } from './circles';
import { spinor, within } from './kernel';
import { DUIJVESTIJN, MORON, network } from './rectangle';
import { all, busiest, placed, tile, turnedTo } from './smith';
import { rootedMaps } from './view';
import { gammaOf, sew, sewn, walk } from './walk';

test('the walk has the law of two motions that are kept in a quadrant, at half its time and at a quarter', () => {
  const n = 4000;
  const steps = 128;
  for (const { c, L, LL, LR } of gold.half)
    for (const time of [1 / 2, 1 / 4]) {
      const samples = Array.from({ length: n }, (_, i) => {
        const w = walk(gammaOf(c), steps, i + 1);
        const size = Math.sqrt(4 * time * (1 - time));
        const [l, r] = [w.L[time * steps] / size, w.R[time * steps] / size];
        return [l, l * l, l * r];
      });
      [L, LL, LR].forEach((expected, k) => {
        const mean = samples.reduce((s, x) => s + x[k], 0) / n;
        const spread = Math.sqrt(samples.reduce((s, x) => s + (x[k] - mean) ** 2, 0)) / n;
        // At a quarter the clock on the sphere runs in steps: 1 % more.
        const slack = 4 * spread + (time < 0.5 ? 0.01 * expected : 0);
        expect(Math.abs(mean - expected), `c = ${c}, ${time}, ${k}`).toBeLessThan(slack);
      });
    }
});

test('its steps have the variance of time, and the correlation that belongs to the matter', () => {
  for (const c of [-20, -2, 0, 0.8]) {
    const steps = 2 ** 16;
    const { L, R } = walk(gammaOf(c), steps, 5);
    const sum = [0, 0, 0];
    for (let k = 0; k < steps; k++) {
      const [a, b] = [L[k + 1] - L[k], R[k + 1] - R[k]];
      [a * a, b * b, a * b].forEach((x, i) => (sum[i] += x));
    }
    expect(sum[0]).toBeCloseTo(1, 1);
    expect(sum[1]).toBeCloseTo(1, 1);
    expect(sum[2]).toBeCloseTo(-Math.cos((Math.PI * gammaOf(c) ** 2) / 4), 1);
  }
});

test('all words give all maps, each as often as it has trees', () => {
  for (const { edges, rooted } of gold.maps) expect(rootedMaps(edges)).toBeCloseTo(rooted, 6);
});

test('two sewn trees are a sphere, and each edge has a place in one of them', () => {
  for (const seed of [1, 2, 3]) {
    const m = sew(walk(gammaOf(0), 2 ** 14, seed), 2048, 2);
    expect(m.vertices - m.edges + m.faces).toBe(2);
    expect(m.kind.filter((k) => k === 0).length).toBe(m.vertices - 1);
    expect(m.kind.filter((k) => k === 1).length).toBe(m.faces - 1);
    expect([m.from, m.to, m.left, m.right, m.closed].every((l) => l.every((x) => x >= 0))).toBe(
      true,
    );
  }
  // One edge up in the first tree and down again; and one in the second, which makes a loop.
  expect([...sewn([0, 1]).to]).toEqual([1]);
  expect([...sewn([2, 3]).to]).toEqual([0]);
});

test('the squares of Moroń and of Duijvestijn come out of their networks', () => {
  for (const code of [MORON, DUIJVESTIJN]) {
    const { map, poles, sides } = network(code);
    const { sizes, gap, current } = tile(map, poles);
    const width = code[0].reduce((a, b) => a + b);
    sizes.forEach((s, i) => expect((s * width) / (2 * Math.PI)).toBeCloseTo(sides[i], 9));
    expect(gap).toBeLessThan(1e-12);
    expect(width / current).toBeCloseTo(code === MORON ? 32 : 112, 9);
  }
});

test('every point of the cylinder lies in one square', () => {
  const map = sew(walk(gammaOf(0), 2 ** 14, 7), 2048, 2);
  const { sizes, up, round, height } = tile(map, [busiest(map, 0.2), busiest(map, 0.7)]);
  const [low, high] = [spinor([0, 0, -1]), spinor([0, 0, 1])];
  const corners = Array.from(sizes, (s, e) => spinor(placed(up[e] - s / 2, round[e] - s / 2)));
  const [bottom, top] = [
    height.reduce((a, b) => Math.min(a, b)),
    height.reduce((a, b) => Math.max(a, b)),
  ];
  const die = chance(3);
  for (let k = 0; k < 300; k++) {
    const u = spinor(placed(bottom + (top - bottom) * die.uniform(), 6.3 * die.uniform()));
    const inside = corners.filter((c, e) => {
      const [x, y] = within(u, c, low, high);
      const z = y < sizes[e] / 2 - Math.PI ? y + 2 * Math.PI : y;
      return x >= 0 && x < sizes[e] && z >= 0 && z < sizes[e];
    });
    expect(inside.length).toBe(1);
  }
});

test('with other poles the sphere stays, the better the finer its map', () => {
  const shift = (size: number) => {
    const moved = [11, 12, 13, 14].flatMap((seed) => {
      const map = sew(walk(gammaOf(-2), 2 ** 17, seed), size, 2 ** 15 / size);
      const [first, ...others] = [[0.05, 0.5], [0.2, 0.7], [0.35, 0.9]].map(([a, b]) => {
        const t = tile(map, [busiest(map, a), busiest(map, b)]);
        const p = all(t);
        return move(t.map, p, p);
      }); // prettier-ignore
      return others.map((p) => {
        move(turnedTo(p, first), p, p);
        const d = Array.from({ length: map.edges }, (_, i) => Math.hypot(...[0, 1, 2].map((k) => p[3 * i + k] - first[3 * i + k]))); // prettier-ignore
        return d.sort((a, b) => a - b)[map.edges >> 1];
      });
    });
    return (moved.reduce((a, b) => a + b) / moved.length) * (180 / Math.PI);
  };
  const [coarse, fine] = [shift(512), shift(32768)];
  expect(coarse).toBeLessThan(15);
  expect(fine).toBeLessThan(0.6 * coarse);
});

test('circles meet as many tiles as Knizhnik, Polyakov and Zamolodchikov say', () => {
  for (const { c, power } of gold.kpz) {
    expect(foretold(c)).toBeCloseTo(power, 12);
    if (c !== -7 && c !== 0) continue;
    const { value, error } = exponent(Array.from({ length: 120 }, (_, i) => hits(c, i)));
    console.info(
      `c = ${c}: ${value.toFixed(4)} ± ${error.toFixed(4)}, foretold ${power.toFixed(4)}`,
    );
    expect(error).toBeLessThan(0.04);
    expect(Math.abs(value - power)).toBeLessThan(3 * error);
  }
});

test('places in a square survive the way to the ball and back', () => {
  const die = chance(9);
  for (let k = 0; k < 200; k++) {
    const p = (): Vec3 => placed(3 * die.normal(), 6 * die.uniform());
    const [low, high, c] = [p(), p(), p()].map(spinor);
    const [x, y] = within(c, c, low, high);
    expect(Math.hypot(x, y)).toBeLessThan(1e-12);
  }
});
