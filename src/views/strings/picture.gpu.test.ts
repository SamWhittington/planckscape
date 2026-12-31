import { WebGLRenderer } from 'three';
import { expect, test } from 'vitest';
import { onStage } from '../../app/onstage';
import { initial } from '../../app/store';
import { onCard } from '../../gpu/compute';
import { Eye } from '../../gpu/eye';
import source from './kernel.ts?glsl';
import { phase, power } from './kernel';
import { LENGTH, loopOf, place } from './loop';
import strings from './picture';
import { controls } from './view';
import { radiated } from './waves';

test('the card adds up waves as 64 bits do', () => {
  const gl = new WebGLRenderer().getContext() as WebGL2RenderingContext;
  const cases = Array.from(
    { length: 200 },
    (_, i) => [1 + (i % 64), ((i * 37) % 100) / 100, Math.sin(i) / 3, Math.cos(3 * i)] as const,
  );
  const waves = onCard(
    gl,
    source,
    'vec4(phase(x(0).x, x(0).y, x(0).z, x(0).w, 1. / 256.), 0, 0)',
    cases.flat(),
  );
  cases.forEach(([m, u, a, r], i) =>
    phase(m, u, a, r, 1 / 256).forEach((x, k) =>
      expect(Math.abs(x - waves[4 * i + k]) * 256).toBeLessThan(2e-3),
    ),
  );
  const pairs = cases.map((_, i) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => Math.sin(i * 1.7 + k * k)));
  const powers = onCard(gl, source, 'vec4(power(2., x(0), x(1)), 0, 0, 0)', pairs.flat(), 2);
  pairs.forEach((p, i) => {
    const exact = power(2, p.slice(0, 4) as never, p.slice(4) as never);
    expect(Math.abs(powers[4 * i] - exact)).toBeLessThan(1e-4 * (1 + Math.abs(exact)));
  });
});

test('the reading is the power that theory gives', async () => {
  const { picture, store } = await onStage(strings, controls);
  const loop = loopOf(store.get().first, store.get().second);
  const expected = radiated(loop.a, loop.b, store.get().tone, 64);
  expect(Number(picture.facts!()[2].value) / expected).toBeCloseTo(1, 1);
});

test('the string is seen where its two waves put it', async () => {
  // The picture is wide: the string stands to the right of its middle by 0.47 of half its width.
  const [width, height] = [800, 400];
  const { light, store } = await onStage(strings, controls, {}, { width, height, samples: 12 });
  const { first, second, camera } = { ...initial(controls), ...store.get() };
  const loop = loopOf(first, second);
  const eye = new Eye(0.3);
  eye.turn([camera[0], camera[1], 0.76 * camera[2]]);
  const time = loop.cusps[0].t - 0.012 * LENGTH;
  let seen = 0;
  for (let i = 0; i < 40; i++) {
    const { x, y } = eye.project(place(loop, time, (i / 40) * LENGTH));
    // In units of half the height, from the middle of the string; two device pixels for each CSS pixel.
    const [px, py] = [Math.round(width + (0.47 * 2 + x) * height), Math.round(height + y * height)];
    if (light(px - 2, py - 2, 5, 5).some((v) => v > 0.12)) seen++;
  }
  expect(seen).toBeGreaterThan(36);
});

test('a curve is drawn by hand, and a knot is pulled', async () => {
  const { picture, store } = await onStage(strings, controls, {}, { width: 800, height: 400 });
  const before = store.get();
  const centre = { x: -0.49 * 2, y: 0 };
  const at = (f: number, r: number) =>
    ({ x: centre.x + r * Math.cos(f), y: centre.y + 0.05 + r * Math.sin(f) }) as never;
  const drag = picture.grab!(at(0, 0.3))!;
  for (let i = 1; i < 30; i++) drag(at((i * 2 * Math.PI) / 30, 0.3));
  const now = store.get();
  expect(now.second).not.toEqual(before.second);
  expect(now.first).toEqual(before.first);
  // Beside the glass the hand turns the eye.
  expect(picture.grab!({ x: 1.6, y: 0.8 } as never)).toBeUndefined();
});
