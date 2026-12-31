import { expect, test } from 'vitest';
import gold from '../../oracles/orbits.json';
import {
  circle,
  circling,
  drift,
  echo,
  flux,
  lastStable,
  lightCircles,
  shadow,
  thinning,
} from './orbits';

test('circles of light and the last of matter (oracles/orbits.py)', () => {
  for (const [a, near, far, last] of gold.circles) {
    expect(lightCircles(a, 0)[0]).toBeCloseTo(near, 9);
    expect(lightCircles(a, 0)[1]).toBeCloseTo(far, 9);
    expect(lastStable(a, 0)).toBeCloseTo(last, 9);
  }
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

test('light that circles at 2 and 3 masses, spin 0.94', () => {
  for (const [r, lambda, eta] of gold.circling) {
    const [L, K] = circling(r, 0.94, 0);
    expect(L).toBeCloseTo(lambda, 11);
    expect(K - (L - 0.94) ** 2).toBeCloseTo(eta, 10);
  }
});

test('the disc of Page and Thorne: flux, where it is greatest, and all of its energy', () => {
  for (const [a, at2, top, whole] of gold.flux) {
    const inner = flux(a, 0, 2 * lastStable(a, 0), 4000);
    expect(inner.F.at(-1)! / at2).toBeCloseTo(1, 5);
    const near = flux(a, 0, 20, 20_000);
    expect(near.r[near.F.indexOf(Math.max(...near.F))] / top).toBeCloseTo(1, 2);
    // What reaches infinity is the energy that matter loses down to the last stable circle.
    const { r, F } = flux(a, 0, 1e6, 60_000);
    const out = r.map((x, k) => 2 * Math.PI * F[k] * x * circle(x, a, 0)[2]);
    const sum = r.slice(1).reduce((s, x, k) => s + (x - r[k]) * (out[k] + out[k + 1]), 0);
    expect(sum).toBeCloseTo(whole, 3);
    expect(1 - circle(r[0], a, 0)[2]).toBeCloseTo(whole, 9);
  }
});

test('the echoes of light: spin 0.94, radius 2.35', () => {
  const { growth, turn, delay } = echo(2.35, 0.94, 0);
  [growth, turn, delay].forEach((x, i) => expect(x).toBeCloseTo(gold.echo[i], 9));
});

test('width and height of the shadow from far away', () => {
  for (const [a, degrees, width, height] of gold.shadow) {
    const r = 1e8;
    const { rims } = shadow(r, (degrees * Math.PI) / 180, a, 0, 721);
    expect(r * (rims[0][1] + rims[720][1])).toBeCloseTo(width, 5);
    const tall = Math.max(...rims.map(([, size], i) => size * Math.sin((Math.PI * i) / 720)));
    expect(2 * r * tall).toBeCloseTo(height, 4);
  }
});

test('without spin each echo is exp(pi) times thinner, and comes half a turn later', () => {
  const { growth, turn, delay } = echo(3 + 1e-9, 1e-7, 0);
  expect(growth).toBeCloseTo(Math.PI, 5);
  expect(Math.abs(turn)).toBeLessThan(Math.PI + 1e-4);
  expect(delay).toBeCloseTo(3 * Math.sqrt(3) * Math.PI, 4);
});

test('the rings measured on rays thin out as the theory says', () => {
  for (const [a, q2, th] of [
    [0.94, 0, 1.4],
    [0.5, 0.3, 0.6],
    [0.05, 0, 1.2],
  ]) {
    const { rims } = shadow(20, th, a, q2, 5);
    const c = rims[2][0];
    expect(thinning(20, th, a, q2, c) / Math.exp(echo(c, a, q2).growth)).toBeCloseTo(1, 4);
  }
});

test('the shadow without spin: sin(angle) = sqrt(27) sqrt(1 - 2/r) / r (Synge 1966)', () => {
  for (const r of [8, 27, 1000]) {
    const { middle, rims } = shadow(r, 1.1, 0, 0, 9);
    for (const [, size] of rims)
      expect(Math.sin(Math.atan(size)) / ((Math.sqrt(27) * Math.sqrt(1 - 2 / r)) / r)).toBeCloseTo(
        1,
        3,
      );
    expect(Math.abs(middle) * r).toBeLessThan(0.01);
  }
});

test('one who falls drifts in the azimuth of ingoing light at the rate a / ((r^2 + a^2)(1 + v))', () => {
  const [a, q2] = [0.8, 0.1];
  const rate = (r: number) =>
    a / ((r * r + a * a) * (1 + Math.sqrt((2 * r - q2) / (r * r + a * a))));
  for (const r of [0.7, 1.6, 5, 40])
    expect((drift(r * 1.001, a, q2) - drift(r * 0.999, a, q2)) / (0.002 * r)).toBeCloseTo(
      rate(r),
      4,
    );
  expect(drift(1e6, a, q2)).toBeCloseTo(0, 5);
});
