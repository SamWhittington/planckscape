import { afterEach, expect, test } from 'vitest';
import { Pass } from './pass';
import { Stage, type Picture } from './stage';

const host = document.createElement('div');
host.style.cssText = 'width: 160px; height: 100px; position: fixed; left: 0; top: 0';
document.body.append(host);
let stage: Stage;
afterEach(() => stage.dispose());

const PRELUDE = 'precision highp float; uniform vec3 lens; uniform float value; out vec4 colour;';
/** A picture made of one shader. */
const picture = (body: string, more: Partial<Picture> = {}) => {
  const pass = new Pass(
    `${PRELUDE} void main() { vec2 p = (gl_FragCoord.xy - lens.xy) * lens.z; ${body} }`,
    {
      lens: { value: null as unknown },
      value: { value: 0 },
    },
  );
  return (s: Stage): Picture => ({
    draw(frame) {
      pass.uniforms.lens.value = frame.lens;
      pass.uniforms.value.value = frame.sample;
      pass.draw(s.renderer, frame.target);
    },
    dispose: () => pass.dispose(),
    ...more,
  });
};
const start = async (make: (s: Stage) => Picture) => {
  stage = new Stage(host);
  stage.show(make);
  await expect.poll(() => stage.width).toBe(160);
};

test('the mean of the samples is what is shown', async () => {
  await start(picture('colour = vec4(value, 2., 0., 1.);'));
  stage.settle(5);
  const [r, g] = stage.read(10, 10, 1, 1);
  expect(r).toBeCloseTo((0 + 1 + 2 + 3 + 4) / 5, 2);
  expect(g).toBeCloseTo(2, 2);
});

test('edges are smoothed to the share of the pixel that they cover', async () => {
  // A half-plane that ends 30 % into the pixel to the right of the middle (100 pixels are a unit).
  await start(picture('colour = vec4(p.x * 100. < 0.3 ? 1. : 0., 0., 0., 1.);'));
  const { width } = stage.settle(48);
  expect(width).toBe(320);
  const row = stage.read(157, 100, 6, 1).filter((_, i) => i % 4 === 0);
  expect(row[0]).toBeCloseTo(1, 2);
  expect(row[5]).toBeCloseTo(0, 2);
  expect(row.reduce((a, b) => a + b, 0)).toBeCloseTo(3.3, 1);
});

test('the panel moves the middle of the picture, and the pointer knows it', async () => {
  await start(picture('colour = vec4(length(p) < 0.2, 0., 0., 1.);'));
  stage.cover(60, 0);
  stage.settle(1);
  expect(stage.read(100, 100, 1, 1)[0]).toBeCloseTo(1);
  expect(stage.read(160, 100, 1, 1)[0]).toBeCloseTo(0);
  const box = stage.canvas.getBoundingClientRect();
  expect(stage.place(box.left + 50, box.top + 50)).toEqual({ x: 0, y: 0 });
  expect(stage.place(box.left + 100, box.top + 50).x).toBeCloseTo(1);
});

test('a picture comes to rest, and time moves it on', async () => {
  await start(picture('colour = vec4(1.);'));
  await expect.poll(() => stage.canvas.hasAttribute('data-still'), { timeout: 3000 }).toBe(true);
  expect(stage.time).toBe(0);
  stage.show(picture('colour = vec4(1.);', { step: () => true }));
  await expect.poll(() => stage.time).toBeGreaterThan(0.1);
  expect(stage.canvas.hasAttribute('data-still')).toBe(false);
  stage.playing = false;
  await expect.poll(() => stage.canvas.hasAttribute('data-still'), { timeout: 3000 }).toBe(true);
});

test('what a person has set going runs also while all else is paused', async () => {
  const more = { step: () => true, urged: true };
  await start(picture('colour = vec4(1.);', more));
  stage.playing = false;
  const before = stage.time;
  await expect.poll(() => stage.time).toBeGreaterThan(before + 0.1);
});

test('a picture that waits for numbers is not at rest', async () => {
  let busy = true;
  const make = picture('colour = vec4(1.);');
  await start((s) => Object.defineProperty(make(s), 'busy', { get: () => busy }));
  await new Promise((r) => setTimeout(r, 1500));
  expect(stage.canvas.hasAttribute('data-still')).toBe(false);
  busy = false;
  stage.invalidate();
  await expect.poll(() => stage.canvas.hasAttribute('data-still'), { timeout: 3000 }).toBe(true);
});

test('fifty pictures leave nothing behind', async () => {
  await start(picture('colour = vec4(1.);'));
  stage.settle(1);
  const before = { ...stage.renderer.info.memory };
  for (let i = 0; i < 50; i++) {
    stage.show(picture(`colour = vec4(${i}.);`));
    stage.settle(1);
  }
  expect(stage.renderer.info.memory).toEqual(before);
  expect(stage.renderer.info.programs!.length).toBeLessThan(12);
});
