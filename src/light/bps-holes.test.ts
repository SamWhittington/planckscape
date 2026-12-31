import { describe, expect, test } from 'vitest';
import gold from '../../oracles/company.json';
import type { Vec3, Vec4 } from '../kernel/types';
import * as bps from './bps';
import { area, arrange, bound, cage, DILATON, DYONS, molecule, pairing, REST } from './bps-holes';

/** Two holes of mass 1 at the distance d along z, the first at the origin. */
const pair = (d: number) =>
  arrange(
    [0, d].map((z) => ({ at: [0, 0, z] as Vec3, charges: REST })),
    REST,
  );
/** A ray between them with the angular momentum L about their axis, from the radius rho and the height z; `tilt` turns it. */
const launch = (d: number, rho: number, z: number, L: number, tilt: number) => {
  const { far } = pair(d);
  const F = bps.field([rho, 0, z], far, 2, true)[0][3];
  const round = L / (rho * F);
  const rest = Math.sqrt(1 - round * round);
  return bps.start(
    [rho, 0, z],
    [rest * Math.cos(tilt), round, rest * Math.sin(tilt)],
    far,
    2,
    true,
  );
};

describe('the cage of light', () => {
  test('ring and pass are where the reference finds them', () => {
    for (const c of gold.cages) {
      const { ring, most, least } = cage(1, 1, c.d)!;
      expect(ring[0]).toBeCloseTo(c.radius, 7);
      expect(ring[1]).toBeCloseTo(c.d / 2, 7);
      expect(most).toBeCloseTo(c.ring, 9);
      expect(least).toBeCloseTo(Math.max(c.outer, c.side ?? 0), 4);
    }
  });

  test('it exists between the distances √(16/27) and √(32/27) (Dolan and Shipley)', () => {
    const [low, high] = [Math.sqrt(16 / 27), Math.sqrt(32 / 27)];
    expect([low - 0.002, low + 0.002].map((d) => cage(1, 1, d) !== null)).toEqual([false, true]);
    expect([high - 0.002, high + 0.002].map((d) => cage(1, 1, d) !== null)).toEqual([true, false]);
  });

  test('at the distance m the pass is known in closed form (the same): 5^(5/4) φ^(3/2) / 2', () => {
    const { ring, most, least } = cage(1, 1, 1)!;
    expect(ring[0]).toBeCloseTo(Math.sqrt(3) / 2, 7);
    expect(most).toBeCloseTo(4.5 * Math.sqrt(3), 10);
    expect(least).toBeCloseTo((5 ** 1.25 * ((1 + Math.sqrt(5)) / 2) ** 1.5) / 2, 4);
  });

  test('all lengths grow with the masses', () => {
    const [a, b] = [cage(1, 1.1, 1.08)!, cage(2, 2.2, 2.16)!];
    expect(b.ring[0] / a.ring[0]).toBeCloseTo(2, 7);
    expect(b.least / a.least).toBeCloseTo(2, 5);
  });

  test('light with enough angular momentum never leaves it, light with less does', () => {
    for (const d of [0.9, 1]) {
      const { far } = pair(d);
      const { ring, most, least, box } = cage(1, 1, d)!;
      const stays = (L: number, tilt: number, steps: number) => {
        let r = launch(d, ring[0], ring[1], L, tilt);
        for (let i = 0; i < steps; i++) {
          r = bps.stride(r, bps.pace(r) / 3, far, 2, true);
          const [x, y, z] = r[0];
          const rho = Math.hypot(x, y);
          if (rho < box[0] - 0.02 || rho > box[1] + 0.02) return false;
          if (z < box[2] - 0.02 || z > box[3] + 0.02) return false;
        }
        return true;
      };
      const tilts = [0.3, 1.1, 1.9, 2.8, 4, 5.5];
      for (const tilt of tilts) expect(stays(least + 0.1 * (most - least), tilt, 6000)).toBe(true);
      expect(tilts.some((tilt) => !stays(least - 0.6 * (most - least), tilt, 6000))).toBe(true);
    }
  });

  test('the share of directions is counted as light behaves', () => {
    const { box, share, most, least } = cage(1, 1, 1)!;
    const n = Math.sqrt(share.length);
    const best = Math.max(...share.map(([x]) => x));
    // On the ring one direction in 78 is caught: 1 - least / most.
    expect(best).toBeCloseTo(1, 1);
    expect(1 / (1 - least / most)).toBeCloseTo(77.9, 0);
    // Empty at its edges, and symmetric to the plane between the holes.
    expect(box[2] + box[3]).toBeCloseTo(1, 6);
    for (let i = 0; i < n; i++) {
      expect(share[i][0]).toBeLessThan(0.02);
      for (let k = 0; k < n; k++)
        expect(share[i + n * k][0]).toBeCloseTo(share[i + n * (n - 1 - k)][0], 2);
    }
  });
});

describe('two dyons', () => {
  test('stand at the distance of the reference, which knows Einstein’s equations', () => {
    const { charges, tau, distance, far } = gold.dyons;
    const [a, b] = charges as unknown as [Vec4, Vec4];
    const ours = bound(a, b, tau[0], tau[1]);
    expect(ours.distance).toBeCloseTo(distance, 10);
    ours.far.forEach((x, i) => expect(x).toBeCloseTo(far[i], 12));
    expect(gold.einstein).toBeLessThan(1e-15);
  });

  test('ours part at the axion 1/2: distance |Z| / ((1/2 - a) (7/2 + a))', () => {
    for (const a of [-0.8, -0.3, 0, 0.25, 0.44]) {
      const { distance, mass } = bound(...DYONS, a, DILATON);
      expect(distance).toBeCloseTo((2 * mass) / ((0.5 - a) * (3.5 + a)), 9);
    }
    expect(bound(...DYONS, 0.52, DILATON).distance).toBeLessThan(0);
    expect(DYONS.map(area)).toEqual([3, 3]);
    expect(pairing(...DYONS)).toBe(6);
  });

  test('feel no force and no string: each charge is paired to nothing where it stands', () => {
    for (const a of [-0.8, 0.1, 0.44]) {
      const { far, distance } = bound(...DYONS, a, DILATON);
      const [g, h] = DYONS;
      expect(pairing(g, far) + pairing(g, h) / distance).toBeCloseTo(0, 10);
      expect(pairing(h, far) + pairing(h, g) / distance).toBeCloseTo(0, 10);
      expect(area(far)).toBeCloseTo(1, 12);
    }
  });

  test('have a regular spacetime around them in every vacuum of the slider', () => {
    for (let axion = -0.8; axion < 0.45; axion += 0.04) {
      const { holes, far } = molecule([-1, 0, 0], [1, 0, 0], axion);
      const c = arrange(holes, far);
      const half = Math.hypot(...holes[0].at);
      for (let i = 0; i < 40; i++)
        for (let k = 0; k <= 40; k++) {
          const x: Vec3 = [((k - 20) / 8) * half + 1e-4, ((i + 0.3) / 12) * half, 0];
          expect(bps.field(x, c.far, 2, false)[0][3]).toBeGreaterThan(1);
        }
    }
  });
});

describe('capture', () => {
  test('light that comes nearer than the distance in the table never turns back', () => {
    const { places, charges } = gold.worlds.five;
    const holes = places.map((at, i) => ({
      at: at as unknown as Vec3,
      charges: charges[i] as unknown as Vec4,
    }));
    const c = arrange(holes, REST);
    let seed = 1;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let n = 0; n < 200; n++) {
      const i = n % 5;
      const [x, y, z, reach] = bps.centres[2 * i];
      const direction = (): Vec3 => bps.unit([random() - 0.5, random() - 0.5, random() - 0.5]);
      const [out, look] = [direction(), direction()];
      if (bps.dot3(out, look) > -0.01) continue;
      const at: Vec3 = [x + reach * out[0], y + reach * out[1], z + reach * out[2]];
      let r = bps.start(at, look, c.far, 5, true);
      let last = reach;
      for (let k = 0; k < 60; k++) {
        r = bps.stride(r, bps.pace(r) / 2, c.far, 5, true);
        const now = r[2][1][3];
        expect(now).toBeLessThan(last + 1e-9);
        last = now;
      }
    }
  });
});
