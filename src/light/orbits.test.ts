import { describe, expect, test } from 'vitest';
import { circle, circling, echo, flux, lastStable, lightCircles } from './orbits';

describe('against the closed forms of Kerr (Bardeen, Press and Teukolsky 1972)', () => {
  test.each([0.0001, 0.3, 0.5, 0.9, 0.998])('spin %f', (a) => {
    const ph = (sign: number) => 2 * (1 + Math.cos((2 / 3) * Math.acos(sign * a)));
    const [with_, against] = lightCircles(a, 0);
    expect(with_).toBeCloseTo(ph(-1), 9);
    expect(against).toBeCloseTo(ph(1), 9);
    const z1 = 1 + Math.cbrt(1 - a * a) * (Math.cbrt(1 + a) + Math.cbrt(1 - a));
    const z2 = Math.sqrt(3 * a * a + z1 * z1);
    expect(lastStable(a, 0)).toBeCloseTo(3 + z2 - Math.sqrt((3 - z1) * (3 + z1 + 2 * z2)), 9);
  });
});

test('a charged hole without spin: light at (3 + sqrt(9 - 8 q2)) / 2, matter from the known cubic', () => {
  const q2 = 0.6;
  expect(lightCircles(0, q2)[0]).toBeCloseTo((3 + Math.sqrt(9 - 8 * q2)) / 2, 9);
  const r = lastStable(0, q2);
  expect(r ** 3 - 6 * r * r + 9 * q2 * r - 4 * q2 * q2).toBeCloseTo(0, 8);
});

test('with spin and charge the last stable circle has the least energy', () => {
  for (const [a, q2] of [
    [0.5, 0.3],
    [0.8, 0.2],
    [0.2, 0.9],
  ]) {
    const r = lastStable(a, q2);
    const E = (x: number) => circle(x, a, q2)[2];
    expect(E(r)).toBeLessThan(E(r * 1.01));
    expect(E(r)).toBeLessThan(E(r * 0.99));
    expect((E(r * 1.0001) - E(r * 0.9999)) / 0.0002).toBeCloseTo(0, 6);
  }
});

test('circling light: spin 0.94 at the radii 2 and 3 (Gralla and Lupsasca, 1910.12881)', () => {
  const [L2, K2] = circling(2, 0.94, 0);
  expect(L2).toBeCloseTo(1.43531914894, 10);
  expect(K2 - (L2 - 0.94) ** 2).toBeCloseTo(13.8922589407, 9);
  const [L3, K3] = circling(3, 0.94, 0);
  expect(L3).toBeCloseTo(-1.88, 12);
  expect(K3 - (L3 - 0.94) ** 2).toBeCloseTo(27, 10);
});

describe('the disc of Page and Thorne (1974)', () => {
  test.each([
    [1e-6, 1.168423e-5, 9.55092, 0.05719099],
    [0.9, 2.533711437e-4, 3.44184, 0.155752992],
    [0.998, 2.266763874e-3, NaN, 0.3209941656],
  ])(
    'spin %f: flux at twice the inner edge, its maximum, and all of the energy',
    (a, at2, top, whole) => {
      const inner = flux(a, 0, 2 * lastStable(a, 0), 4000);
      expect(inner.F.at(-1)! / at2).toBeCloseTo(1, 5);
      const { r, F } = flux(a, 0, 1e6, 60_000);
      if (top) expect(r[F.indexOf(Math.max(...F))]).toBeCloseTo(top, 1);
      // What reaches infinity is the energy that matter loses down to the last stable circle.
      let sum = 0;
      for (let k = 1; k < r.length; k++)
        sum +=
          2 *
          Math.PI *
          (r[k] - r[k - 1]) *
          (F[k] * r[k] * circle(r[k], a, 0)[2] + F[k - 1] * r[k - 1] * circle(r[k - 1], a, 0)[2]);
      expect(sum).toBeCloseTo(whole, 3);
      expect(1 - circle(r[0], a, 0)[2]).toBeCloseTo(whole, 6);
    },
  );
});

test('echoes of light: spin 0.94, radius 2.35 (Johnson et al. 1907.04329, Gralla and Lupsasca 1910.12873)', () => {
  const { growth, turn, delay } = echo(2.35, 0.94, 0);
  expect(growth).toBeCloseTo(2.490274, 6);
  expect(turn).toBeCloseTo(4.74193382, 7);
  expect(delay).toBeCloseTo(15.24657946, 7);
});

test('without spin each echo is exp(pi) times thinner, and comes half a turn later', () => {
  const { growth, turn, delay } = echo(3 + 1e-9, 1e-7, 0);
  expect(growth).toBeCloseTo(Math.PI, 5);
  expect(Math.abs(turn)).toBeLessThan(Math.PI + 1e-4);
  expect(delay).toBeCloseTo(3 * Math.sqrt(3) * Math.PI, 4);
});
