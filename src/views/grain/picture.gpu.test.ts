import { describe, expect, test } from 'vitest';
import { onStage } from '../../app/onstage';
import { Eye } from '../../gpu/eye';
import { closed } from './kernel';
import picture, { startOf } from './picture';
import view, { controls } from './view';

const SIZE = { width: 400, height: 400, repair: view.repair };
const CUBE = [1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1];
/** The eye looks along −x at the cube, whose sides are drawn 2 / √(6/4π)/2 = 0.7236 from the middle. */
const HALF = 0.5 / Math.sqrt(6 / (4 * Math.PI));
const facing = { faces: 6, shape: CUBE, twin: false, camera: [0, 0, 6] };

describe('the picture', () => {
  test('shows the cube as wide as it is', async () => {
    const { light } = await onStage(picture, controls, facing, { ...SIZE, samples: 12 });
    const row = light(0, 460, 800, 1);
    const lit = row.map((x, i) => (x > 0.05 ? i : -1)).filter((i) => i >= 0);
    // The golden edges stand out by their own thickness, and the nearer face is the larger one.
    const expected = ((HALF + 0.021) / ((6 - HALF) * 0.3)) * 400;
    expect(Math.abs((lit.at(-1)! - lit[0]) / 2 - expected)).toBeLessThan(5);
  });

  test('a face that is pulled stays under the hand, and the others make room', async () => {
    const { store, picture: p } = await onStage(picture, controls, facing, SIZE);
    const eye = new Eye(0.3);
    eye.turn([0, 0, 6]);
    const before = eye.ray({ x: 0, y: 0 });
    expect(before.x).toBeCloseTo(-1, 12);
    const hold = p.grab!({ x: 0, y: 0 })!;
    hold({ x: 0.15, y: 0.1 });
    const { shape, time } = store.get();
    expect(time).toBe(0);
    const s = startOf({ ...store.get() });
    // Every face has the area 1, and together they close up.
    for (let i = 0; i < 6; i++) expect(Math.hypot(...shape.slice(3 * i, 3 * i + 3))).toBeCloseTo(1, 9); // prettier-ignore
    for (const k of [0, 1, 2]) expect(shape.reduce((t, x, i) => t + (i % 3 === k ? x : 0), 0)).toBeCloseTo(0, 9); // prettier-ignore
    expect(s.volume).toBeLessThan(1);
    // The face that was held looks to where the hand went: to the right, which is +y, and up.
    expect(shape[1]).toBeGreaterThan(0.2);
    expect(shape[2]).toBeGreaterThan(0.13);
    // Held at the same place, it does not go on.
    hold({ x: 0.15, y: 0.1 });
    expect(store.get().shape).toEqual(shape);
    p.drop!();
    // Beside the grain there is nothing to hold: there the eye turns.
    expect(p.grab!({ x: 0.95, y: 0.9 })).toBeUndefined();
  });

  test('pulled to where no grain is left, the face stays at the last place where there is one', async () => {
    const { store, picture: p } = await onStage(picture, controls, { ...facing, faces: 4, shape: [] }, SIZE); // prettier-ignore
    const hold = p.grab!({ x: 0, y: 0 })!;
    for (let i = 0; i < 60; i++) hold({ x: 1.2 * Math.sin(0.7 * i), y: 1.2 * Math.cos(1.1 * i) });
    const { shape } = store.get();
    expect(shape.every(Number.isFinite)).toBe(true);
    expect(closed(shape, [1, 1, 1, 1])).not.toBeNull();
    expect(p.facts!()[0].value).toMatch(/^0\.\d+$/);
  });
});

test('time moves the grain and not its volume, and at the end a new film begins where it is', async () => {
  const { store, picture: p } = await onStage(picture, controls, { faces: 5, seed: [6] }, SIZE);
  const volume = () => Number(p.facts!()[0].value);
  const first = volume();
  for (let i = 0; i < 300; i++) p.step!(1 / 30);
  expect(store.get().time).toBeGreaterThan(10);
  expect(volume()).toBeCloseTo(first, 5);
  store.set({ time: 59.99 });
  for (let i = 0; i < 400 && store.get().time > 1; i++) p.step!(1 / 30);
  expect(store.get().time).toBeLessThan(1);
  expect(store.get().shape.length).toBe(15);
  expect(volume()).toBeCloseTo(first, 4);
});
