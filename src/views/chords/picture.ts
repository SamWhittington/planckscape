import {
  AdditiveBlending,
  BufferAttribute,
  GLSL3,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OrthographicCamera,
  RawShaderMaterial,
  Scene,
  Vector2,
  Vector3,
} from 'three';
import { sure } from '../../app/format';
import type { Store } from '../../app/store';
import type { Figure, Point, StateOf, ViewPicture } from '../../app/view';
import { Pass } from '../../gpu/pass';
import type { Stage } from '../../gpu/stage';
import { remote } from '../../worker/remote';
import chordShader from './chord.glsl';
import chordVertex from './chord.vert.glsl';
import { between, classical, curved, type Chord } from './chords';
import discShader from './disc.glsl';
import type { controls } from './view';
import { PLACES, type Work } from './worker';

type S = StateOf<typeof controls>;
const RADIUS = 0.86;
/** A throw flies in within so many seconds. */
const FALLS = 1.6;

export const heatOf = (s: Pick<S, 'q' | 'beta'>) => ({ lambda: -Math.log(s.q), beta: s.beta });
const apartOf = ([a, b]: readonly number[]) => Math.abs(a - b);

export default function chords(stage: Stage, store: Store<S>): ViewPicture<S> {
  const disc = new Pass(discShader, {
    lens: { value: new Vector3() },
    radius: { value: RADIUS },
    marks: { value: new Vector2() },
  });
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute(
    'corner',
    new BufferAttribute(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2),
  );
  geometry.setIndex([0, 1, 2, 1, 3, 2]);
  const material = new RawShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: chordVertex,
    fragmentShader: chordShader,
    uniforms: {
      lens: { value: new Vector3() },
      size: { value: new Vector2() },
      radius: { value: RADIUS },
      wide: { value: 0.002 },
    },
    blending: AdditiveBlending,
    transparent: true,
    depthTest: false,
    side: 2,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  const scene = new Scene().add(mesh);
  const flat = new OrthographicCamera();
  const work = remote<Work>(
    new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
  );
  let s = store.get();
  let list: Chord[] = [];
  let exact: number[] = [];
  let many: { mean: number; error: number } | null = null;
  /** How much of the throw is there, while it flies in. */
  let there = 1;

  const lay = () => {
    const count = Math.round(there * list.length);
    const [a, b] = [Math.min(...s.points), Math.max(...s.points)];
    let ends = geometry.getAttribute('ends') as InstancedBufferAttribute | undefined;
    if (!ends || ends.count < list.length) {
      geometry.dispose();
      ends = new InstancedBufferAttribute(
        new Float32Array(4 * Math.max(256, Math.ceil(1.4 * list.length))),
        4,
      );
      geometry.setAttribute('ends', ends);
    }
    // The more there are the fainter each, so that the whole stays readable.
    const bright = Math.min(1.5, 14 / Math.sqrt(1 + list.length) + 0.05);
    for (let i = 0; i < count; i++) {
      const [x, y] = list[i];
      const counted =
        x > a && x < b !== (y > a && y < b) && !(x > a && x < b && y > a && y < b)
          ? 1
          : (y > a && y < b) !== (x > a && x < b)
            ? 1
            : 0;
      ends.array.set([x, y, bright * (counted ? 1.15 : 0.75), counted], 4 * i);
    }
    ends.needsUpdate = true;
    geometry.instanceCount = count;
  };
  /** Turn of a place of the picture round the disc, from below against the clock. */
  const turn = (at: Point) => (((Math.atan2(at.x, -at.y) / (2 * Math.PI)) % 1) + 1) % 1;

  const refine = () =>
    void work.ask('many', heatOf(s), s.seed[0], s.points[0], s.points[1]).then((m) => {
      many = m;
      stage.invalidate();
    });

  return {
    look: { curve: 'light', exposure: 1.1, halo: 0.12 },
    get busy() {
      return work.busy;
    },
    get urged() {
      return there < 1;
    },
    set(state, changed) {
      s = state;
      disc.uniforms.marks.value.set(s.points[0], s.points[1]);
      many = null;
      if (['q', 'beta', 'seed'].some((k) => changed.has(k as keyof S)))
        void work.ask('throw', heatOf(s), s.seed[0]).then((r) => {
          list = r.chords;
          exact = r.exact;
          lay();
          stage.invalidate();
          refine();
        });
      else {
        lay();
        refine();
      }
    },
    step(dt) {
      if (there >= 1) return false;
      there = Math.min(1, there + dt / FALLS);
      lay();
      return true;
    },
    draw(frame) {
      disc.uniforms.lens.value = material.uniforms.lens.value = frame.lens;
      material.uniforms.size.value.set(frame.width, frame.height);
      disc.draw(stage.renderer, frame.target);
      stage.renderer.render(scene, flat);
    },
    grab(at) {
      const r = Math.hypot(at.x, at.y);
      if (r < 0.55 * RADIUS || r > 1.35 * RADIUS) return undefined;
      const t = turn(at);
      const away = (p: number) => Math.min(Math.abs(p - t), 1 - Math.abs(p - t));
      const mine = away(s.points[0]) < away(s.points[1]) ? 0 : 1;
      return (to) => {
        const p = Number(turn(to).toFixed(4));
        store.set({ points: mine ? [s.points[0], p] : [p, s.points[1]] });
      };
    },
    act: {
      again() {
        there = 0;
        store.set({ seed: [(s.seed[0] % 9999) + 1] });
      },
    },
    facts() {
      const { lambda } = heatOf(s);
      const n = between(list, s.points[0], s.points[1]);
      const t = apartOf(s.points);
      const at = t * PLACES;
      const k = Math.min(PLACES - 1, Math.floor(at));
      const truth = exact.length ? exact[k] + (at - k) * (exact[k + 1] - exact[k]) : NaN;
      return [
        {
          name: 'Chords',
          value: `${list.length}`,
          hint: 'As many as the temperature brings, give or take',
        },
        {
          name: 'Of these in between',
          value: `${n}`,
          hint: 'Those that separate the two blue places',
        },
        {
          name: 'Their length',
          value: `${(lambda * n).toFixed(3)}`,
          hint: 'Their number times λ = −ln q',
        },
        {
          name: 'Mean of 150 throws',
          value: many ? sure(many.mean, many.error) : '…',
          hint: 'To the digit that chance leaves sure',
        },
        {
          name: 'Mean, exact',
          value: Number.isFinite(truth) ? truth.toFixed(3) : '…',
          hint: 'From the transfer matrix, to about three digits between the places at which it is known',
        },
        {
          name: 'In smooth space',
          value: curved(classical(s.beta), t).toFixed(3),
          hint: 'The length in the space to which it tends for q to 1',
        },
      ];
    },
    figure: () => (exact.length ? drawing(s, list, exact) : null),
    words: () =>
      `${list.length} chords as golden threads in a disc of dark glass; ${between(list, s.points[0], s.points[1])} of them, in blue, separate two places on its rim.`,
    dispose() {
      work.dispose();
      disc.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}

/** The length from the first place to every other: of this throw in steps, its mean, and smooth space. */
function drawing(s: S, list: readonly Chord[], exact: readonly number[]): Figure {
  const [W, H] = [224, 104];
  const { lambda } = heatOf(s);
  const v = classical(s.beta);
  const n = 96;
  const thrown = Array.from({ length: n + 1 }, (_, i) => {
    const to = (s.points[0] + i / n) % 1;
    return i % n ? lambda * between(list, s.points[0], to) : 0;
  });
  const most = 1.05 * Math.max(...thrown, ...exact, curved(v, 0.5), 1e-6);
  const at = (t: number, l: number) => [8 + (W - 16) * t, 8 + ((H - 16) * l) / most] as const;
  return {
    title:
      'Length from one blue place to all others. Gold: this throw; white: the mean; blue: smooth space',
    box: [W, H],
    lines: [
      { points: [at(0, 0), at(1, 0)], colour: '#5b6577', faint: true },
      {
        points: Array.from({ length: 49 }, (_, i) => at(i / 48, curved(v, i / 48))),
        colour: '#8fb4e8',
      },
      { points: exact.map((l, i) => at(i / PLACES, l)), colour: '#f1ead9', faint: true },
      { points: thrown.map((l, i) => at(i / n, l)), colour: '#e9c46a' },
    ],
  };
}
