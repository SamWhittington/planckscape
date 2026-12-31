import { WebGLRenderer } from 'three';
import { afterAll, expect, test } from 'vitest';
import { onStage } from '../../app/onstage';
import { Fluid } from './fluid';
import liquid from './picture';
import { begin, HALF, POINTS, sums } from './solver';
import { controls } from './view';

const renderer = new WebGLRenderer();
renderer.getContext().getExtension('EXT_color_buffer_float');
const fluid = new Fluid(renderer);
afterAll(() => {
  fluid.dispose();
  renderer.dispose();
});
const d = (2 * HALF) / POINTS;
const place = (i: number) => (i + 0.5) * d - HALF;

test('on the card a bar turns once and comes back as it was', () => {
  const turn = 0.45;
  const e = Math.sqrt(1 - 4 * turn * turn);
  const data = new Float32Array(4 * POINTS ** 2);
  for (let k = 0; k < POINTS ** 2; k++) {
    const [x, y] = [place(k % POINTS), place(Math.floor(k / POINTS))];
    const R = 1 - (x * x + y * y + e * (x * x - y * y)) / 4;
    data.set([R, -turn * y - ((1 + e) * x) / 2, turn * x - ((1 - e) * y) / 2], 4 * k);
  }
  fluid.begin(data);
  expect(fluid.seek(Math.PI / turn, 1e5)).toBe(true);
  const now = fluid.read();
  let worst = 0;
  for (let k = 0; k < POINTS ** 2; k++)
    if (Math.hypot(place(k % POINTS), place(Math.floor(k / POINTS))) < 5)
      worst = Math.max(worst, Math.abs(now[4 * k] - data[4 * k]));
  // Half a turn, for a bar has two like ends; the last step ends a little beside it.
  expect(worst).toBeLessThan(0.01);
}, 30000);

test('two holes meet, part a little and meet again when 1908.03424 says so', () => {
  fluid.begin(
    begin(
      [
        [-5, -0.8, 1.2, 0],
        [5, 0.8, -1.2, 0],
      ],
      0.99,
    ),
  );
  // The density in the middle: first peak, dip, second peak (appendix A, there with a floor under m).
  for (const [time, density] of [
    [4.23, 1.834],
    [8.19, 1.111],
    [13.5, 1.278],
  ]) {
    fluid.seek(time, 1e5);
    const { middle, spin } = sums(fluid.read());
    expect(Math.exp(middle)).toBeCloseTo(density, 2);
    expect(spin).toBeCloseTo(2 * 0.99 + (1.2 * 1.6) / 2, 1);
  }
  // Back in time, and there again.
  const late = fluid.read();
  fluid.seek(2, 1e5);
  expect(fluid.time).toBeCloseTo(2, 2);
  fluid.seek(13.5, 1e5);
  expect(fluid.read()).toEqual(late);
}, 40000);

test('a hole at rest is drawn as a ball of radius 3', async () => {
  const camera = [-Math.PI / 2, 0, 40];
  // The eye looks at a place 1.1 below the middle of the ball.
  const unit = 400 / (0.3 * 40);
  const across = async (x: number) => {
    const state = { holes: [x, 0, 0, 0], spin: 0, time: 0.01, camera };
    const { light } = await onStage(liquid, controls, state, {
      width: 400,
      height: 400,
      samples: 12,
    });
    return light(0, Math.round(400 + 1.1 * unit), 800);
  };
  const [row, empty] = [await across(0), await across(10)];
  const lit = row
    .map((x, i) => (Math.abs(x - empty[i]) > 0.002 && Math.abs(i - 400) < 200 ? i : -1))
    .filter((i) => i >= 0);
  const wide = (lit.at(-1)! - lit[0] + 1) / 2 / unit;
  // Seen from 40 away a ball looks a little larger than it is.
  expect(wide).toBeGreaterThan(2.93);
  expect(wide).toBeLessThan(3.07);
});

test('a hole is moved, thrown and joined by another', async () => {
  const { picture, store } = await onStage(liquid, controls, {
    time: 0,
    camera: [-Math.PI / 2, 1.5, 30],
  });
  const before = store.get().holes;
  const unit = 1 / (0.3 * 30);
  const at = { x: -5 * unit, y: (-0.8 + 1.1 * Math.cos(1.5)) * unit };
  const drag = picture.grab!(at as never)!;
  drag({ x: at.x - 0.1, y: at.y } as never);
  expect(store.get().holes[0]).toBeLessThan(before[0] - 0.4);
  picture.act!.more();
  expect(store.get().holes.length).toBe(12);
  picture.act!.throw();
  for (let i = 0; i < 20; i++) picture.step!(0.05);
  expect(store.get().time).toBeGreaterThan(0);
});
