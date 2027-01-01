import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import gold from '../../../oracles/flow.json';
import { first, flow, second } from './kernel';
import { classical, fixedPoint, holds, matter, OURS, rate, separatrix, slant, track, turning, type Model } from './paths'; // prettier-ignore

const NAMES = ['Ia', 'Ib with fr', 'II', 'III'];
const pure = (kind: number): Model => ({ kind, scalars: 0, fermions: 0, vectors: 0 });
const flows = NAMES.map((name, kind) => [name, kind, gold.flows.find((f) => f.name === name)!] as const); // prettier-ignore

describe.each(flows)('cutoff %s', (_, kind, truth) => {
  test('flows as the other program derived it from the traces', () => {
    for (const { l, g, dl, dg } of truth.values) {
      const [a, b] = rate(pure(kind), [l, g]);
      expect(Math.abs(a - dl) / (1 + Math.abs(dl))).toBeLessThan(1e-10);
      expect(Math.abs(b - dg) / (1 + Math.abs(dg))).toBeLessThan(1e-10);
    }
  });
  test('has the published fixed point and exponents', () => {
    const { at, re, im, turns } = fixedPoint(pure(kind))!;
    expect(at[0]).toBeCloseTo(truth.fixed.l, 9);
    expect(at[1]).toBeCloseTo(truth.fixed.g, 9);
    expect(turns).toBe(true);
    expect(re).toBeCloseTo(truth.fixed.exponents[0][0], 6);
    expect(im).toBeCloseTo(Math.abs(truth.fixed.exponents[0][1]), 6);
  });
});

test('matter moves the fixed point as in the other program, or takes it away', () => {
  const cases = gold.matter.one_field.cases.filter((c) => c.cutoff === 'II');
  expect(cases.length).toBeGreaterThan(5);
  for (const { N, fixed, values } of cases) {
    const model: Model = { kind: 2, scalars: N[0], fermions: N[1], vectors: N[2] };
    for (const { l, g, dl, dg } of values) {
      const [a, b] = rate(model, [l, g]);
      expect(Math.abs(a - dl) / (1 + Math.abs(dl)), String(N)).toBeLessThan(1e-9);
      expect(Math.abs(b - dg) / (1 + Math.abs(dg)), String(N)).toBeLessThan(1e-9);
    }
    const mine = fixedPoint(model);
    if (!fixed.length) expect(mine, String(N)).toBeNull();
    else {
      const near = fixed.map((f) => Math.hypot(f.l - mine!.at[0], f.g - mine!.at[1]));
      expect(Math.min(...near), String(N)).toBeLessThan(1e-7);
    }
  }
});

test('in small units the flow is that of free gravity, and no number is lost', () => {
  for (const kind of [0, 1, 2, 3])
    for (const unit of [1e-20, 1e-60]) {
      const [dl, dg, whole] = rate(pure(kind), [0.3, 0.7], unit);
      expect(dg).toBeCloseTo(1.4, 12);
      expect(dl).toBeCloseTo(-0.6 + 4 * slant(pure(kind)) * 0.7, 12);
      expect(whole).toBeCloseTo(2, 12);
    }
});

test('scaled or not, it is the same flow', async () => {
  const some = (low: number, high: number) => fc.double({ min: low, max: high, noNaN: true });
  await fc.assert(
    fc.asyncProperty(some(-0.9, 0.45), some(0, 1), some(-3, 0), fc.integer({ min: 0, max: 3 }), async (l, g, power, kind) => {
      const unit = 10 ** power;
      const model = pure(kind);
      if (!holds(model, [l, g])) return;
      const [a, b] = [rate(model, [l, g]), rate(model, [l / unit, g / unit], unit)];
      expect(Math.abs(a[0] - b[0] * unit)).toBeLessThan(1e-9 * (1 + Math.abs(a[0])));
      expect(Math.abs(a[1] - b[1] * unit)).toBeLessThan(1e-9 * (1 + Math.abs(a[1])));
    }),
  );
}); // prettier-ignore

describe('paths', () => {
  test.each(gold.paths.paths.map((p) => [p.name, p] as const))('%s', (_, { start, t_l_g }) => {
    for (const [t, l, g] of t_l_g) {
      const way = track(pure(0), [start[0], start[1]], t).at(-1)!;
      // Where the other program goes on beyond the region that is shown, ours has ended.
      if (Math.abs(way[0] - t) > 1e-9) continue;
      expect(Math.abs(way[1] - l) / (1 + Math.abs(l))).toBeLessThan(1e-6);
      expect(Math.abs(way[2] - g)).toBeLessThan(1e-6);
    }
  });
  test('the line between both fixed points', () => {
    const line = separatrix(pure(0));
    for (const [l, g] of gold.paths.separatrix.l_g) {
      const i = line.findIndex((p) => p[1] > l);
      if (i < 1) continue;
      const [a, b] = [line[i - 1], line[i]];
      const r = (l - a[1]) / (b[1] - a[1]);
      expect(Math.abs(a[2] + r * (b[2] - a[2]) - g)).toBeLessThan(2e-3);
    }
    expect(slant(pure(0))).toBeCloseTo(gold.paths.separatrix.dl_by_dg_at_0, 14);
  });
  test('our universe turns where the other program says', () => {
    const { at, length } = turning(pure(0))!;
    expect(at[1] / gold.ours.g).toBeCloseTo(1, 10);
    expect(at[0] / gold.ours.l).toBeCloseTo(1, 10);
    expect(length / gold.ours.length).toBeCloseTo(1, 6);
    expect(classical(pure(0), at) / OURS).toBeCloseTo(1, 12);
    // With the known matter the vacuum pulls the other way, and there is no such place.
    expect(turning({ kind: 2, scalars: 4, fermions: 22.5, vectors: 12 })).toBeNull();
  });
});

test('the numbers A and B are smooth up to the edge, and there nothing is infinite', () => {
  for (const kind of [0, 1, 2, 3])
    for (const l of [0.4999, 0.5, 0.7, 3]) {
      for (const x of [
        ...first(l, kind),
        ...second(l, kind),
        ...flow(l, 0.4, 1, kind, ...matter(pure(kind))),
      ])
        // prettier-ignore
        expect(Number.isFinite(x)).toBe(true);
    }
});
