import { expect, test } from 'vitest';
import gold from '../../../oracles/trees.json';
import type { Vec3 } from '../../kernel/types';
import { crowded, move } from '../../maths/lorentz';
import { chance } from '../../maths/random';
import { exponent, foretold, hits } from './circles';
import { spinor, within } from './kernel';
import { DUIJVESTIJN, MORON, network } from './rectangle';
import { Slide } from './slide';
import {
  all,
  busiest,
  gridOf,
  marks,
  network as net,
  NONE,
  placed,
  tile,
  turnedTo,
  type Contact,
  type Tiling,
} from './smith';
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

/** All rectangles of a tiling: middle, width, and height by width. */
const rectangles = ({ up, round, sizes, pieces }: Tiling) => [
  ...Array.from(sizes, (size, e) => ({ up: up[e], round: round[e], size, tall: 1 })),
  ...pieces,
];
/** Places of the cylinder that do not lie in exactly one rectangle; and the area of all by that of the cylinder. */
function faults(t: Tiling, die: ReturnType<typeof chance>): [number, number] {
  const list = rectangles(t).filter((r) => r.size > 0);
  const ends = list.flatMap((r) => [r.up - (r.size * r.tall) / 2, r.up + (r.size * r.tall) / 2]);
  const [low, high] = [ends.reduce((a, b) => Math.min(a, b)), ends.reduce((a, b) => Math.max(a, b))]; // prettier-ignore
  let wrong = 0;
  for (let k = 0; k < 120; k++) {
    // Half of the places near the pole that is touched.
    const way = k % 2 ? die.uniform() : 0.05 * die.uniform();
    const [x, f] = [low + (high - low) * way, 2 * Math.PI * die.uniform()];
    const held = list.filter((r) => {
      const d = f - r.round;
      const round = d - 2 * Math.PI * Math.round(d / (2 * Math.PI));
      return Math.abs(x - r.up) < (r.size * r.tall) / 2 && Math.abs(round) < r.size / 2;
    });
    if (held.length !== 1) wrong++;
  }
  const area = list.reduce((s, r) => s + r.size ** 2 * r.tall, 0);
  return [wrong, area / ((high - low) * 2 * Math.PI)];
}

test('a battery that touches a wire between its ends gives an exact tiling too, with two rectangles', () => {
  const die = chance(12);
  for (const matter of [-7, 0, 0.8]) {
    const map = sew(walk(gammaOf(matter), 2 ** 14, 4), 2048, 2);
    const high = busiest(map, 0.7);
    const ends = (e: number) => [map.from[e], map.to[e]];
    const edge = Array.from({ length: map.edges }, (_, e) => e).find(
      (e) => ends(e).includes(busiest(map, 0.2)) && map.from[e] !== map.to[e],
    )!;
    for (const part of [0.07, 0.5, 0.81]) {
      const t = tile(map, [{ edge, part }, high]);
      expect(t.pieces.map((p) => p.tall)).toEqual([part, 1 - part]);
      // Once round the pole: both currents together are all there is.
      expect(t.pieces[0].size + t.pieces[1].size).toBeCloseTo(2 * Math.PI, 9);
      expect(t.gap).toBeLessThan(1e-10);
      const [wrong, area] = faults(t, die);
      expect(area).toBeCloseTo(1, 10);
      expect(wrong).toBe(0);
    }
    // At its ends it is the tiling of the vertex there, and it gets there without a jump.
    for (const [part, v] of [
      [0, map.from[edge]],
      [1, map.to[edge]],
    ] as const) {
      // prettier-ignore
      const [at, near] = [tile(map, [v, high]), tile(map, [{ edge, part: Math.abs(part - 1e-6) }, high])];
      for (let e = 0; e < map.edges; e++)
        if (e !== edge) expect(Math.abs(at.sizes[e] - near.sizes[e])).toBeLessThan(2e-5);
    }
  }
});

test('a contact slides from vertex to vertex: each picture on the way is a tiling, and none jumps', () => {
  const die = chance(6);
  const path = walk(gammaOf(0), 2 ** 16, 10);
  const map = sew(path, 8192, 2);
  const first = tile(map, [busiest(map, 0.05), busiest(map, 0.5)]);
  const reference = marks(move(first.map, first.places, first.places));
  const slide = new Slide();
  slide.to({ ...map, grid: gridOf(map), reference, outlines: [] }, [0.2, 0.7]);
  const median = (list: number[]) => list.sort((a, b) => a - b)[list.length >> 1];
  let { places } = slide.seen!;
  let frames = 0;
  // The hand goes on while the contact is still on its way.
  for (const goal of [0.22, 0.25, 0.24, 0.31, 0.2]) {
    slide.aim([goal, 0.7]);
    for (let k = 0; slide.moving && (k < 6 || goal === 0.2); k++) {
      slide.step(1 / 60);
      frames++;
      const t = slide.seen!;
      const [wrong, area] = faults(t, die);
      expect(wrong).toBe(0);
      expect(area).toBeCloseTo(1, 9);
      // Half of all squares hardly move from one frame to the next.
      const moves = Array.from({ length: map.edges }, (_, e) => Math.hypot(...[0, 1, 2].map((i) => t.places[3 * e + i] - places[3 * e + i]))); // prettier-ignore
      expect(median(moves)).toBeLessThan(0.1);
      ({ places } = t);
    }
  }
  expect(frames).toBeGreaterThan(20);
  expect(slide.moving).toBe(false);
  // At rest nothing depends on the way there.
  const fresh = new Slide();
  fresh.to({ ...map, grid: gridOf(map), reference, outlines: [] }, [0.2, 0.7]);
  slide.seen!.places.forEach((x, i) => expect(x).toBeCloseTo(fresh.seen!.places[i], 12));
  const contacts: Contact[] = [busiest(map, 0.2), busiest(map, 0.7)];
  expect(slide.seen!.sizes).toEqual(tile(map, [contacts[0], contacts[1]]).sizes);
});

test('a contact that turns back takes the shortest way, and never the same wire twice', () => {
  const map = sew(walk(gammaOf(0), 2 ** 16, 10), 8192, 2);
  const first = tile(map, [busiest(map, 0.05), busiest(map, 0.5)]);
  const reference = marks(move(first.map, first.places, first.places));
  const slide = new Slide();
  slide.to({ ...map, grid: gridOf(map), reference, outlines: [] }, [0.2, 0.7]);
  const die = chance(4);
  for (let k = 0; k < 60; k++) {
    slide.aim([die.uniform(), 0.7]);
    const way = slide.ahead;
    expect(new Set(way).size).toBe(way.length);
    for (let i = 0; i < 1 + 4 * die.uniform(); i++) slide.step(1 / 120);
  }
  while (slide.moving) slide.step(1 / 60);
  expect(slide.seen!.pieces).toHaveLength(0);
});

test('both contacts may touch one wire: three rectangles, and still a tiling', () => {
  const die = chance(5);
  const map = sew(walk(gammaOf(0), 2 ** 14, 4), 2048, 2);
  const middle = busiest(map, 0.2);
  const edge = Array.from({ length: map.edges }, (_, e) => e).find(
    (e) => [map.from[e], map.to[e]].includes(middle) && map.from[e] !== map.to[e],
  )!;
  for (const [low, high] of [
    [0.2, 0.7],
    [0.85, 0.1],
    [0.45, 0.55],
  ]) {
    const t = tile(map, [
      { edge, part: low },
      { edge, part: high },
    ]);
    expect(t.pieces).toHaveLength(3);
    expect(t.pieces.reduce((sum, p) => sum + p.tall, 0)).toBeCloseTo(1, 12);
    expect(t.gap).toBeLessThan(1e-10);
    const [wrong, area] = faults(t, die);
    expect(area).toBeCloseTo(1, 10);
    expect(wrong).toBe(0);
  }
});

test('both contacts slide at once, none over one that stands if there is another way, and nothing is lost', () => {
  const die = chance(8);
  for (const matter of [0, 0.8]) {
    const map = sew(walk(gammaOf(matter), 2 ** 15, 10), 4096, 2);
    const first = tile(map, [busiest(map, 0.05), busiest(map, 0.5)]);
    const reference = marks(move(first.map, first.places, first.places));
    const slide = new Slide();
    slide.to({ ...map, grid: gridOf(map), reference, outlines: [] }, [0.2, 0.7]);
    const { start, to } = net(map);
    /** Whether every way from one vertex to another leads over this one. */
    const must = (over: number, from: number, goal: number) => {
      const seen = new Set([from]);
      for (const v of seen)
        for (let k = start[v]; k < start[v + 1]; k++) if (to[k] !== over) seen.add(to[k]);
      return !seen.has(goal);
    };
    // They change places, and then go wherever chance sends them; every other time one stands still.
    let high = 0.2;
    for (let n = 0; n < 50; n++) {
      if (n % 2) slide.stop();
      else if (n) high = die.uniform();
      slide.aim([n ? die.uniform() : 0.7, high]);
      const [way, its] = slide.routes;
      if (n % 2) {
        expect(its).toHaveLength(1);
        if (way.slice(1, -1).includes(its[0])) expect(must(its[0], way[0], way.at(-1)!)).toBe(true);
      }
      for (let k = 0; slide.moving && k < 25; k++) {
        slide.step(1 / 60);
        const { places, sizes, pieces, current } = slide.seen!;
        expect(places.every(Number.isFinite) && current > 0).toBe(true);
        // All squares and what is left of wires that are touched fill the cylinder, of the height one.
        const area = sizes.reduce((sum, x) => sum + x * x, 0) + pieces.reduce((sum, p) => sum + p.size ** 2 * p.tall, 0); // prettier-ignore
        expect(area / ((2 * Math.PI) ** 2 / current)).toBeCloseTo(1, 7);
      }
    }
  }
});

test('if the rest hangs by one point on what the battery feeds, the squares have their mean in the middle', () => {
  let found = 0;
  const die = chance(3);
  for (let seed = 1; seed < 6; seed++) {
    const map = sew(walk(gammaOf(0.8), 2 ** 15, seed), 4096, 2);
    const grid = gridOf(map);
    for (let k = 0; k < 60; k++) {
      const [a, b] = [busiest(map, die.uniform()), busiest(map, die.uniform())];
      if (a === b) continue;
      const { map: m, places, sizes } = tile(map, [a, b], undefined, grid);
      expect(m.every(Number.isFinite)).toBe(true);
      if (!crowded(places)) continue;
      const p = move(m, places, new Float64Array(places.length)).filter((_, i) => sizes[Math.floor(i / 3)] > NONE); // prettier-ignore
      // A handful of squares may lie in one place too.
      if (p.length < 300 || crowded(p)) continue;
      found++;
      const mean = [0, 1, 2].map((e) => p.reduce((sum, x, i) => sum + (i % 3 === e ? x : 0), 0) / (p.length / 3)); // prettier-ignore
      expect(Math.hypot(...mean)).toBeLessThan(1e-4);
    }
  }
  expect(found).toBeGreaterThan(3);
});
