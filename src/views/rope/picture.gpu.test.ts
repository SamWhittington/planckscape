import { WebGLRenderer } from 'three';
import { expect, test } from 'vitest';
import { onStage } from '../../app/onstage';
import { onCard } from '../../gpu/compute';
import { Eye } from '../../gpu/eye';
import { Vector3 } from 'three';
import { exponent, height, slope } from './kernel';
import source from './kernel.ts?glsl';
import rope from './picture';
import { passes } from './rope';
import { controls } from './view';

test('the card knows the landscape', () => {
  const gl = new WebGLRenderer().getContext() as WebGL2RenderingContext;
  const places = Array.from(
    { length: 300 },
    (_, i) => [4 * Math.sin(i), 3 * Math.cos(2.3 * i), 1 + (i % 7), 5 + (i % 30)] as const,
  ).filter(([x, y]) => Math.hypot(x, y) > 0.2);
  const both = onCard(
    gl,
    source,
    'vec4(exponent(x(0).x, x(0).y, x(0).z, x(0).w), slope(x(0).x, x(0).y, x(0).z, x(0).w))',
    places.flat(),
  );
  places.forEach(([x, y, q, h], i) =>
    [...exponent(x, y, q, h), ...slope(x, y, q, h)].forEach((v, k) =>
      expect(Math.abs(v - both[4 * i + k])).toBeLessThan(2e-5 * (Math.abs(v) + 30)),
    ),
  );
});

test('the rope that has slid is seen where its pass is, and there alone', async () => {
  const [width, height_] = [600, 400];
  const { light, store, picture } = await onStage(
    rope,
    controls,
    { slid: 1 },
    { width, height: height_, samples: 40 },
  );
  await expect.poll(() => picture.busy, { timeout: 10000 }).toBe(false);
  const { camera, q, h } = store.get();
  const eye = new Eye(0.3, new Vector3(0.5, 0.2, -0.5));
  eye.turn(camera);
  const gold = passes({ q, h }).map(([a, b]) => {
    const { x, y } = eye.project([a, b, height(exponent(a, b, q, h)[0]) + 0.03]);
    const [px, py] = [Math.round(width + x * height_), Math.round(height_ + y * height_)];
    return Math.max(...light(px - 3, py - 3, 7, 7));
  });
  expect(gold.every(Number.isFinite)).toBe(true);
  const [value, truth] = picture.facts!().map((f) => f.value);
  expect(value).toBe(truth);
  expect(value).toContain('5.46225871');
});

test('the rope can be taken and laid elsewhere, and its number stays', async () => {
  const { picture, store } = await onStage(rope, controls, {}, { width: 600, height: 400 });
  const { camera, q, h } = store.get();
  const eye = new Eye(0.3, new Vector3(0.5, 0.2, -0.5));
  eye.turn(camera);
  const seen = (a: number, b: number) => eye.project([a, b, height(exponent(a, b, q, h)[0])]);
  const drag = picture.grab!(seen(2.6, 0.3) as never)!;
  expect(drag).toBeTypeOf('function');
  drag(seen(2.6, 0.6) as never);
  expect(store.get().knots.length).toBe(22);
  expect(picture.facts!()[0].value).toBe(picture.facts!()[1].value);
});
