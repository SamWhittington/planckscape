import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import gold from '../../../oracles/grain.json';
import { Film, KICK, twinOf } from './film';
import { apart, closed, edgesOf, grown, later, solid, swing, turning, type Solid } from './kernel';

const close = (a: readonly number[], b: readonly number[]) => Math.max(...a.map((x, i) => Math.abs(x - b[i]))); // prettier-ignore
const sum = (areas: readonly number[]) => Math.hypot(...[0, 1, 2].map((k) => areas.reduce((s, x, i) => s + (i % 3 === k ? x : 0), 0))); // prettier-ignore

describe('the solid of given areas', () => {
  test.each(gold.solids.map((s) => [`${s.N} faces, ${s.name}`, s] as const))('is that of the other program: %s', (_, s) => {
    const mine = solid(s.A.flat())!;
    expect(mine.volume).toBeCloseTo(s.volume, 9);
    expect(close(mine.centres.flat(), s.centroids_from_centre_of_mass_of_solid.flat())).toBeLessThan(1e-7);
    expect(edgesOf(mine)).toBe(s.edges);
  }); // prettier-ignore

  test.each(Object.entries(gold.known).map(([name, s]) => [name, s] as const))('%s has its known volume', (_, s) => {
    const exact = 'exact' in s ? s.exact : s.volume;
    expect(solid(s.A.flat())!.volume).toBeCloseTo(exact, 10);
  }); // prettier-ignore

  test.each(gold.pentahedron.cases.map((c, i) => [i, c] as const))('the formula of Haggard for five faces agrees, case %i', (_, c) => {
    expect(solid(c.A.flat())!.volume).toBeCloseTo(c.formula.volume, 9);
  }); // prettier-ignore

  test('whatever closes up becomes a solid with these areas, whose corners lie behind all its faces', async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 4, max: 12 }), fc.integer({ min: 1, max: 999 }), async (faces, seed) => {
        const s = grown(faces, seed);
        expect(sum(s.areas)).toBeLessThan(1e-11);
        s.corners.forEach((ring, i) => {
          const n = s.areas.slice(3 * i, 3 * i + 3);
          // The area of the face, as the sum of the cross products of its corners.
          const v = [0, 1, 2].map((k) => ring.reduce((t, p, m) => {
            const q = ring[(m + 1) % ring.length];
            return t + (p[(k + 1) % 3] * q[(k + 2) % 3] - p[(k + 2) % 3] * q[(k + 1) % 3]) / 2;
          }, 0));
          expect(close(v, n)).toBeLessThan(1e-8);
          for (const p of s.corners.flat()) expect(p[0] * n[0] + p[1] * n[1] + p[2] * n[2] - s.heights[i]).toBeLessThan(1e-7);
        });
      }),
      { numRuns: 60 },
    );
  }); // prettier-ignore

  test('what lies in a plane, or has a face larger than all others together, is none', () => {
    expect(solid([1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0])).toBeNull();
    expect(closed([3, 0, 0, 0, 1, 0, 0, 0, 1, 0, -1, 0], [3, 1, 1, 1])).toBeNull();
  });
});

describe('the motion', () => {
  test.each(gold.motion.map((m) => [m.name, m] as const))('is that of the other program: %s', (_, m) => {
    let s: Solid = solid(m.start.flat())!;
    let t = 0;
    for (const { t: until, A } of m.after) {
      const steps = Math.ceil((until - t) / 0.01);
      for (let i = 0; i < steps; i++) s = later(s, (until - t) / steps)!;
      t = until;
      // Where an edge is swapped the motion has a kink, and some of these grains magnify an error sixtyfold.
      expect(close(s.areas, A.flat())).toBeLessThan(5e-6);
    }
    expect(s.volume).toBeCloseTo(m.volume, 8);
  }); // prettier-ignore

  test('goes along the faces on which the volume stays: half the centres are its slope', () => {
    const s = grown(7, 3);
    const rate = turning(s);
    const h = 1e-5;
    const moved = (by: number) => solid(s.areas.map((x, i) => x + by * rate[i]), s.heights)!.volume; // prettier-ignore
    expect(Math.abs(moved(h) - moved(-h)) / (2 * h)).toBeLessThan(1e-8);
    // Two faces turned a little against each other change the volume by ½ Σ c · dA.
    const turn = [0, 1, 2].map((k) => (k === 0 ? 1e-5 : 0));
    const next = s.areas.map((x, i) => x + (i < 3 ? turn[i] : i < 6 ? -turn[i - 3] : 0));
    const back = s.areas.map((x, i) => x - (i < 3 ? turn[i] : i < 6 ? -turn[i - 3] : 0));
    const slope = (solid(next)!.volume - solid(back)!.volume) / 2e-5;
    expect(slope).toBeCloseTo((s.centres[0][0] - s.centres[1][0]) / 2, 5);
  });

  test('keeps areas, closure and volume, with an error that falls with the fourth power of the step', () => {
    const start = grown(4, 3);
    const after = (steps: number) => {
      let s = start;
      for (let i = 0; i < steps; i++) s = later(s, 6 / steps)!;
      return s;
    };
    const truth = after(600);
    const [a, b] = [after(30), after(60)].map((s) => apart(s.areas, truth.areas));
    expect(a / b).toBeGreaterThan(12);
    expect(sum(truth.areas)).toBeLessThan(1e-11);
    for (let i = 0; i < 4; i++) expect(Math.hypot(...truth.areas.slice(3 * i, 3 * i + 3))).toBeCloseTo(1, 10); // prettier-ignore
  });

  test('with four faces it comes back after the time of the integral', () => {
    for (const { V, period } of gold.swing.orbits) expect(swing(V)).toBeCloseTo(period, 7);
    const start = grown(4, 8);
    let s = start;
    for (let i = 0; i < 600; i++) s = later(s, swing(start.volume) / 600)!;
    expect(apart(s.areas, start.areas)).toBeLessThan(1e-7);
  });

  test('with five at V = 0.35 twins part as fast as in the other program', () => {
    // A mean over many grains near this volume, after 30 units of time.
    const rates: number[] = [];
    for (let seed = 1; seed < 400 && rates.length < 14; seed++) {
      const start = grown(5, seed);
      if (Math.abs(start.volume - 0.35) > 0.02) continue;
      const film = new Film(start);
      film.reach(30, Infinity);
      rates.push(1 / film.fold(1200));
    }
    const mean = rates.map((x) => (Number.isFinite(x) ? x : 0)).reduce((a, b) => a + b, 0) / rates.length; // prettier-ignore
    const level = gold.parting.levels[0];
    // Each grain alone spreads by more than the means differ.
    expect(Math.abs(mean - level.mean['40'])).toBeLessThan(0.1);
  });
});

describe('the film', () => {
  test('can go back, and holds the same moment whatever way it was reached', () => {
    const [one, two] = [new Film(grown(6, 2)), new Film(grown(6, 2))];
    one.reach(9, Infinity);
    for (let t = 0; t <= 9; t += 0.37) two.reach(t, 0);
    two.reach(9, Infinity);
    for (const t of [0, 3.21, 8.99]) expect(one.at(t).own.areas).toEqual(two.at(t).own.areas);
    expect(one.at(3.21).time).toBeCloseTo(3.21, 12);
  });
  test('begins with a twin that is a millionth away', () => {
    for (const faces of [4, 7, 12]) {
      const s = grown(faces, 5);
      expect(apart(s.areas, twinOf(s).areas) / KICK).toBeCloseTo(1, 1);
    }
  });
});
