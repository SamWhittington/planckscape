import { WebGLRenderer } from 'three';
import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { onStage } from '../../app/onstage';
import { onCard } from '../../gpu/compute';
import { Eye } from '../../gpu/eye';
import { end, kept, place } from './kernel';
import source from './kernel.ts?glsl';
import { angleOf } from './message';
import carpentry, { CUT } from './picture';
import { controls } from './view';

test('the card cuts where 64 bits cut', () => {
  const gl = new WebGLRenderer().getContext() as WebGL2RenderingContext;
  const cases = Array.from(
    { length: 200 },
    (_, i) => [1.5 * Math.sin(i), 1.2 * Math.cos(2 * i), 2 + (i % 5) / 2, (i % 9) / 12] as const,
  );
  const card = onCard(
    gl,
    source,
    'vec4(place(x(0).x, x(0).y), end(x(0).x, x(0).z, x(0).w))',
    cases.flat(),
  );
  cases.forEach(([T, x, C, K], i) => {
    [...place(T, x), end(T, C, K)].forEach((v, k) =>
      expect(Math.abs(card[4 * i + k] - v)).toBeLessThan(2e-4 * (1 + Math.abs(v))),
    );
    const [a, b, c] = place(T, x);
    void c;
    expect(Number.isFinite(kept(a, b, C, K))).toBe(true);
  });
});

test('the golden edges are where the planes cut the glass', async () => {
  const [width, height] = [600, 600];
  const { light, store } = await onStage(
    carpentry,
    controls,
    { kick: 0.5 },
    { width, height, samples: 12 },
  );
  const eye = new Eye(0.3, new Vector3(0, 0, 0.12));
  eye.turn(store.get().camera);
  let gold = 0;
  const times = [-0.9, -0.6, -0.3, 0.3, 0.6, 0.9, 1.2];
  for (const T of times)
    for (const side of [1, -1]) {
      const [a, b, c] = place(T, side * end(T, CUT, 0.5));
      const { x, y } = eye.project([a, c, b]);
      const [px, py] = [Math.round(width + x * height), Math.round(height + y * height)];
      const here = Math.max(...light(px - 2, py - 2, 5, 5));
      if (here > 0.03) gold++;
    }
  expect(gold).toBeGreaterThan(11);
});

test('the place of sending is pulled along the end', async () => {
  const { picture, store } = await onStage(carpentry, controls);
  const eye = new Eye(0.3, new Vector3(0, 0, 0.12));
  eye.turn(store.get().camera);
  const at = (t: number) => {
    const T = -angleOf(t, CUT);
    const [a, b, c] = place(T, end(T, CUT, 0));
    return eye.project([a, c, b]) as never;
  };
  expect(picture.facts!()[0].value).toBe('comes through');
  picture.grab!(at(1.6))!(at(0.6));
  expect(store.get().early).toBeCloseTo(0.6, 1);
  expect(picture.facts!()[0].value).toBe('is lost');
});
