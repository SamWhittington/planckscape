import { expect, test } from 'vitest';
import gold from '../../../oracles/charged.json';
import { onStage } from '../../app/onstage';
import { initial } from '../../app/store';
import { radius } from './charged';
import merger, { timeOf } from './picture';
import { controls } from './view';

/** The slider at which the time is s. */
const sliderAt = (s: number) =>
  Math.log(timeOf({ ...initial(controls), time: 0 }) / s) / -Math.log(0.27);
const pieces = (picture: { facts?: () => { value: string }[] }) => picture.facts!()[1].value;

test('in the picture a piece is born between the holes, and at last there is one', async () => {
  const { centre, saddle } = gold.exact.tetrahedron;
  const { picture, store } = await onStage(merger, controls, { time: sliderAt(1.01 * centre) });
  for (const [s, count] of [
    [1.01 * centre, '4'],
    [0.98 * centre, '5'],
    [0.98 * saddle, '1'],
  ] as const) {
    store.set({ time: sliderAt(s) });
    await expect.poll(() => pieces(picture), { timeout: 15000 }).toBe(count);
  }
}, 40000);

test('the last hole is as large in the picture as it must be', async () => {
  const { picture, store, draw, light } = await onStage(merger, controls, {
    camera: [0, 0, 12],
    time: 1,
  });
  await expect.poll(() => picture.facts!()[2].value, { timeout: 15000 }).toMatch(/^9[89]|^100/);
  draw(24);
  const state = store.get();
  const wide = radius(state.mass, state.shrink) ** 2 / timeOf(state);
  // Its rim is the last place at which the picture along a line through the middle is not the backdrop.
  const row = light(0, 300, 600, 1);
  const rows = light(0, 40, 600, 1);
  const lit = row.map((x, i) => (Math.abs(x - rows[i]) > 0.004 ? i : -1)).filter((i) => i >= 0);
  const seen = (lit.at(-1)! - lit[0] + 1) / 2;
  const angle = Math.asin(wide / 12);
  expect(Math.abs(seen / 300 / (Math.tan(angle) / 0.3) - 1)).toBeLessThan(0.08);
}, 40000);

test('a hole can be dragged, and the readings follow', async () => {
  const { picture, store } = await onStage(merger, controls, { camera: [0, 0, 8] });
  const was = store.get().holes;
  const [x, y, z] = was;
  const at = [(x / (8 - z) / 0.3 + 1) / 2, (1 + y / (8 - z) / 0.3) / 2];
  const before = picture.facts!()[0].value;
  const drag = picture.grab!({ x: at[0] * 2 - 1, y: at[1] * 2 - 1 } as never);
  expect(drag).toBeTypeOf('function');
  (drag as (p: unknown) => void)({ x: at[0] * 2 - 1.2, y: at[1] * 2 - 1.2 });
  const moved = store.get().holes.map((v, i) => Math.abs(v - was[i]) > 0.02);
  // One hole has moved, in the plane of the picture.
  expect(new Set(moved.flatMap((m, i) => (m ? [Math.floor(i / 3)] : []))).size).toBe(1);
  expect(picture.facts!()[0].value).not.toBe(before);
});

test('the hole and the wall make a picture before, at and after contact', async () => {
  const { picture, store, draw, light } = await onStage(merger, controls, {
    room: 'wall',
    time: 0.05,
  });
  for (const time of [0.05, 0.25, 0.6]) {
    store.set({ time });
    await expect.poll(() => picture.busy, { timeout: 30_000 }).toBe(false);
    draw(8);
    const all = light(100, 100, 400, 400);
    expect(all.every(Number.isFinite)).toBe(true);
    expect(all.some((x) => x > 0.1)).toBe(true);
  }
  expect(picture.facts!()[0].value).toContain('M');
});
