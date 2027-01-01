import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import data from '../../oracles/penrose.json';
import type { Vec2, Vec4 } from '../kernel/types';
import { Axis } from './axis';
import { follow } from './light';
import { Still, type Plan, type Walker } from './still';

const name: Plan['name'] = ({ kind, a, b }) => `${kind}${a},${b}`;
/** The spaces of the oracle. */
const PLANS: Record<string, Plan> = {
  hole: { law: [1, 0, 0, 0], name },
  charged: { law: [1, 0, 0.64, 0], name },
  island: { law: [1, 0, 0, 0], growth: 0.015, outer: 'ages', name },
  twins: { law: [1.5, 0, 0, 0], growth: -0.05, outer: 'wall', name },
  tiled: { law: [1, 0, 0.9025, 0], growth: 0.02, outer: 'ages', name },
  bounce: { law: [1, 0, 0, 0], throat: 1, inner: 'through', name },
  loops: { law: [1, 0, 0, 0.6], name },
  core: { law: [1, 0.4, 0, 0], inner: 'centre', name },
  throat: { throat: 2, inner: 'through', name },
  flat: { inner: 'centre', size: 3, cell: 5, name },
  ages: { growth: 0.01, inner: 'centre', outer: 'ages', size: 5, cell: 10, name },
  wall: { growth: -0.01, inner: 'centre', outer: 'wall', size: 5, name },
  extremal: {
    law: [1, 0, 1, 0],
    double: { at: 1, one: 2, two: 1, rest: () => 1 },
    cell: 4,
    name,
  },
};
const spaces = Object.fromEntries(Object.entries(PLANS).map(([k, p]) => [k, new Still(p)]));
const start = (S: Still, r: number, { E, p = 0 }: { E?: number; p?: number } = {}): Walker => {
  const m = S.load([0, 0, r, 0, 1, p, 1, 0, 0, 0, 0, 0]);
  if (E) m.p = -Math.sqrt(E * E - S.f(r));
  if (E) m.E = E;
  return m;
};

describe('the tortoise coordinate', () => {
  test.each(data.tortoise)('across the horizon of $space at $horizon', ({ space, horizon, a, b, F }) => {
    const S = spaces[space];
    expect(Math.min(...S.horizons.map((h) => Math.abs(h - horizon)))).toBeLessThan(1e-9);
    expect(Math.abs(S.F(b) - S.F(a) - F)).toBeLessThan(2e-7);
  }); // prettier-ignore

  test('in closed form, of two horizons that are one, and of space with a wall or without end', () => {
    const G = (r: number) => r + 2 * Math.log(Math.abs(r - 1)) - 1 / (r - 1);
    expect(spaces.extremal.F(5) - spaces.extremal.F(0.3)).toBeCloseTo(G(5) - G(0.3), 7);
    expect(spaces.ages.F(7)).toBeCloseTo(10 * Math.atanh(0.7), 7);
    expect(spaces.ages.end).toBeCloseTo(0, 5);
    expect(spaces.wall.end).toBeCloseTo(5 * Math.PI, 5);
  });
});

describe('light', () => {
  /** What the kernel finds for a traveller, in the terms of `look`. */
  const kernel = (S: Still, m: Walker, psi: number, fine: number) => {
    const { law, growth, throat, inner, size } = S.plan;
    void growth;
    const c = -Math.cos(psi);
    const horizons = [0, 1, 2, 3].map((i) => S.horizons[i] ?? 1e9) as unknown as Vec4;
    const middle = { singularity: 0, centre: 1, through: 2 }[inner];
    return follow(
      m.r, -(m.p + c * m.E), m.E + c * m.p, S.sphere(m.r) * Math.sin(psi),
      law, throat, horizons, middle, size, 1e5, m.a, m.b, 100, fine, 4000,
    ); // prettier-ignore
  };
  test.each(data.rays)('from $space at $r, seen at $psi', (o) => {
    const S = spaces[o.space];
    // Inside one is in the tile to which one falls from ours.
    const within = S.f(o.r) < 0;
    const m = S.load([within ? 1 : 0, 0, o.r, 0, o.E, o.p, 1, 0, 0, 0, 0, 0]);
    const seen = S.look(m, o.psi);
    expect(seen.E).toBeCloseTo(o.energy, 9);
    expect(seen.angle).toBeCloseTo(o.angle, 4);
    const [[fate, angle]] = kernel(S, m, o.psi, 6);
    expect(fate).toBe(o.side > 0 ? 2 : 3);
    expect(Math.abs(angle - o.angle)).toBeLessThan(2e-6);
  });

  test('the edge of the shadow without charge is √27 M, and with it where theory says', () => {
    for (const [S, q] of [
      [spaces.hole, 0],
      [spaces.charged, 0.64],
    ] as const) {
      const m = start(S, 10);
      let [dark, bright] = [Math.PI, 2];
      for (let i = 0; i < 40; i++) {
        const psi = (dark + bright) / 2;
        const x = S.look(m, psi);
        if (x.fate === 'sky' && x.world === 0) bright = psi;
        else dark = psi;
      }
      const ring = (3 + Math.sqrt(9 - 8 * q)) / 2;
      const b = ring / Math.sqrt(1 - 2 / ring + q / ring ** 2);
      expect((10 * Math.sin(dark)) / Math.sqrt(S.f(10))).toBeCloseTo(b, 5);
    }
  });

  test('its steps converge with the fourth order', () => {
    const m = start(spaces.hole, 8);
    const truth = data.rays.find((r) => r.space === 'hole' && r.psi === 2.5)!.angle;
    const miss = (fine: number) => Math.abs(kernel(spaces.hole, m, 2.5, fine)[0][1] - truth);
    expect(Math.log2(miss(1) / miss(2))).toBeGreaterThan(3.3);
  });

  test('along the axis of a rotating hole, with the azimuth that space adds', () => {
    for (const { spin, r, psi, angle, azimuth } of data.axis) {
      const S = new Axis(spin, { name });
      const seen = S.look(start(S, r), psi);
      const [inner, outer] = S.horizons;
      // The eye counts its azimuth as light does that falls in.
      const turn = (spin / (outer - inner)) * Math.log((r - outer) / (r - inner));
      expect(seen.angle).toBeCloseTo(angle, 4);
      expect(seen.twist!).toBeCloseTo(azimuth - turn, 4);
    }
  });

  test('the shadow of the fastest rotating hole, from its axis, is 2 (1 + √2) M', () => {
    const S = new Axis(0.999999, { name });
    const m = start(S, 20);
    let [dark, bright] = [Math.PI, 2];
    for (let i = 0; i < 30; i++) {
      const psi = (dark + bright) / 2;
      const x = S.look(m, psi);
      if (x.fate === 'sky' && x.world === 0) bright = psi;
      else dark = psi;
    }
    const b = (Math.sqrt(401) * Math.sin(dark)) / Math.sqrt(S.f(20));
    expect(b).toBeCloseTo(2 * (1 + Math.SQRT2), 3);
  });
});

describe('falling', () => {
  test('from rest at 8 M: to the horizon and to the end', () => {
    const S = spaces.hole;
    const m = start(S, 8);
    while (m.r > 2) S.go(m, Math.min(0.01, (m.r - 2) / Math.max(0.1, -m.p) + 1e-6));
    expect(m.clock).toBeCloseTo(data.falls.horizon, 3);
    S.go(m, 10);
    expect(m.end).toBe('singularity');
    expect(m.clock).toBeCloseTo(data.falls.centre, 2);
  });
  test('into a charged hole: one turns before the singularity and rises in the next universe', () => {
    const S = spaces.charged;
    const m = start(S, 8);
    let least = 8;
    const way = new Set<string>();
    for (let i = 0; i < 6000 && !(m.a === 2 && m.b === 2 && m.p < 0); i++) {
      S.go(m, 0.01);
      way.add(S.where(m));
      least = Math.min(least, m.r);
    }
    expect([...way]).toEqual(['R0,0', 'B1,0', 'R2,0', 'W2,1', 'R2,2']);
    expect(least).toBeCloseTo(data.falls.turn, 3);
    expect(m.r).toBeCloseTo(8, 3);
  });
  test('on a circle one comes back to where one began', () => {
    const S = spaces.hole;
    const m = start(S, 8);
    m.J = [0, 0, 8 / Math.sqrt(5)];
    m.E = 0.75 / Math.sqrt(1 - 3 / 8);
    S.go(m, 2 * Math.PI * Math.sqrt(8 ** 3 * (1 - 3 / 8)));
    expect(m.r).toBeCloseTo(8, 5);
    expect(m.n[0]).toBeCloseTo(1, 5);
  });
  test('in front of a wall every fall returns to the centre after π times the radius of curvature', () => {
    const S = spaces.wall;
    for (const r of [3, 30]) {
      const m = start(S, r);
      const times: number[] = [];
      for (let was = m.p; times.length < 2; was = m.p) {
        S.go(m, 0.01);
        if (was < 0 && m.p > 0) times.push(m.clock);
      }
      expect(times[1] - times[0]).toBeCloseTo(10 * Math.PI, 1);
    }
  });
  test('an engine that hovers keeps the radius, and pushes as much as it must', () => {
    const S = spaces.hole;
    const m = start(S, 4);
    S.go(m, 20, S.hover);
    expect(m.r).toBeCloseTo(4, 3);
    expect(S.weight(m)).toBeCloseTo(1 / 16 / Math.sqrt(0.5), 4);
  });
});

/** In the diagram nobody is faster than light: no path is flatter than 45 degrees, and straight light is just so steep. */
describe.each(Object.entries(spaces))('the diagram of %s', (key, S) => {
  const step = (from: Vec2, to: Vec2) => [Math.abs(to[0] - from[0]), to[1] - from[1]];
  const least = S.plan.inner === 'singularity' ? 0.2 : 0.5;
  const [left, right, bottom, top] = S.draw().box;
  // Even in size: numbers with a point are drawn evenly in their exponent.
  const between = (min: number, max: number) =>
    fc.integer({ min: 0, max: 1e6 }).map((n) => min + ((max - min) * n) / 1e6);
  const anywhere = fc
    .tuple(
      between(Math.max(-3, left), Math.min(2, right)),
      between(Math.max(-1, bottom), Math.min(4, top)),
    )
    .map((at) => S.put(at as unknown as Vec2))
    .filter((m) => m !== null && S.sphere(m.r) > least * 0.2)
    // Whoever stands closer to a horizon than this is put a little further from it.
    .filter((m): m is Walker => {
      const near = Math.min(1, ...S.horizons.map((h) => Math.abs(m!.r - h)));
      return near > 3e-6 * S.plan.size;
    });

  test('a place leads to an event, and back', async () => {
    await fc.assert(
      fc.property(anywhere, (m) => {
        const again = S.load(S.save(m));
        for (const x of [S.at(again), S.at(S.put(S.at(m)) ?? m)])
          expect(Math.hypot(x[0] - S.at(m)[0], x[1] - S.at(m)[1])).toBeLessThan(1e-5);
      }),
      { numRuns: 60 },
    );
  });

  test('no traveller outruns light, whatever the engine does', async () => {
    await fc.assert(
      fc.property(anywhere, fc.tuple(...[0, 1, 2].map(() => fc.double({ min: -0.3, max: 0.3, noNaN: true }))), fc.boolean(), (m, push, hover) => {
        for (let i = 0, was = S.at(m); i < 25 && !m.end; i++) {
          S.go(m, 0.1, hover ? S.hover : () => push as [number, number, number]);
          const now = S.at(m);
          const [dx, dt] = step(was, now);
          if (m.end) return;
          expect([m.r, m.E, m.p, ...now].every(Number.isFinite)).toBe(true);
          expect(dx, `${S.where(m)} at ${m.r}`).toBeLessThan(1.01 * dt + 3e-3);
          was = now;
        }
      }),
      { numRuns: 60 },
    ); // prettier-ignore
  });

  test('light runs at 45 degrees, and never faster', async () => {
    await fc.assert(
      fc.property(anywhere, fc.double({ min: 0, max: 1, noNaN: true }), (m, share) => {
        for (const psi of [0, Math.PI, Math.PI * (0.02 + 0.96 * share)]) {
          let was: Vec2 | undefined;
          let radius = 0;
          S.look(m, psi, (r, _, at) => {
            // At a centre the direction changes within a step.
            const inside = Math.min(r, radius) < 0.3 && S.plan.inner === 'centre';
            if (was && !inside) {
              const [dx, dt] = step(at, was);
              expect(dx, `${key} ${psi}`).toBeLessThan(1.002 * dt + 2e-3);
              if (psi === 0 || psi === Math.PI) expect(Math.abs(dx - dt)).toBeLessThan(2e-6);
            }
            [was, radius] = [at, r];
          });
        }
      }),
      { numRuns: 25 },
    );
  });
});
