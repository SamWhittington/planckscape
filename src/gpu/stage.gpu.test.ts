import { afterEach, expect, test } from 'vitest';
import { FloatType, LinearFilter, Vector3, WebGLRenderTarget } from 'three';
import { Developer, LOOK } from './develop';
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
  await expect.poll(() => stage.canvas.hasAttribute('data-still')).toBe(true);
  expect(stage.time).toBe(0);
  stage.show(picture('colour = vec4(1.);', { step: () => true }));
  await expect.poll(() => stage.time).toBeGreaterThan(0.1);
  expect(stage.canvas.hasAttribute('data-still')).toBe(false);
  stage.playing = false;
  await expect.poll(() => stage.canvas.hasAttribute('data-still')).toBe(true);
});

test('what a person has set going runs also while all else is paused', async () => {
  const more = { step: () => true, urged: true };
  await start(picture('colour = vec4(1.);', more));
  stage.playing = false;
  const before = stage.time;
  await expect.poll(() => stage.time).toBeGreaterThan(before + 0.1);
});

test('a frame of a picture that moves shows one moment, and not a mean of several', async () => {
  let now = 0;
  const seen: [light: number, now: number][] = [];
  const make = (s: Stage): Picture => {
    const plain = picture('colour = vec4(value, 0., 0., 1.);')(s);
    const step = () => ++now > 0;
    // The samples are all drawn with the light of this moment.
    return { ...plain, step, draw: (f) => plain.draw({ ...f, sample: now }) };
  };
  stage = new Stage(host, () => seen.push([stage.read(10, 10, 1, 1)[0], now]));
  stage.show(make);
  await expect.poll(() => seen.length).toBeGreaterThan(60);
  for (const [light, moment] of seen) expect(Math.abs(light - moment)).toBeLessThan(0.05);
});

test('a picture that is still on its way is drawn once in a frame', async () => {
  let left = 90;
  let frames = 0;
  const samples: number[] = [];
  const make = picture('colour = vec4(1.);');
  stage = new Stage(host, () => frames++);
  stage.show((s) => {
    const plain = make(s);
    const draw: Picture['draw'] = (f) => {
      if (!s.resting && left > 0) samples.push(f.sample);
      if (left-- > 0) s.invalidate();
      plain.draw(f);
    };
    return { ...plain, draw };
  });
  await expect.poll(() => left).toBeLessThan(0);
  expect(samples.every((n) => n === 0)).toBe(true);
  expect(frames).toBeGreaterThan(75);
});

test('a picture with fewer pixels than the screen keeps its edges', async () => {
  await start(picture('colour = vec4(0.);'));
  stage.settle(1);
  const { renderer } = stage;
  const developer = new Developer(renderer);
  const [W, H] = [stage.canvas.width, stage.canvas.height];
  const [w, h] = [Math.ceil(0.57 * W), Math.ceil(0.57 * H)];
  const mean = new WebGLRenderTarget(w, h, { type: FloatType, minFilter: LinearFilter, depthBuffer: false }); // prettier-ignore
  const size = new Vector3();
  // Slanted bands, as wires and letters have; smooth over one pixel.
  const bands = new Pass(
    `precision highp float; uniform vec3 size; out vec4 colour; void main() { vec2 p = gl_FragCoord.xy / size.xy;
      float d = abs(fract(7. * p.x + 3. * p.y) - .5) - .25; colour = vec4(vec3(clamp(.5 + d / fwidth(d), 0., 1.)), 1.); }`,
    { size: { value: size } },
  );
  const gl = renderer.getContext();
  const look = { ...LOOK, halo: 0, curve: 'data' as const };
  const shown = (draw: () => void) => {
    draw();
    const out = new Uint8Array(4 * W * H);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, out);
    return out.filter((_, i) => i % 4 === 0);
  };
  const full = new WebGLRenderTarget(W, H, { type: FloatType, minFilter: LinearFilter, depthBuffer: false }); // prettier-ignore
  size.set(W, H, 0);
  bands.draw(renderer, full);
  const truth = shown(() => developer.draw(full, W, H, look));
  size.set(w, h, 0);
  bands.draw(renderer, mean);
  const off = (x: Uint8Array) =>
    Math.sqrt(x.reduce((sum, v, i) => sum + (v - truth[i]) ** 2, 0) / x.length);
  const stretched = off(shown(() => developer.draw(mean, w, h, look)));
  const enlarged = off(shown(() => developer.show(mean, w, h, look)));
  expect(stretched).toBeGreaterThan(10);
  expect(enlarged).toBeLessThan(0.8 * stretched);
  for (const x of [developer, mean, full, bands]) x.dispose();
});

test('a dark picture of fewer pixels has no light of the bright one before at its edges', async () => {
  let light = 50;
  const pass = new Pass(`${PRELUDE} void main() { colour = vec4(vec3(value), 1.); }`, {
    value: { value: 0 },
  });
  await start((s) => ({
    look: { halo: 0.1 },
    draw(frame) {
      pass.uniforms.value.value = light;
      pass.draw(s.renderer, frame.target);
    },
    dispose: () => pass.dispose(),
  }));
  stage.settle(1);
  light = 0;
  const { renderer } = stage;
  const gl = renderer.getContext();
  const { width, height } = stage.canvas;
  // As while it moves on a slow card: each of these resolutions ends elsewhere within a pixel of the halo.
  for (const density of [1, 1.1, 1.28, 1.42]) {
    stage['density'] = density;
    stage['samples'] = 0;
    stage['sample'](1);
    stage['develop']();
    renderer.setRenderTarget(null);
    const all = new Uint8Array(4 * width * height);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, all);
    // The grain that hides steps of the encoding is one of them at most.
    const most = all.reduce((m, x, i) => (i % 4 < 3 ? Math.max(m, x) : m), 0);
    expect(most, `density ${density}`).toBeLessThan(3);
  }
});

test('a picture at rest takes the pixels of another screen when the browser tells of it', async () => {
  const ask = window.matchMedia.bind(window);
  const asked: MediaQueryList[] = [];
  const own = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio')!;
  window.matchMedia = (query) => {
    const list = ask(query);
    if (query.includes('resolution')) asked.push(list);
    return list;
  };
  try {
    await start(picture('colour = vec4(1.);'));
    await expect.poll(() => stage.canvas.hasAttribute('data-still')).toBe(true);
    for (const ratio of [1.5, 2, 1]) {
      Object.defineProperty(window, 'devicePixelRatio', { ...own, get: () => ratio });
      asked.at(-1)!.dispatchEvent(new Event('change'));
      expect(stage.canvas.width).toBe(160 * ratio);
      await expect.poll(() => stage.canvas.hasAttribute('data-still')).toBe(true);
    }
  } finally {
    window.matchMedia = ask;
    Object.defineProperty(window, 'devicePixelRatio', own);
  }
});

test('a film lasts as long on a slow machine, and begins at its beginning', async () => {
  const steps: number[] = [];
  const film = {
    get urged() {
      return steps.length < 4;
    },
    step(dt: number) {
      // So long takes a frame.
      const until = performance.now() + 250;
      while (performance.now() < until);
      return steps.push(dt) < 4;
    },
  };
  await start(picture('colour = vec4(1.);', film));
  await expect.poll(() => steps.length).toBeGreaterThan(3);
  expect(steps[0]).toBeLessThan(0.05);
  // A browser gives a frame the time at which the screen last changed: one may seem shorter by that, but not all of them.
  const three = steps.slice(1, 4);
  for (const dt of three) expect(dt).toBeGreaterThan(0.2);
  expect(three.reduce((sum, dt) => sum + dt, 0)).toBeGreaterThan(0.75 - 0.04);
});

test('without a card one sample is enough, but not before all light is there', async () => {
  const samples: number[] = [];
  let left = 9;
  const make = picture('colour = vec4(1.);');
  stage = new Stage(host);
  Object.defineProperty(stage, 'software', { value: true });
  stage.show((s) => {
    const plain = make(s);
    return {
      ...plain,
      draw(frame) {
        samples.push(frame.sample);
        if (s.resting && left > 0) left--;
        s.unlit = left > 0;
        plain.draw(frame);
      },
    };
  });
  await expect.poll(() => stage.canvas.hasAttribute('data-still')).toBe(true);
  expect(left).toBe(0);
  // Each is a picture of its own, the last one like any other.
  expect(new Set(samples.slice(-9))).toEqual(new Set([0]));
  const drawn = samples.length;
  await new Promise((r) => setTimeout(r, 300));
  expect(samples.length).toBe(drawn);
});

test('a picture that waits for numbers is not at rest', async () => {
  let busy = true;
  const make = picture('colour = vec4(1.);');
  await start((s) => Object.defineProperty(make(s), 'busy', { get: () => busy }));
  await new Promise((r) => setTimeout(r, 1500));
  expect(stage.canvas.hasAttribute('data-still')).toBe(false);
  busy = false;
  stage.invalidate();
  await expect.poll(() => stage.canvas.hasAttribute('data-still')).toBe(true);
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
