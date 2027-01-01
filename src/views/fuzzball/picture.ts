import { Vector3, Vector4 } from 'three';
import type { Store } from '../../app/store';
import type { Point, StateOf, ViewPicture } from '../../app/view';
import { Eye } from '../../gpu/eye';
import { Pass } from '../../gpu/pass';
import type { Stage } from '../../gpu/stage';
import { heaven, skyUniforms } from '../../look/sky';
import { Bake } from './bake';
import type { Vec3 } from '../../kernel/types';
import { evenly, lay, profile, type Curve } from './curve';
import { corners, OUT, travel } from '../../light/bps-string';
import shader from './picture.glsl';
import type { controls } from './view';

type S = StateOf<typeof controls>;
/** The charge, in units of the square of the radius of the circle; and the thickness of the drawn string. */
export const CHARGE = 1;
const THIN = 0.02;
/** Points that make up a drawn curve. */
const POINTS = 40;
/** All that the shader wants to know, with the field of a curve, which `set` computes anew. */
export function world(stage: Stage, eye: Eye) {
  const bake = new Bake(stage);
  const { in1, in2, in3, runs, out1, out2, out3 } = bake.textures;
  const uniforms = {
    ...skyUniforms(stage),
    ...eye.uniforms,
    in1: { value: in1 },
    in2: { value: in2 },
    in3: { value: in3 },
    runs: { value: runs },
    out1: { value: out1 },
    out2: { value: out2 },
    out3: { value: out3 },
    lens: { value: new Vector3() },
    corners: { value: Array.from({ length: 64 }, () => new Vector4()) },
    ball: { value: 1 },
    size: { value: 1 },
    reach: { value: 1 },
    charge: { value: CHARGE },
    patience: { value: 60 },
    hole: { value: false },
    thread: { value: true },
    // Where this stands in the sky is our choice: the heart of the galaxy below on the left.
    heaven: { value: heaven([0.3, 0.75, 0.55], [-0.62, 0.02, 0.78]) },
  };
  return {
    uniforms,
    set(c: Curve, share = 1) {
      lay(c);
      corners.forEach((v, i) => uniforms.corners.value[i].set(...v));
      const { ball, reach } = bake.draw(c, share);
      uniforms.ball.value = ball;
      uniforms.reach.value = reach;
      uniforms.size.value = c.size;
    },
    dispose() {
      const { planck, glowMap, starCells, starList } = uniforms;
      for (const t of [planck, glowMap, starCells, starList]) t.value.dispose();
      bake.dispose();
    },
  };
}
export const SHADER = `#define STEPS 700
#define PACE 0.3
#define FLOOR 0.015
#define THIN ${THIN}
#define OUT ${OUT}.0
${shader}`;

export default function fuzzball(stage: Stage, store: Store<S>): ViewPicture<S> {
  const eye = new Eye(0.3);
  const space = world(stage, eye);
  const u = space.uniforms;
  const pass = new Pass(SHADER, u);
  let s = store.get();
  let c: Curve;
  /** The curve whose field is there, and how fine: without a card the full one costs seconds. */
  let drawn: Curve | null = null;
  let fine = 1;
  /** The next stroke of the hand draws a new curve. */
  let pen = false;

  /** The points of the curve in the state, where the string is. */
  const points = () =>
    Array.from({ length: s.curve.length / 3 }, (_, i) =>
      new Vector3(...s.curve.slice(3 * i, 3 * i + 3))
        .sub(new Vector3(...c.middle))
        .multiplyScalar(c.scale),
    );
  const keep = (list: readonly Vector3[]) =>
    store.set({ curve: list.flatMap((p) => p.toArray().map((x) => Math.round(1e3 * x) / 1e3)) });

  /** Draws in the plane through the middle that faces the eye. */
  const stroke = (from: Point) => {
    const middle = new Vector3();
    const line = [eye.onto(from, middle)];
    return (to: Point) => {
      const next = eye.onto(to, middle);
      if (next.distanceTo(line.at(-1)!) < 0.02) return;
      line.push(next);
      if (line.length < 8) return;
      const wide = Math.max(...line.map((p) => p.length()));
      const even = evenly(
        line.map((p) => p.toArray()),
        POINTS,
      );
      // It comes nearer and goes away twice on its round, or it would cut itself.
      const lift = (i: number) => 0.3 * wide * Math.sin((4 * Math.PI * i) / POINTS);
      keep(even.map((p, i) => new Vector3(...p).addScaledVector(eye.ahead, lift(i))));
    };
  };

  /** Takes the string where it is seen, along the bent way of the light, and pulls it. */
  const pull = (from: Point) => {
    const [[x, y, z, end]] = travel(
      eye.place.toArray(),
      eye.ray(from).toArray(),
      CHARGE,
      s.patience,
      0.05,
      0.5,
      900,
    );
    if (end !== 2) return undefined;
    const at = new Vector3(x, y, z);
    const start = points();
    const distances = start.map((p) => p.distanceTo(at));
    const held = distances.indexOf(Math.min(...distances));
    const off = eye.onto(from, at);
    const n = start.length;
    return (to: Point) => {
      const by = eye.onto(to, at).sub(off);
      const share = (i: number) => {
        const d = Math.min((i - held + n) % n, (held - i + n) % n) / n;
        return Math.exp(-((d / 0.06) ** 2));
      };
      keep(start.map((p, i) => p.clone().addScaledVector(by, share(i))));
    };
  };

  return {
    look: { curve: 'light', exposure: 1, halo: 0.08 },
    // Light that no string stops strays about for long.
    get density() {
      return s.string || s.hole ? 2 : 1;
    },
    set(state, changed) {
      s = state;
      eye.turn(s.camera);
      u.patience.value = s.patience;
      u.thread.value = s.string && !s.hole;
      u.hole.value = s.hole;
      if (changed.has('curve')) c = profile(s.curve);
    },
    draw(frame) {
      const share = stage.software && !stage.resting ? 0.5 : 1;
      if (c !== drawn || share > fine) space.set((drawn = c), (fine = share));
      u.lens.value.copy(frame.lens);
      pass.draw(stage.renderer, frame.target);
    },
    act: {
      draw: () => void (pen = !pen),
    },
    grab(from) {
      if (!pen) return s.string && !s.hole ? pull(from) : undefined;
      pen = false;
      return stroke(from);
    },
    figure() {
      const [w, h] = [226, 150];
      const k = 62 / Math.max(1, c.size);
      const from = (p: readonly number[]) => {
        const v = new Vector3(...(p as Vec3));
        return [w / 2 + k * v.dot(eye.right), h / 2 + k * v.dot(eye.up)] as const;
      };
      return {
        title: pen
          ? 'Now draw a closed curve in the picture'
          : 'The string as it is, without the bending of light',
        box: [w, h],
        lines: [{ points: c.corners.map(from), colour: '#e9c46a', closed: true, faint: pen }],
      };
    },
    facts: () => [
      {
        name: 'Angular momentum',
        value: `${(100 * c.spin).toFixed(1)} %`,
        hint: 'Of the most that these charges allow, which the circle has: the area that the curve encloses',
      },
      {
        name: 'The string reaches out to',
        value: `${c.size.toFixed(2)} a`,
        hint: 'a is the radius of the circle. The charges fix the length of the string: the more it winds, the smaller it is',
      },
      {
        name: 'Shadow of such a hole',
        value: `${(2 * Math.sqrt(CHARGE)).toFixed(2)} a`,
        hint: 'Radius of the shadow of a black hole with these charges, from far away: √Q₁ + √Q₅',
      },
    ],
    words() {
      if (s.hole)
        return 'The black hole with the same charges: a dark disc before the Milky Way, with a thin ring of light at its edge.';
      const how =
        c.spin > 0.9 ? 'nearly a circle' : c.spin > 0.3 ? 'a wavy curve' : 'an intricate curve';
      return s.string
        ? `A golden string, ${how}, before the Milky Way. Its own gravity shows it many times, wound round itself within a disc.`
        : `The spacetime of a string, ${how}, before the Milky Way: ${c.spin > 0.9 ? 'the sky shines through it' : 'little light comes back from within a dark disc'}.`;
    },
    dispose() {
      space.dispose();
      pass.dispose();
    },
  };
}
