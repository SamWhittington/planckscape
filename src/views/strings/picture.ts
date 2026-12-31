import {
  BufferAttribute,
  FloatType,
  GLSL3,
  InstancedBufferGeometry,
  Mesh,
  RawShaderMaterial,
  Scene,
  Vector3,
  WebGLRenderTarget,
  type DataTexture,
} from 'three';
import type { Store } from '../../app/store';
import type { Point, StateOf, ViewPicture } from '../../app/view';
import { Eye } from '../../gpu/eye';
import { Pass } from '../../gpu/pass';
import type { Frame, Stage } from '../../gpu/stage';
import { floats } from '../../gpu/textures';
import { Bodies, BLACK_GLASS, ENAMEL, GOLD, type Paint, type Shape } from '../../look/bodies';
import { ball, together, tube } from '../../look/shapes';
import { COUNT, LENGTH, loopOf, onSphere, type Loop, type Place } from './loop';
import stringShader from './string.glsl';
import stringVertex from './string.vert.glsl';
import type { controls } from './view';
import wavesShader from './waves.glsl';

type S = StateOf<typeof controls>;
/** One second of ours, by the length of the string at the speed of light. */
const PACE = 0.045;
/** Copies of the string, now and in the past, and the time between two. */
const COPIES = 16;
const GAP = 0.0085;
/** Places through which a curve drawn by hand is laid. */
const KNOTS = 14;
const NOTHING: Shape = {
  places: new Float32Array(9),
  normals: new Float32Array(9),
  index: new Uint32Array(3),
};
const BLUE: Paint = { ...ENAMEL, front: [0.05, 0.22, 0.75], glow: 0.35 };
const RED: Paint = { ...ENAMEL, front: [0.8, 0.06, 0.05], glow: 0.35 };

export default function strings(stage: Stage, store: Store<S>): ViewPicture<S> {
  const eye = new Eye(0.3);
  /** The string is seen from the same side, a little nearer. */
  const close = new Eye(0.3);
  const bodies = new Bodies(stage, eye);
  const waves = new Pass(wavesShader, {
    first: { value: null as DataTexture | null },
    second: { value: null as DataTexture | null },
    tone: { value: 1 },
  });
  const sky = new WebGLRenderTarget(256, 128, { type: FloatType, depthBuffer: false });
  const globe = bodies.add(ball([0, 0, 0], 1, 64), {
    ...BLACK_GLASS,
    head: 'uniform highp sampler2D sky; uniform float most;',
    // The light on the glass is the power of the waves in this direction, by the greatest.
    glsl: `
      vec3 d = normalize(at);
      vec2 x = vec2(fract(atan(d.y, d.x) / 6.283185307), .5 + asin(clamp(d.z, -1., 1.)) / 3.14159265) * vec2(256, 128) - .5, f = fract(x);
      ivec2 i = ivec2(floor(x));
      float sum = 0.;
      for (int k = 0; k < 4; k++) {
        ivec2 e = ivec2(k & 1, k >> 1), p = ivec2((i.x + e.x + 256) % 256, clamp(i.y + e.y, 0, 127));
        sum += texelFetch(sky, p, 0).x * abs(1. - float(e.x) - f.x) * abs(1. - float(e.y) - f.y);
      }
      s.glow += pow(sum / most, 1.1) * vec3(.3, .36, .62);`,
    uniforms: { sky: { value: sky.texture }, most: { value: 1 } },
  });
  const blue = bodies.add(NOTHING, BLUE);
  const red = bodies.add(NOTHING, RED);
  const marks = bodies.add(NOTHING, GOLD);

  const strip = new InstancedBufferGeometry();
  const N = 2 * COUNT;
  const corners = new Float32Array(4 * (N + 1));
  const index: number[] = [];
  for (let i = 0; i <= N; i++) {
    corners.set([i / N, -1, i / N, 1], 4 * i);
    if (i < N) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
  }
  strip.setAttribute('corner', new BufferAttribute(corners, 2));
  strip.setIndex(index);
  strip.instanceCount = COPIES;
  const material = new RawShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: stringVertex,
    fragmentShader: stringShader,
    uniforms: {
      first: { value: null as DataTexture | null },
      second: { value: null as DataTexture | null },
      clock: { value: 0 },
      gap: { value: GAP },
      thick: { value: 0.028 },
      copies: { value: COPIES },
    },
    side: 2,
  });
  const mesh = new Mesh(strip, material);
  mesh.frustumCulled = false;
  const scene = new Scene().add(mesh);

  let s = store.get();
  let loop!: Loop;
  let begin = 0;
  let stale = false;
  let share = 0;
  /** The middles of the sphere and of the string, in units of the picture. */
  let [left, right]: [Point, Point] = [
    { x: 0, y: 0 },
    { x: 0, y: 0 },
  ];

  const shape = (p: readonly Place[]) =>
    tube(
      p.filter((_, i) => i % 3 === 0).map((q) => q.map((x) => 1.004 * x)),
      0.016,
      true,
      8,
    );
  /** Beside one another, or on a narrow page one above the other; as large as there is room. */
  const arrange = ({ lens, height }: Frame) => {
    const [w, h] = [lens.x * lens.z, (height - lens.y) * lens.z];
    const away = Math.max(1, 1.62 / Math.max(w, h));
    [left, right] =
      w > h
        ? [
            { x: -0.49 * w, y: 0 },
            { x: 0.47 * w, y: 0 },
          ]
        : [
            { x: 0, y: 0.48 * h },
            { x: 0, y: -0.46 * h },
          ];
    const [a, e, d] = s.camera;
    eye.turn([a, e, away * d]);
    close.turn([a, e, 0.76 * away * d]);
  };
  const shifted = (frame: Frame, by: Point): Frame => ({
    ...frame,
    lens: new Vector3(
      frame.lens.x + by.x / frame.lens.z,
      frame.lens.y + by.y / frame.lens.z,
      frame.lens.z,
    ),
  });

  /** Where on the sphere the hand points, or nothing. */
  const touch = (at: Point): Vector3 | null => {
    const d = eye.ray({ x: at.x - left.x, y: at.y - left.y });
    const b = d.dot(eye.place);
    const c = eye.place.lengthSq() - 1;
    return b * b < c ? null : eye.place.clone().addScaledVector(d, -b - Math.sqrt(b * b - c));
  };
  const angles = (p: Vector3): [number, number] => [
    Number(Math.atan2(p.y, p.x).toFixed(3)),
    Number(Math.asin(Math.max(-1, Math.min(1, p.z))).toFixed(3)),
  ];

  return {
    look: { curve: 'paint', exposure: 1.15, halo: 0.1 },
    bodies: true,
    set(state, changed) {
      s = state;
      if (changed.has('first') || changed.has('second')) {
        loop = loopOf(s.first, s.second);
        [blue.shape, red.shape] = [shape(loop.curves[0]), shape(loop.curves[1])];
        marks.shape = loop.cusps.length
          ? together(
              loop.cusps.map((c) =>
                ball(
                  c.n.map((x) => 1.01 * x),
                  0.034,
                  12,
                ),
              ),
            )
          : NOTHING;
        const u = material.uniforms;
        for (const [name, list] of [
          ['first', loop.a],
          ['second', loop.b],
        ] as const) {
          (u[name].value as DataTexture | null)?.dispose();
          waves.uniforms[name].value = u[name].value = floats(list);
        }
        // The film begins a moment before the first crack, if there is one.
        begin = loop.cusps.length ? loop.cusps[0].t / LENGTH - 0.012 : 0;
      }
      stale ||= ['first', 'second', 'tone'].some((k) => changed.has(k as keyof S));
    },
    step: () => true,
    draw(frame) {
      const { renderer } = stage;
      if (stale) {
        stale = false;
        waves.uniforms.tone.value = s.tone;
        waves.draw(renderer, sky);
        const all = new Float32Array(4 * 256 * 128);
        renderer.readRenderTargetPixels(sky, 0, 0, 256, 128, all);
        let [most, sum, area] = [1e-30, 0, 0];
        for (let i = 0; i < 256 * 128; i++) {
          const w = Math.cos(Math.PI * ((Math.floor(i / 256) + 0.5) / 128 - 0.5));
          most = Math.max(most, all[4 * i]);
          sum += w * all[4 * i];
          area += w;
        }
        (globe.mesh.material.uniforms.most as { value: number }).value = most;
        share = (sum / area) * 4 * Math.PI;
      }
      arrange(frame);
      bodies.draw(shifted(frame, left));
      material.uniforms.clock.value = begin + PACE * stage.time;
      renderer.render(scene, close.camera(shifted(frame, right)));
    },
    grab(at) {
      const p = touch(at);
      if (!p) return undefined;
      // A knot of one of the curves that lies under the hand is pulled; elsewhere a new curve is begun.
      const near = (['first', 'second'] as const).flatMap((name) =>
        s[name].flatMap((_, i) =>
          i % 2
            ? []
            : [{ name, i, d: p.distanceTo(new Vector3(...onSphere(s[name][i], s[name][i + 1]))) }],
        ),
      );
      const best = near.reduce((a, b) => (b.d < a.d ? b : a));
      if (best.d < 0.13)
        return (to) => {
          const q = touch(to);
          if (q)
            store.set({
              [best.name]: s[best.name].map((x, k) =>
                k === best.i ? angles(q)[0] : k === best.i + 1 ? angles(q)[1] : x,
              ),
            });
        };
      const path = [p];
      return (to) => {
        const q = touch(to);
        if (!q || q.distanceTo(path.at(-1)!) < 0.04) return;
        path.push(q);
        if (path.length < 5) return;
        const knots = Array.from(
          { length: Math.min(KNOTS, path.length) },
          (_, i) => path[Math.floor((i * path.length) / Math.min(KNOTS, path.length))],
        );
        store.set({ [s.pen]: knots.flatMap(angles) });
      };
    },
    facts() {
      return [
        {
          name: 'Cracks in each period',
          value: String(loop.cusps.length),
          hint: 'Points that move with the speed of light for a moment: crossings of the curves',
        },
        {
          name: 'Spin, by the most',
          value: loop.spin.toFixed(3),
          hint: 'Of the greatest angular momentum that a string of this mass can have',
        },
        {
          name: `Power in tone ${s.tone}`,
          value: share.toPrecision(3),
          hint: 'In gravitational waves, in units of Newton’s constant times the square of the tension (c = 1)',
        },
      ];
    },
    words: () =>
      `A glass sphere with a blue and a red closed curve that cross ${loop.cusps.length} times, and beside it the golden string whose motion they are.`,
    dispose() {
      for (const t of [
        material.uniforms.first.value,
        material.uniforms.second.value,
      ] as (DataTexture | null)[])
        t?.dispose();
      for (const x of [strip, material, waves, sky, bodies]) x.dispose();
    },
  };
}
