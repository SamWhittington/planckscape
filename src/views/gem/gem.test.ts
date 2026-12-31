import { expect, test } from 'vitest';
import gold from '../../../oracles/gem.json';
import { move, whole } from '../../maths/lorentz';
import { clausen, Surface } from './rivin';
import { branching, trees, type Branching } from './sample';
import { cutting, fit, hull, stoneOf, volume } from './stone';

test('from the skins of known stones the solver finds these stones', () => {
  for (const { name, corners, volume: expected, ...skin } of gold.stones) {
    const stone = fit(Surface.of(skin as unknown as Branching));
    expect(stone.miss, name).toBeLessThan(1e-8);
    expect(stone.corners.length).toBe(3 * corners);
    // The angles of thin triangles lose half of their digits.
    expect(volume(stone.corners, stone.faces), name).toBeCloseTo(expected, 6);
    expect(volume(stone.corners, hull(stone.corners)), name).toBeCloseTo(expected, 6);
  }
});

test('Clausen’s function: its greatest value, Catalan’s constant, and its symmetry', () => {
  expect(clausen(Math.PI / 3)).toBeCloseTo(1.0149416064096537, 13);
  expect(clausen(Math.PI / 2)).toBeCloseTo(0.915965594177219, 13);
  expect(clausen(-1)).toBeCloseTo(-clausen(1), 14);
  expect(clausen(4) + clausen(2 * Math.PI - 4)).toBeCloseTo(0, 13);
});

test('chance throws the angles as Budd and Curien say', () => {
  for (const { theta, value } of gold.trees) expect(trees(theta)).toBeCloseTo(value, 14);
  // The angle at which the second of two forks hangs, from the sides of the first.
  const n = 40_000;
  const [sum, squares] = [0, 0].map(() => ({ value: 0 }));
  for (let i = 0; i < n; i++) {
    const { forks, lengths } = branching(5, i + 1);
    const [, left, right] = forks[0];
    const [p, q] = [Math.exp(lengths[left]), Math.exp(lengths[right])];
    // The first edge has the length 1: opposite to the left side lies the angle on the right.
    const side = forks[1][0] === left ? p : q;
    const other = p + q - side;
    const opposite = Math.acos((other * other + 1 - side * side) / (2 * other));
    sum.value += opposite / n;
    squares.value += opposite ** 2 / n;
  }
  const spread = Math.sqrt((gold.angles.square - gold.angles.mean ** 2) / n);
  expect(Math.abs(sum.value - gold.angles.mean)).toBeLessThan(4 * spread);
  expect(squares.value).toBeCloseTo(gold.angles.square, 1);
});

test('random stones are convex, and have the skin that was given', () => {
  const misses: number[] = [];
  for (const [n, throws] of [
    [4, 100],
    [7, 100],
    [20, 100],
    [60, 40],
    [120, 12],
    [200, 6],
  ])
    // prettier-ignore
    for (let seed = 1; seed <= throws; seed++) {
      const { corners: p, faces, miss } = stoneOf(n, seed);
      misses.push(miss);
      expect(faces.length).toBe(2 * n - 4);
      if (miss > 1e-8) continue;
      expect(new Set(hull(p).map(name))).toEqual(new Set(faces.map(name)));
    }
  misses.sort((a, b) => a - b);
  expect(misses[misses.length >> 1]).toBeLessThan(1e-9);
  expect(misses[Math.floor(0.9 * misses.length)]).toBeLessThan(1e-6);
});
/** A facet by its corners, from the least one on. */
const name = (f: readonly number[]) => {
  const k = f.indexOf(Math.min(...f));
  return [f[k], f[(k + 1) % 3], f[(k + 2) % 3]].join();
};

test('a motion of hyperbolic space changes neither facets nor volume', () => {
  const { corners, faces } = stoneOf(30, 4);
  const moved = move(whole([1, 2, 3, 4, 0.5, -0.8, 0.3]), corners, new Float64Array(90));
  expect(new Set(hull(moved).map(name))).toEqual(new Set(faces.map(name)));
  expect(volume(moved, faces)).toBeCloseTo(volume(corners, faces), 6);
});

test('each corner is cut after the one from which it splits', () => {
  const { order, parent } = cutting(stoneOf(50, 2).corners);
  expect([...order].sort((a, b) => a - b)).toEqual(Array.from({ length: 50 }, (_, i) => i));
  order.slice(1).forEach((c, i) => expect(order.indexOf(parent[c])).toBeLessThanOrEqual(i));
});
