import { expect, test } from 'vitest';
import { onStage } from '../../app/onstage';
import { river } from './kernel';
import bounce from './picture';
import { placeOf, space, timeAt } from './space';
import { controls } from './view';

const size = { width: 300, height: 300, samples: 6 };

test('the star on the map is as large as it should be, and the hand moves its surface', async () => {
  const camera = [0.6, 0, 14];
  const { picture, store, light, draw } = await onStage(
    bounce,
    controls,
    { mass: 0.7, time: -0.5, camera },
    size,
  );
  const { a, turn } = space(0.7);
  const r = () => (a / 2 + 4.5 * timeAt(store.get().time, space(0.7)) ** 2) ** (1 / 3);
  /** From the first to the last bright column round the middle; single grains of the river do not count. */
  const lit = () => {
    const rows = Array.from({ length: 41 }, (_, i) => light(0, 280 + i, 600));
    const middle = rows[0].map((_, x) => rows.map((row) => row[x]).sort((p, q) => p - q)[20]);
    return middle.findLastIndex((v) => v > 0.12) - middle.findIndex((v) => v > 0.12) + 1;
  };
  /** Pixels across a ball of this radius, seen from so far. */
  const across = (x: number) => (2 * 300 * x) / (0.3 * Math.sqrt(14 ** 2 - x * x));
  draw();
  expect(Math.abs(lit() - across(r()))).toBeLessThan(0.1 * across(r()) + 4);
  // Pressed together, it gives way to its least size, and comes out on the other side.
  const hold = picture.grab!({ x: 0.2, y: 0 })!;
  hold({ x: 0.002, y: 0 });
  expect(store.get().time).toBe(0);
  hold({ x: 0.2, y: 0 });
  expect(store.get().time).toBeCloseTo(0.5, 3);
  expect(turn).toBeLessThan(r());
});

test('the black disc over the white hole ends where the model says', async () => {
  const room = space(1);
  const r = 1.4;
  const { light } = await onStage(
    bounce,
    controls,
    { where: 'ride', time: placeOf(r, room), gaze: [0, Math.PI / 2 - 1e-6] },
    size,
  );
  // Straight above is the middle. Light comes from this side if its cosine with the outward direction is below 1/v.
  const cos = 1 / river(1 / r, room.a);
  const edge = (300 * Math.tan(Math.acos(cos))) / 0.95;
  const row = light(0, 300, 600);
  expect(row[300]).toBe(0);
  // Just outside the edge the light is too red to be seen: the disc is never smaller.
  const first = row.slice(300).findIndex((v) => v > 1e-4);
  expect(first).toBeGreaterThan(edge - 2);
  expect(first).toBeLessThan(1.25 * edge);
});
