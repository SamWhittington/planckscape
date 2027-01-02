import { expect, test } from 'vitest';
import { Spring } from './spring';

/** What is seen at each frame while the goal goes from 0 to 1 in jumps, `every` frames apart. */
function follow(rate: number, every: number, frames: number): number[] {
  const spring = new Spring(1, 1e-6);
  let goal = 0;
  return Array.from({ length: frames }, (_, i) => {
    if (i % every === 0 && goal < 1) {
      const next = Math.min(1, goal + every / 60);
      spring.shift([goal], [next]);
      goal = next;
    }
    spring.step(1 / rate);
    return goal + spring.off[0];
  });
}

test('a new goal moves nothing at once, and after a while nothing is left', () => {
  const spring = new Spring(3, 1e-6);
  spring.shift([1, 2, 3], [4, 4, 4]);
  expect([...spring.off]).toEqual([-3, -2, -1]);
  expect(spring.step(0)).toBe(true);
  expect([...spring.off]).toEqual([-3, -2, -1]);
  for (let i = 0; i < 120 && spring.moving; i++) spring.step(1 / 60);
  expect(spring.moving).toBe(false);
  expect([...spring.off]).toEqual([0, 0, 0]);
});

test('it does not swing over, and frames may take as long as they like', () => {
  const at = (steps: number) => {
    const spring = new Spring(1, 1e-9);
    spring.shift([1], [0]);
    for (let i = 0; i < steps; i++) spring.step(0.3 / steps);
    return spring.off[0];
  };
  expect(at(1)).toBeCloseTo(at(50), 5);
  const spring = new Spring(1, 1e-9);
  spring.shift([1], [0]);
  for (let before = 1; spring.step(1 / 60); before = spring.off[0]) {
    expect(spring.off[0]).toBeGreaterThanOrEqual(0);
    expect(spring.off[0]).toBeLessThanOrEqual(before);
  }
});

test('of goals that come in jumps a steady motion is made', () => {
  const seen = follow(60, 6, 70);
  const moves = seen.slice(1).map((x, i) => x - seen[i]);
  // Once it has gathered way no frame moves by much more than the mean, which is 1/60.
  expect(Math.max(...moves) * 60).toBeLessThan(1.35);
  expect(Math.min(...moves.slice(15, 55)) * 60).toBeGreaterThan(0.65);
});
