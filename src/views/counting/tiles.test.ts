import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import oracle from '../../../oracles/dyons.json';
import type { Vec2 } from '../../kernel/types';
import { along } from '../../maths/hyperbolic';
import { coefficient } from '../../maths/igusa';
import {
  across,
  attractor,
  beyond,
  bound,
  entropy,
  first,
  halves,
  ln,
  lone,
  middle,
  pair,
  states,
  tileAt,
  walls,
  type Charges,
  type Tile,
} from './tiles';

/** What stands on a tile: the hole alone and all pairs that are bound there. */
const index = (tile: Tile, alone: bigint) =>
  bound(tile).pairs.reduce((sum, p) => sum + states(p), alone);
/** The tiles that can be reached from this one through so many walls. */
function* around(tile: Tile, count: number, from = -1): Generator<Tile> {
  yield tile;
  if (count > 0)
    for (const k of [0, 1, 2]) if (k !== from) yield* around(across(tile, k), count - 1, k);
}
const hole = fc
  .tuple(fc.integer({ min: 1, max: 10 }), fc.integer({ min: 1, max: 10 }), fc.nat(1000))
  .map(([n, m, k]): Charges => {
    const most = Math.ceil(2 * Math.sqrt(n * m)) - 1;
    return [n, m, (k % (2 * most + 1)) - most];
  });
const way = fc.array(fc.nat(2), { maxLength: 6 });

test("Sen's table of black holes, digit for digit, and his entropies", () => {
  for (const [q2, p2, l, d, size, area, corrected] of oracle.senEntropy as [
    number,
    number,
    number,
    string,
    number,
    number,
    number,
  ][]) {
    // prettier-ignore
    const charges: Charges = [q2 / 2, p2 / 2, l];
    expect(lone(charges)).toBe(BigInt(d));
    const found = [ln(BigInt(d)), ...entropy(charges)];
    [size, area, corrected].forEach((x, i) => expect(Math.abs(found[i] - x)).toBeLessThan(0.0061));
  }
  for (const [n, m, l, area, corrected] of oracle.entropy) {
    expect(entropy([n, m, l])[0]).toBeCloseTo(area, 9);
    expect(entropy([n, m, l])[1]).toBeCloseTo(corrected, 9);
  }
});

test("Sen's table of one tile, from the hole alone and its pairs", () => {
  let holes = 0;
  for (const [q2, p2, l, d] of oracle.senTile as [number, number, number, string][]) {
    if (q2 * p2 <= l * l) continue;
    const charges: Charges = [q2 / 2, p2 / 2, l];
    expect(index(first(charges), lone(charges)), `${q2} ${p2} ${l}`).toBe(BigInt(d));
    holes++;
  }
  expect(holes).toBeGreaterThan(25);
  // The hole that is not at home in the first tile: Rosselló, 2403.19630, eq. 2.34.
  expect(lone([1, 10, 6])).toBe(50064n);
  expect(index(first([1, 10, 6]), 50064n)).toBe(-1393564656n);
});

test('in every tile the walls add up to what 1/Φ₁₀ says there', () => {
  let tiles = 0;
  for (const charges of [
    [1, 1, 1],
    [1, 1, 0],
    [2, 1, 1],
    [3, 3, 1],
    [2, 5, 3],
    [1, 10, 6],
    [4, 3, -2],
  ] as const)
    // prettier-ignore
    for (const tile of around(first(charges), 5)) {
      const [a, b, c] = tile.f;
      if (Math.max(a, c) > 26 || Math.min(a, c) > 14) continue;
      expect(coefficient(a, c, a + c - b), tile.f.join(' ')).toBe(index(tile, lone(charges)));
      tiles++;
    }
  expect(tiles).toBeGreaterThan(60);
});

test('tiles lie where S-duality puts them', () => {
  const name = (cusps: readonly (readonly number[])[]) =>
    cusps
      .map(([p, q]) => (q < 0 || (q === 0 && p < 0) ? [-p || 0, -q || 0] : [p, q]).join('/'))
      .sort()
      .join(' ');
  for (const [charges, [a, b, c, d], value] of oracle.tiles as unknown as [
    Charges,
    number[],
    string,
  ][]) {
    // prettier-ignore
    const wanted = name([[-b, a], [d - b, a - c], [d, -c]]); // prettier-ignore
    const found = [...around(first(charges), 6)].find((t) => name(t.cusps) === wanted)!;
    expect(index(found, lone(charges)), `${charges} ${wanted}`).toBe(BigInt(value));
  }
});

test('a hole alone counts positive, and duality does not change it', async () => {
  await fc.assert(
    fc.property(hole, fc.integer({ min: -3, max: 3 }), ([n, m, l], k) => {
      const d = lone([n, m, l]);
      expect(d > 0n).toBe(true);
      expect(lone([m, n, -l])).toBe(d);
      expect(lone([n + k * l + k * k * m, m, l + 2 * k * m])).toBe(d);
    }),
    { numRuns: 60 },
  );
});

test('at home no pair is bound; through a wall and back nothing is lost', async () => {
  await fc.assert(
    fc.property(hole, way, (charges, steps) => {
      const at = steps.reduce(across, first(charges));
      for (const k of [0, 1, 2]) {
        expect(pair(bound(at).home, k).product).toBeLessThanOrEqual(0);
        expect(across(across(at, k), k)).toEqual(at);
        const { product, ...rest } = pair(at, k);
        const lost = states({ ...rest, product: Math.abs(product) }) * BigInt(Math.sign(product));
        expect(index(at, 0n) - index(across(at, k), 0n)).toBe(lost);
      }
      const [[p, q], [r, s], [t, u]] = at.cusps;
      for (const d of [p * s - q * r, r * u - s * t, t * q - u * p]) expect(Math.abs(d)).toBe(1);
      const [n, m, l] = charges;
      at.cusps.forEach(([x, y], i) => expect(at.f[i]).toBe(y * y * n - x * y * l + x * x * m));
    }),
  );
});

test('the attractor point is at home, and the pairs bound at a point are the walls on the way there', async () => {
  await fc.assert(
    fc.property(hole, way, (charges, steps) => {
      const tile = steps.reduce(across, first(charges));
      const t = middle(tile);
      expect(tileAt(t, charges).cusps).toEqual(tile.cusps);
      const end = attractor(charges);
      const { pairs, home } = bound(tile);
      for (const w of walls(home)) expect(beyond(w, end)).toBeGreaterThan(-1e-9);
      // Walk there in small steps, and count the walls.
      const { length } = along(t, end, 0);
      const seen = new Set<string>();
      for (let i = 0; i <= 4000; i++)
        seen.add(tileAt(along(t, end, (i / 4000) * length).at, charges).f.join());
      const crossed = pairs.filter((p) => p.product > 0).length;
      expect(Math.abs(seen.size - 1 - crossed)).toBeLessThanOrEqual(1);
    }),
    { numRuns: 40 },
  );
});

test('the halves stand on their wall, each towards its cusp, and fly apart as one comes near', () => {
  const p = pair(across(first([1, 1, 1]), 1), 1);
  expect(p.ends).toEqual([[1, 0], [0, 1]]); // prettier-ignore
  const distances = [1, 0.1, 0.01, 0.001].map((x) => {
    const { at, distance } = halves(p, [-x, 1]);
    for (const [re] of at) expect(re).toBeCloseTo(0, 12);
    const [high, low] = at.map((t: Vec2) => t[1]);
    // sinh s · sinh d = 1, with sinh d = x/y = x.
    expect(Math.sinh(Math.log(high / low) / 2) * x).toBeCloseTo(1, 9);
    expect(low * high).toBeCloseTo(1 + x * x, 9);
    return distance;
  });
  distances.forEach((d, i) => expect(d).toBeCloseTo(10 ** i, 9));
});

test('the moduli fall into a hole along the straight line that is drawn', () => {
  // From the solution of supergravity: points on the way, and how far apart (Q, 0) and (0, P) are.
  let pairs = 0;
  for (const [q2, p2, product, points, apart] of oracle.flows as [
    number,
    number,
    number,
    Vec2[],
    number | null,
  ][]) {
    // prettier-ignore
    const [start] = points;
    const end = attractor([q2 / 2, p2 / 2, product]);
    const whole = along(start, end, 0).length;
    for (const t of points) {
      const [d, rest] = [along(start, t, 0).length, along(t, end, 0).length];
      expect(d + rest).toBeCloseTo(whole, 6);
      const { at } = along(start, end, d);
      expect(Math.hypot(at[0] - t[0], at[1] - t[1]) / t[1]).toBeLessThan(1e-6);
    }
    if (apart === null) continue;
    const p = { ends: [[1, 0], [0, 1]], halves: [0, 0], product: Math.abs(product) } as const; // prettier-ignore
    expect(halves(p, start).distance / apart).toBeCloseTo(1, 9);
    pairs++;
  }
  expect(pairs).toBeGreaterThan(1);
});
