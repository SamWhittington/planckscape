import { FloatType, WebGLRenderTarget } from 'three';
import { afterEach, expect, test } from 'vitest';
import { Eye } from '../../gpu/eye';
import { Pass } from '../../gpu/pass';
import { Stage } from '../../gpu/stage';
import { profile } from './curve';
import { travel } from '../../light/bps-string';
import { SHADER, world } from './picture';
import view from './view';

const host = document.createElement('div');
host.style.cssText = 'width: 400px; height: 300px; position: fixed; left: 0; top: 0';
document.body.append(host);
let stage: Stage | undefined;
afterEach(() => stage?.dispose());

/** Pixels of the small picture; it is 1.3 units high. */
const [W, H] = [48, 36];
/** The end of the ray through each pixel: its direction, and the delay, or -1 for dark, -2 for unknown. */
function ends(name: string) {
  stage = new Stage(host);
  const eye = new Eye(0.3);
  eye.turn([-1.3, 0.4, 13]);
  const space = world(stage, eye);
  const u = space.uniforms;
  u.lens.value.set(W / 2, H / 2, 1.3 / H);
  u.thread.value = false;
  u.patience.value = 40;
  // As on a machine without a card: coarse in the hand, and then as fine as ever.
  const curve = profile(view.scenes[name].curve as number[]);
  space.set(curve, 0.5);
  space.set(curve);
  const answer = 'colour = vec4(to, end == 1 ? delay : float(end) - 1.0);';
  const pass = new Pass(SHADER.replace('colour = vec4(light, 1);', answer), u);
  const target = new WebGLRenderTarget(W, H, { type: FloatType, depthBuffer: false });
  const read = (hole: boolean) => {
    u.hole.value = hole;
    pass.draw(stage!.renderer, target);
    const out = new Float32Array(4 * W * H);
    stage!.renderer.readRenderTargetPixels(target, 0, 0, W, H, out);
    return out;
  };
  const at = (x: number, y: number) => ({
    x: ((x + 0.5 - W / 2) * 1.3) / H,
    y: ((y + 0.5 - H / 2) * 1.3) / H,
  });
  return { read, at, eye };
}

test.each([
  ['The circle', 0.02, 1.5e-3],
  ['A wavy circle', 0.12, 1.5e-3],
  ['An intricate curve', 0.05, 1e-3],
])('%s: the field in the card sends light where the exact field does', (name, strays, typical) => {
  const { read, at, eye } = ends(name);
  const out = read(false);
  let [wrong, all] = [0, 0];
  const errors: number[] = [];
  for (let y = 0; y < H; y += 2)
    for (let x = 0; x < W; x += 2) {
      const look = eye.ray(at(x, y)).toArray();
      const [to] = travel(eye.place.toArray(), look, 1, 40, 0, 1, 1500);
      const o = out.subarray(4 * (x + W * y));
      all++;
      if (o[3] > 0 !== to[3] > 0) wrong++;
      else if (to[3] > 0) errors.push(Math.hypot(o[0] - to[0], o[1] - to[1], o[2] - to[2]));
    }
  errors.sort((a, b) => a - b);
  // Rays with another fate are those of the chaotic part, where any error is magnified without bound.
  expect(wrong / all).toBeLessThan(strays);
  expect(errors[errors.length >> 1]).toBeLessThan(typical);
});

test('an intricate curve is dark where the hole with its charges is, the circle is not', () => {
  const share = (name: string) => {
    const { read, at, eye } = ends(name);
    const [string, hole] = [read(false), read(true)];
    let [dark, both, disc] = [0, 0, 0];
    for (let i = 0; i < W * H; i++) {
      const { x, y } = at(i % W, Math.floor(i / W));
      // The shadow of the hole: b = r F sin(angle) = 2.
      const angle = Math.atan(0.3 * Math.hypot(x, y));
      const b = eye.distance * (1 + 1 / eye.distance ** 2) * Math.sin(angle);
      if (Math.abs(b - 2) > 0.15) expect(hole[4 * i + 3] < 0).toBe(b < 2);
      if (b < 1.9) disc++;
      if (b < 1.9 && string[4 * i + 3] < 0) both++;
      if (b > 3.2 && string[4 * i + 3] < 0) dark++;
    }
    expect(dark).toBe(0);
    stage!.dispose();
    return both / disc;
  };
  expect(share('An intricate curve')).toBeGreaterThan(0.85);
  expect(share('The circle')).toBeLessThan(0.15);
});
