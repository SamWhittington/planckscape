import { afterEach, expect, test } from 'vitest';
import { Eye } from '../gpu/eye';
import { Stage } from '../gpu/stage';
import { Bodies, PORCELAIN, type Body } from './bodies';
import { ball, sheet } from './shapes';

const host = document.createElement('div');
host.style.cssText = 'width: 200px; height: 200px; position: fixed; left: 0; top: 0';
document.body.append(host);
let stage: Stage;
afterEach(() => stage.dispose());

async function stand(make: (bodies: Bodies) => Body) {
  stage = new Stage(host);
  await expect.poll(() => stage.width).toBe(200);
  const eye = new Eye();
  eye.turn([0.4, 0.3, 6]);
  let body!: Body;
  stage.show((s) => {
    const bodies = new Bodies(s, eye);
    body = make(bodies);
    return { bodies: true, draw: (f) => bodies.draw(f), dispose: () => bodies.dispose() };
  });
  stage.settle(40);
  const { width, height } = body.light;
  const light = new Float32Array(4 * width * height);
  const gl = stage.renderer.getContext();
  stage.renderer.setRenderTarget(body.light);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.FLOAT, light);
  const n = body.places.image.height * width * 4;
  return { front: light.subarray(0, n), back: light.subarray(n) };
}

test('a ball sees the whole room from outside, and nothing from inside', async () => {
  const fine = 24;
  const { front, back } = await stand((b) => b.add(ball([0, 0, 0], 1, fine), PORCELAIN));
  for (let i = 0; i < (fine + 1) * 2 * fine; i += 7) {
    expect(front[4 * i + 3]).toBeGreaterThan(0.93);
    expect(front[4 * i + 3]).toBeLessThan(1.07);
    expect(back[4 * i + 3]).toBeLessThan(0.03);
  }
});

test('under a wide roof only the horizon is seen', async () => {
  // A small floor under a square roof of half width 2 at the height 1 above it.
  const floor = sheet(8, 8, (i, j) => [(j - 3.5) / 70, (i - 3.5) / 70, 0]);
  const { front } = await stand((b) => {
    b.add(
      sheet(2, 2, (i, j) => [4 * j - 2, 4 * i - 2, 1]),
      PORCELAIN,
    );
    return b.add(floor, PORCELAIN);
  });
  // What a point sees of a square above it, weighed with the cosine: a classic view factor.
  const [a, r] = [2, Math.hypot(1, 2)];
  const hidden = (4 / Math.PI) * (a / r) * Math.atan(a / r);
  expect(front[4 * (8 * 3 + 3) + 3]).toBeCloseTo(1 - hidden, 1);
});

test('the picture of a lit ball is round, bright above and dark below', async () => {
  await stand((b) => b.add(ball([0, 0, 0], 1, 48), PORCELAIN));
  const at = (x: number, y: number) => stage.read(x, y, 1, 1)[1];
  expect(at(200, 270)).toBeGreaterThan(4 * at(200, 120));
  expect(at(200, 200)).toBeGreaterThan(0.05);
  // Beyond its edge there is night: sin(angle) = 1/6 seen at 0.3 for the half width.
  const edge = 200 + (200 * Math.tan(Math.asin(1 / 6))) / 0.3;
  expect(at(Math.round(edge) + 3, 200)).toBeLessThan(0.02);
  expect(at(Math.round(edge) - 4, 200)).toBeGreaterThan(0.02);
});
