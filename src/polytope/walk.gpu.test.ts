import {
  DataTexture,
  FloatType,
  NearestFilter,
  RGBAFormat,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { expect, test } from 'vitest';
import { Pass } from '../gpu/pass';
import type { Vec3 } from '../kernel/types';
import { build, type Seed } from './foam';
import { BUBBLE, lay } from './tables';
import { poincare, ring, value, light, type Universe } from './universe';
import walk from './walk.glsl';

const SIZE = 64;
const table = (data: Float32Array, width: number) => {
  const t = new DataTexture(data, width, data.length / 4 / width, RGBAFormat, FloatType);
  t.minFilter = t.magFilter = NearestFilter;
  t.needsUpdate = true;
  return t;
};
const ORIGIN: Vec3 = [0.31, -0.22, 0.43];
const direction = (x: number, y: number): Vec3 => {
  const [u, v] = [(2 * (x + 0.5)) / SIZE - 1, (2 * Math.PI * (y + 0.5)) / SIZE];
  const w = Math.sqrt(1 - u * u);
  return [w * Math.cos(v), w * Math.sin(v), u];
};

test.each<[string, Universe, Seed[], number]>([
  ['in the sphere of Poincaré', poincare(), [{ at: [1, 0, 0, 0], size: 1 }], 0.03],
  [
    'in S² × S¹',
    ring(3, 9),
    [
      [-0.452, -0.456, -0.163],
      [0.714, -0.497, -0.052],
      [-0.689, 0.868, 0.297],
      [-0.867, 0.381, -1.176],
    ].map((at) => ({ at, size: 1 })),
    0.1,
  ],
])('rays leave seven bubbles where all distances say so: %s', (_, universe, seeds, flight) => {
  const curled = universe.dimensions === 3;
  const [bubbles, sides] = [new Float32Array(4 * 1024 * 2), new Float32Array(4 * 1024 * 8)];
  const scale = ([x, y, z]: Vec3) =>
    curled ? Math.hypot(x, y, z) : (1 + x * x + y * y + z * z) / 2;
  const { near } = lay(universe, seeds, build(universe, seeds)!, flight, [], scale, bubbles, sides);
  expect(near.length * BUBBLE).toBeLessThan(bubbles.length);
  const deepest = (x: Vec3) =>
    near.reduce((best, q, i) => (value(q, light(x)) > value(near[best], light(x)) ? i : best), 0);
  const renderer = new WebGLRenderer();
  const target = new WebGLRenderTarget(SIZE, SIZE, {
    type: FloatType,
    format: RGBAFormat,
    depthBuffer: false,
  });
  const pass = new Pass(
    `${walk}
    uniform vec3 origin; uniform int start; out vec4 answer;
    void main() {
      float u = 2.0 * gl_FragCoord.x / ${SIZE}.0 - 1.0, v = 6.283185307 * gl_FragCoord.y / ${SIZE}.0, t = 0.0;
      vec3 d = vec3(sqrt(1.0 - u * u) * vec2(cos(v), sin(v)), u);
      int cell = start;
      for (int i = 0; i < 7; i++) {
        vec2 head = bubble(5 * cell).xy;
        int at = leaves(int(head.x), int(head.y), origin, d, t);
        if (at < 0) { t = -1.0; break; }
        cell = int(part(at, 1).y);
        if (cell < 0) { t = -1.0; break; }
      }
      answer = vec4(t, float(cell), 0, 1);
    }`,
    {
      bubbles: { value: table(bubbles, 1024) },
      sides: { value: table(sides, 1024) },
      curled: { value: curled },
      origin: { value: ORIGIN },
      start: { value: deepest(ORIGIN) },
    },
  );
  pass.draw(renderer, target);
  const out = new Float32Array(4 * SIZE * SIZE);
  renderer.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, out);
  let [right, wrong] = [0, 0];
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const [t, cell] = out.subarray(4 * (y * SIZE + x));
      if (t < 0) continue;
      const at = (s: number) => direction(x, y).map((v, i) => ORIGIN[i] + s * v) as unknown as Vec3;
      // Just behind the seventh film the ray is in this bubble, and just before it in another.
      const [before, behind] = [deepest(at(t - 3e-4 * (1 + t))), deepest(at(t + 3e-4 * (1 + t)))];
      if (behind === cell && before !== cell) right++;
      else wrong++;
    }
  // Rays that pass a border by less than the step may be in a third bubble.
  expect(right).toBeGreaterThan(1500);
  expect(wrong / right).toBeLessThan(0.03);
  renderer.dispose();
});
