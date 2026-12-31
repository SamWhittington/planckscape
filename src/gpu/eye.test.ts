import { Vector3, Vector4, WebGLRenderTarget } from 'three';
import { expect, test } from 'vitest';
import { Eye } from './eye';

const eye = new Eye(0.4, new Vector3(1, 0, 0));
eye.turn([0.7, 0.3, 9]);

test('the target is in the middle, up is up', () => {
  const middle = eye.project([1, 0, 0]);
  expect(middle.x).toBeCloseTo(0, 12);
  expect(middle.y).toBeCloseTo(0, 12);
  expect(middle.depth).toBeCloseTo(9, 12);
  expect(eye.project([1, 0, 1]).y).toBeGreaterThan(0);
  expect(eye.axes.determinant()).toBeCloseTo(-1, 12);
});

test('what the hand touches is where it points', () => {
  const p = new Vector3(1.4, -0.7, 0.5);
  const { x, y } = eye.project(p);
  expect(eye.onto({ x, y }, p).distanceTo(p)).toBeLessThan(1e-12);
  expect(eye.nearest({ x: x + 0.02, y }, [[9, 9, 9], p])).toBe(1);
  expect(eye.nearest({ x: x + 0.5, y }, [p])).toBe(-1);
});

test('the camera for bodies agrees with the rays, pixel by pixel', () => {
  const [width, height, lens] = [800, 500, new Vector3(300.25, 260.5, 2 / 480)];
  const camera = eye.camera({
    target: new WebGLRenderTarget(1, 1),
    width,
    height,
    lens,
    half: [1, 1],
    sample: 0,
  });
  const p = new Vector3(0.3, 0.8, -0.4);
  const clip = new Vector4(p.x, p.y, p.z, 1)
    .applyMatrix4(camera.matrixWorldInverse)
    .applyMatrix4(camera.projectionMatrix);
  const pixel = [((clip.x / clip.w + 1) / 2) * width, ((clip.y / clip.w + 1) / 2) * height];
  const { x, y } = eye.project(p);
  expect((pixel[0] - lens.x) * lens.z).toBeCloseTo(x, 10);
  expect((pixel[1] - lens.y) * lens.z).toBeCloseTo(y, 10);
  expect(Math.abs(clip.z / clip.w)).toBeLessThan(1);
});
