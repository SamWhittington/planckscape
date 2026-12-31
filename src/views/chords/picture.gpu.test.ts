import { expect, test } from 'vitest';
import { onStage } from '../../app/onstage';
import { dice, Thrower } from './chords';
import chords, { heatOf } from './picture';
import { controls } from './view';

test('every chord that was thrown is there, from rim to rim, and no other', async () => {
  const state = { q: 0.6, beta: 5, seed: [3] };
  const { light, picture, draw } = await onStage(chords, controls, state, {
    width: 500,
    height: 500,
    samples: 1,
  });
  await expect.poll(() => picture.facts!()[0].value, { timeout: 8000 }).not.toBe('0');
  draw(12);
  const list = new Thrower(heatOf(state)).throw(dice(3));
  expect(picture.facts!()[0].value).toBe(`${list.length}`);
  const on = (t: number) =>
    [Math.sin(2 * Math.PI * t), -Math.cos(2 * Math.PI * t)].map((x) => 0.86 * x);
  const lit = (x: number, y: number) =>
    light(Math.round(500 + 500 * x) - 1, Math.round(500 + 500 * y) - 1, 3, 3).some((l) => l > 0.03);
  for (const [a, b] of list) {
    const [p, q] = [on(a), on(b)];
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.3) continue;
    for (const u of [0.3, 0.5, 0.7])
      expect(lit(p[0] + u * (q[0] - p[0]), p[1] + u * (q[1] - p[1]))).toBe(true);
  }
  // Places that lie far from all chords are dark.
  let dark = 0;
  for (let i = 0; i < 200; i++) {
    const [x, y] = [
      0.7 * Math.sin(i) * Math.sqrt(((i * 37) % 100) / 100),
      0.7 * Math.cos(i) * Math.sqrt(((i * 37) % 100) / 100),
    ];
    const near = Math.min(
      ...list.map(([a, b]) => {
        const [p, q] = [on(a), on(b)];
        const d = [q[0] - p[0], q[1] - p[1]];
        return Math.abs((x - p[0]) * d[1] - (y - p[1]) * d[0]) / Math.hypot(d[0], d[1]);
      }),
    );
    if (near < 0.03) continue;
    dark++;
    expect(lit(x, y)).toBe(false);
  }
  expect(dark).toBeGreaterThan(50);
});

test('a place is moved along the rim, and another throw is another diagram', async () => {
  const { picture, store } = await onStage(chords, controls);
  const at = (t: number) =>
    ({ x: 0.86 * Math.sin(2 * Math.PI * t), y: -0.86 * Math.cos(2 * Math.PI * t) }) as never;
  picture.grab!(at(0.5))!(at(0.7));
  expect(store.get().points[1]).toBeCloseTo(0.7, 3);
  expect(picture.grab!({ x: 0, y: 0 } as never)).toBeUndefined();
  picture.act!.again();
  expect(store.get().seed).toEqual([2]);
});
