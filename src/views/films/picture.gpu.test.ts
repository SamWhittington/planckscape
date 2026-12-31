import { Vector3, WebGLRenderer } from 'three';
import { expect, test } from 'vitest';
import { onStage } from '../../app/onstage';
import { onCard } from '../../gpu/compute';
import { Eye } from '../../gpu/eye';
import { regionOf, rim, SPOKES } from './curve';
import { along, crowd, spoke } from './kernel';
import source from './kernel.ts?glsl';
import films from './picture';
import { controls } from './view';

const disc = (x: number, r: number) => [x, 0, ...new Array<number>(SPOKES).fill(r)];

test('the card finds threads and outlines as 64 bits do', () => {
  const gl = new WebGLRenderer().getContext() as WebGL2RenderingContext;
  const cases = Array.from({ length: 200 }, (_, i) => {
    const [a, b] = [1.7 * i, Math.cos(0.9 * i)];
    const h = Math.sqrt(1 - b * b);
    return [0.4 * Math.sin(i), 0.7 * Math.cos(3 * i), 0.2 + ((i * 0.37) % 1), 6 * Math.sin(2.1 * i), h * Math.cos(a), h * Math.sin(a), b, 1.4 * ((i * 0.61) % 1)] as const; // prettier-ignore
  });
  const places = onCard(gl, source, 'vec4(along(x(0).xyz, x(1).xyz, x(0).w), crowd(x(1).w, x(0).w))', cases.flat(), 2); // prettier-ignore
  const radii = onCard(gl, source, 'vec4(spoke(x(0).x, x(0).y, x(1).x, x(1).y, x(1).w, .6283185))', cases.flat(), 2); // prettier-ignore
  cases.forEach(([x, y, z, s, a, b, c, k], i) => {
    const exact = [...along([x, y, z], [a, b, c], s), crowd(k, s)];
    exact.forEach((v, j) =>
      expect(Math.abs(places[4 * i + j] - v)).toBeLessThan(2e-4 * (1 + Math.abs(v))),
    );
    expect(Math.abs(radii[4 * i] - spoke(x, y, a, b, k, 0.6283185))).toBeLessThan(1e-5);
  });
});

/** The eye of the picture, for the same camera. */
const eyeFor = (camera: readonly number[]) => {
  const eye = new Eye(0.3, new Vector3(0, 0, 0.35));
  eye.turn(camera);
  return eye;
};

test('the outline on the table is where the region ends', async () => {
  const [width, height] = [600, 500];
  const first = [0.1, -0.1, 1.1, 1, 0.8, 0.8, 0.9, 1.1, 1, 0.8, 0.8, 0.95];
  const { store, draw, light, picture } = await onStage(
    films,
    controls,
    { first, two: false },
    { width, height, samples: 12 },
  );
  await expect.poll(() => picture.busy, { timeout: 20_000 }).toBe(false);
  draw();
  const eye = eyeFor(store.get().camera);
  const unit = Math.min(width, height);
  for (const f of [0.4, 1.5, 2.9, 4.1, 5.6]) {
    const { at, normal } = rim(regionOf(first), f);
    const see = (d: number) => {
      const p = eye.project([at[0] + d * normal[0], at[1] + d * normal[1], 0]);
      return light(Math.round(width + p.x * unit), Math.round(height + p.y * unit))[0];
    };
    expect(see(0), `${f}`).toBeGreaterThan(0.6);
    expect(see(0.05)).toBeLessThan(0.55 * see(0));
  }
});

test('the hand moves a region and pulls at its rim; near enough, the films join', async () => {
  const { store, picture } = await onStage(films, controls, {
    first: disc(-0.9, 0.7),
    second: disc(0.9, 0.7),
  });
  const eye = eyeFor(store.get().camera);
  const seen = (x: number, y: number) => eye.project([x, y, 0]);
  const value = (name: string) => picture.facts!().find((f) => f.name === name)?.value;
  await expect.poll(() => value('The film'), { timeout: 20_000 }).toBe('one for each');
  picture.grab!(seen(0.9, 0.1))!(seen(0.62, 0.1));
  expect(store.get().second[0]).toBeCloseTo(0.62, 2);
  await expect.poll(() => value('The film'), { timeout: 20_000 }).toBe('joins both rims');
  picture.grab!(seen(-1.6, 0))!(seen(-1.8, 0));
  expect(store.get().first[2 + 5]).toBeCloseTo(0.9, 2);
  // Beside both the hand turns the view.
  expect(picture.grab!(seen(0, -1.9))).toBeUndefined();
  picture.act!.draw();
  const stroke = picture.grab!(seen(1.4, -1))!;
  for (let i = 1; i <= 30; i++) {
    const f = (2 * Math.PI * i) / 30;
    stroke(seen(0.9 + 0.5 * Math.cos(f), -1 + 0.5 * Math.sin(f)));
  }
  expect(store.get().second[0]).toBeCloseTo(0.9, 1);
  expect(store.get().second[1]).toBeCloseTo(-1, 1);
});
