import { expect, test } from 'vitest';
import { atTime, creases, endAt, endsOf, frontAt, meet } from './wall';

const SIDEWAYS = { spin: 0.8, tilt: Math.PI / 2 };

test('the ray that is asked for at a time is there at that time, however near the horizon', () => {
  for (const spin of [0, 0.5, 0.99])
    for (const t of [-11, -7.3, 0, 4])
      for (let i = 0; i < 80; i++) {
        const [x, y] = [(i / 9) * Math.cos(2.4 * i), (i / 9) * Math.sin(2.4 * i)];
        const event = atTime({ spin, tilt: 1.1 }, x, y, t);
        expect(event[3]).toBeCloseTo(t, 6);
        expect(event.every(Number.isFinite)).toBe(true);
      }
});

test('partners arrive at one place at one time', () => {
  for (const line of creases(SIDEWAYS, [9, 6.5, 5.5], 16))
    for (const p of line) {
      if (!p) continue;
      const again = meet(SIDEWAYS, p.partner[0], p.partner[1], [p.x, p.y, p.tau[1], p.tau[0]])!;
      p.event.forEach((x, k) => expect(again.event[k]).toBeCloseTo(x, 6));
      p.event
        .slice(0, 3)
        .forEach((x, k) =>
          expect(Math.abs(atTime(SIDEWAYS, p.x, p.y, p.event[3])[k] - x)).toBeLessThan(2e-3),
        );
    }
});

test('the ends of the rays are known between those that were followed', () => {
  const ends = endsOf(SIDEWAYS);
  for (const [angle, r] of [
    [0.1, 6],
    [0.5, 7],
    [2.9, 5.6],
    [3.5, 8],
  ]) {
    const [x, y] = [ends.middle + r * Math.cos(angle), r * Math.sin(angle)];
    const near = creases(SIDEWAYS, [r], 32)[Math.round((angle * 16) / Math.PI) % 32][0]!;
    const true_ = meet(SIDEWAYS, x, y, [...near.partner, ...near.tau])!;
    expect(endAt(ends, angle, r)).toBeCloseTo(true_.event[3], 2);
  }
});

test('the hole and the wall are apart before they touch, and meet along two seams afterwards', () => {
  const ends = endsOf(SIDEWAYS);
  for (const [t, seams] of [
    [-11, 2],
    [-8, 2],
    [-7.3, 4],
    [-7, 0],
    [3, 0],
  ]) {
    const { hole, wall, creases: lines } = frontAt(SIDEWAYS, ends, t);
    expect(lines.length).toBe(seams);
    for (const s of [hole, wall])
      expect([...s.places, ...s.normals].every(Number.isFinite)).toBe(true);
  }
});

test('far from the small hole the horizon is a flat wall', () => {
  // Coordinates in which light arrives in the direction x at t = x + 2 ln x.
  const [x] = atTime({ spin: 0, tilt: Math.PI / 2 }, 400, 0, -50);
  expect(Math.abs(x + 50)).toBeLessThan(15);
});
