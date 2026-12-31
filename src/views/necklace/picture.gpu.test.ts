import { expect, test } from 'vitest';
import { onStage } from '../../app/onstage';
import { Eye } from '../../gpu/eye';
import { History, SLICES } from './history';
import necklace, { radius, ring } from './picture';
import { controls } from './view';

const [WIDTH, HEIGHT] = [500, 500];

test('each bead covers the disc that its triangles ask for, and every browser throws the same dice', async () => {
  const camera = [-Math.PI / 2, 0, 28.5];
  const { picture, draw, light } = await onStage(
    necklace,
    controls,
    { camera, age: 60 },
    { width: WIDTH, height: HEIGHT },
  );
  await expect.poll(() => picture.busy, { timeout: 30000 }).toBe(false);
  draw(8);
  const h = new History(8000, 3, 1);
  h.reach(60);
  const { area } = h.universe;
  // The same numbers in every engine: the sum of squares of the areas is a mark of this history.
  expect([...area].reduce((a, b) => a + b * b, 0)).toBe(491812);

  const radii = Array.from(area, radius);
  const { size, at } = ring(radii);
  const eye = new Eye(0.3);
  eye.turn(camera);
  const row = (y: number) => light(0, y, 2 * WIDTH);
  let measured = 0;
  for (let i = 0; i < SLICES; i++) {
    if (area[i] < 100) continue;
    const f = at[i] - Math.PI / 2;
    const p = eye.project([size * Math.cos(f), 0, size * Math.sin(f)]);
    // Along the line through its middle that points away from the middle of the ring no other bead is met.
    const [x, y] = [WIDTH + p.x * HEIGHT, HEIGHT + p.y * HEIGHT];
    if (Math.abs(Math.cos(f)) < 0.75) continue;
    const list = row(Math.round(y));
    const [from, step] = [Math.round(x), Math.sign(Math.cos(f))];
    // From outside inwards, until something is brighter than the night.
    let k = WIDTH - Math.abs(from - WIDTH) - 1;
    while (list[from + step * k] < 0.02) k--;
    // The rim of a ball appears a little outside its middle plane.
    const seen = (radii[i] / Math.sqrt(p.depth ** 2 - radii[i] ** 2) / 0.3) * HEIGHT;
    expect(Math.abs(k - seen), `bead ${i}: ${k} pixels, not ${seen}`).toBeLessThan(
      0.03 * seen + 1.5,
    );
    measured++;
  }
  expect(measured).toBeGreaterThan(3);
}, 60000);

test('a bead that is pulled makes gravity weaker, and a touch chooses a bead', async () => {
  const { picture, store } = await onStage(
    necklace,
    controls,
    { age: 5 },
    { width: 400, height: 400 },
  );
  await expect.poll(() => picture.busy, { timeout: 30000 }).toBe(false);
  expect(picture.grab!({ x: 0, y: 0 })).toBeUndefined();
  picture.tap!({ x: 0.6, y: 0 });
  picture.tap!({ x: 0.6, y: 0.03 });
  expect(store.get().chosen[0]).toBeGreaterThan(16);
  const follow = picture.grab!({ x: 0, y: -0.65 })!;
  follow({ x: 0, y: -1.15 });
  expect(store.get().k0).toBeCloseTo(6, 1);
  await expect.poll(() => picture.busy, { timeout: 30000 }).toBe(false);
  expect(picture.words!()).toContain('without order');
});
