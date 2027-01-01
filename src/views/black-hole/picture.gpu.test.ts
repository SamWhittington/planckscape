import { expect, test } from 'vitest';
import { onStage } from '../../app/onstage';
import type { StateOf } from '../../app/view';
import { shadow } from '../../light/orbits';
import blackHole, { radiusOf } from './picture';
import { controls } from './view';

const [WIDTH, HEIGHT] = [500, 300];
async function draw(state: Partial<StateOf<typeof controls>>, samples: number) {
  const it = await onStage(blackHole, controls, state, {
    width: WIDTH,
    height: HEIGHT,
    samples: 1,
  });
  // The files of the sky arrive in their time; until then the picture is not at rest.
  it.stage.invalidate();
  await expect.poll(() => 'still' in it.stage.canvas.dataset).toBe(true);
  it.draw(samples);
  return it;
}

test.each([
  [0, 0, 1.2],
  [0.94, 0, 1.3],
  [0.6, 0.7, 0.8],
])(
  'the shadow in the picture is as wide as theory says: spin %f, charge %f',
  async (spin, charge, th) => {
    const distance = 20;
    const camera = [0.4, Math.PI / 2 - th, distance];
    const { light } = await draw({ spin, charge, gas: 'none', camera }, 12);
    const row = light(0, HEIGHT, 2 * WIDTH);
    // A tangent of 0.38 is half the height of the picture.
    const { middle, rims } = shadow(distance, th, spin, charge ** 2, 3);
    const at = Math.round(WIDTH + (middle / 0.38) * HEIGHT);
    expect(row[at]).toBe(0);
    let [west, east] = [at, at];
    while (row[west] === 0) west--;
    while (row[east] === 0) east++;
    const expected = ((rims[0][1] + rims[2][1]) / 0.38) * HEIGHT;
    expect(Math.abs(east - west - 1 - expected)).toBeLessThan(2);
  },
);

test('unfolded by nothing, the ring is the ordinary picture', async () => {
  const state = { spin: 0.94, gas: 'thin' as const, camera: [0.25, 0.4, 20] };
  const pick = async (unfold: number) =>
    (await draw({ ...state, unfold }, 4)).light(200, 200, 60, 6);
  const [a, b] = [await pick(0), await pick(0.0001)];
  const size = a.reduce((s, x) => s + x, 0) / a.length;
  const error = a.reduce((s, x, i) => s + Math.abs(x - b[i]), 0) / a.length;
  expect(size).toBeGreaterThan(0.01);
  expect(error / size).toBeLessThan(0.02);
});

test.each([
  [0.94, 0],
  [0, 0],
])('a fall goes on through the horizon to its end: spin %f, charge %f', async (spin, charge) => {
  const { stage, store, picture, draw } = await onStage(blackHole, controls, { spin, charge });
  const brightest = () => {
    const { width, height } = draw(1);
    return stage.read(0, 0, width, height).reduce((a, b) => Math.max(a, b), 0);
  };
  const outer = 1 + Math.sqrt(1 - spin ** 2 - charge ** 2);
  picture.act!.dive();
  let [within, before] = [0, Infinity];
  for (let t = 0; picture.urged; t += 1 / 30) {
    expect(t).toBeLessThan(25);
    picture.step!(1 / 30);
    const r = radiusOf(store.get());
    expect(r).toBeLessThan(before);
    before = r;
    if (r < outer) within += 1 / 30;
    // The eye closes with the last of the way, and not before.
    if (Math.round(30 * t) % 30 === 0 && picture.urged) expect(brightest()).toBeGreaterThan(0.5);
  }
  expect(within).toBeGreaterThan(5);
  expect(store.get().depth).toBe(1);
  expect(picture.look!.exposure).toBe(0);
  await expect.poll(() => picture.figure!()?.title).toMatch(/end of your fall/);
});

test('deep inside a hole without spin the ring of light has no gaps', async () => {
  // To the west, along the edge of the dark; the disc would hide a part of it.
  const { light } = await draw(
    { spin: 0, gas: 'none', observer: 'falls', depth: 0.88, gaze: [-1.35, 0] },
    4,
  );
  const rows = Array.from({ length: 30 }, (_, i) => Math.max(...light(0, 20 * i, 2 * WIDTH)));
  expect(Math.min(...rows)).toBeGreaterThan(0.005);
});

test('who takes hold of the picture looks where they want, and goes on falling', async () => {
  const { store, picture } = await onStage(blackHole, controls);
  picture.act!.dive();
  for (let i = 0; i < 60; i++) picture.step!(1 / 30);
  picture.grab!({ x: 0, y: 0 })!({ x: 1, y: 0.2 });
  const { gaze, depth } = store.get();
  picture.step!(1 / 30);
  expect(store.get().gaze).toEqual(gaze);
  expect(store.get().depth).toBeGreaterThan(depth);
  // Whoever sets the depth by hand ends the fall.
  store.set({ depth: 0.5 });
  expect(picture.urged).toBe(false);
});
