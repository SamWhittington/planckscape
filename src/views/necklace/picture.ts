import {
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  GLSL3,
  Group,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  MathUtils,
  Mesh,
  OneMinusSrcAlphaFactor,
  RawShaderMaterial,
  Scene,
  SrcAlphaFactor,
  Vector3,
  Vector4,
  type IUniform,
} from 'three';
import { whole } from '../../app/format';
import type { Store } from '../../app/store';
import type { Figure, Point, StateOf, ViewPicture } from '../../app/view';
import { Eye } from '../../gpu/eye';
import { Pass } from '../../gpu/pass';
import type { Stage } from '../../gpu/stage';
import backdrop from '../../look/backdrop.glsl';
import { tube } from '../../look/shapes';
import { remote } from '../../worker/remote';
import beadShader from './bead.glsl';
import beadVertex from './bead.vert.glsl';
import { MIDDLE, middle, round, SLICES, TURN } from './history';
import threadShader from './thread.glsl';
import threadVertex from './thread.vert.glsl';
import type { controls } from './view';
import { ROW, type Moment, type Work } from './worker';

type S = StateOf<typeof controls>;
/** Sweeps in a second of the film, and the last. */
const [PACE, LAST] = [300, 10000];
/** Each triangle gives a bead the area 4 pi / 225, and each tie makes the thread thicker, by its area too. */
export const radius = (triangles: number): number => Math.sqrt(triangles) / 15;
const thickness = (ties: number): number => 0.018 + Math.sqrt(ties) / 55;
/** Between two beads, half the width of a wire, and how fast old skins and sizes give way (per second). */
const [GAP, WIRE, FADE, GLIDE] = [0.09, 0.0085, 2.5, 6];
/** From here on the eye looks at the chosen bead, and before there at the whole necklace. */
const [NEAR, FAR] = [8, 22];
/** Triangles with a side longer than this need a finer patch, to be round. */
const LONG = 0.45;
/** How much k0 changes when a bead is pulled across half the picture. */
const PULL = 6;

/** Beads of these radii on a ring, each a little apart from the next: its radius, and the angle of each. */
export function ring(radii: readonly number[]): { size: number; at: number[] } {
  const chords = radii.map((r, i) => r + radii[(i + 1) % radii.length] + GAP);
  const total = (size: number) =>
    chords.reduce((s, c) => s + 2 * Math.asin(Math.min(1, c / (2 * size))), 0);
  let [lo, hi] = [Math.max(...chords) / 2, chords.reduce((a, b) => a + b)];
  for (let i = 0; i < 50; i++) {
    const half = (lo + hi) / 2;
    if (total(half) > 2 * Math.PI) lo = half;
    else hi = half;
  }
  const wide = (2 * Math.PI) / total(hi);
  const at = [0];
  for (const c of chords.slice(0, -1))
    at.push(at.at(-1)! + 2 * wide * Math.asin(Math.min(1, c / (2 * hi))));
  return { size: hi, at: at.map((a) => a - at[MIDDLE]) };
}

/** A triangle divided n times, by the shares of its corners. */
function patch(n: number) {
  const [share, index]: number[][] = [[], []];
  const at = (i: number, j: number) => (i * (i + 1)) / 2 + j;
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= i; j++) {
      share.push((n - i) / n, (i - j) / n, j / n);
      if (i < n) index.push(at(i, j), at(i + 1, j), at(i + 1, j + 1));
      if (i < n && j < i) index.push(at(i, j), at(i + 1, j + 1), at(i, j + 1));
    }
  return { share: new BufferAttribute(new Float32Array(share), 3), index };
}

export default function necklace(stage: Stage, store: Store<S>): ViewPicture<S> {
  const eye = new Eye(0.3);
  const night = new Pass(backdrop, { lens: { value: new Vector3() } });
  const scene = new Scene();
  const beads = { value: Array.from({ length: SLICES }, () => new Vector4(0, 0, 0, 1)) };
  const paint = (
    vertexShader: string,
    fragmentShader: string,
    uniforms: Record<string, IUniform>,
  ) =>
    new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader,
      fragmentShader,
      uniforms: { beads, ...uniforms },
      blending: CustomBlending,
      blendSrc: SrcAlphaFactor,
      blendDst: OneMinusSrcAlphaFactor,
    });
  const body = (material: RawShaderMaterial) => {
    const mesh = new Mesh(new BufferGeometry(), material);
    mesh.frustumCulled = false;
    return mesh;
  };
  const [fine, coarse] = [patch(20), patch(5)];
  /** Each bead with its skin, and the one before while it fades. */
  const list = beads.value.map((bead, own) =>
    [0, 1].map((lift) => {
      const material = paint(beadVertex, beadShader, {
        bead: { value: bead },
        own: { value: own },
        wire: { value: WIRE },
        lift: { value: 2e-5 * lift },
        fade: { value: 1 - lift },
      });
      // Its large triangles and its small ones.
      const group = new Group().add(body(material), body(material));
      for (const mesh of group.children) mesh.renderOrder = lift;
      group.visible = false;
      scene.add(group);
      return { group, meshes: group.children as Mesh[], fade: material.uniforms.fade, material };
    }),
  );
  const thread = body(paint(threadVertex, threadShader, {}));
  scene.add(thread);
  const work = remote<Work>(
    new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
  );

  let s = store.get();
  let asked = false;
  let running = false;
  /** Whether the film itself is changing the state. */
  let own = false;
  let now: Omit<Moment, 'skins'> | null = null;
  /** The state of which each skin is one, as text. */
  const worn: string[] = Array(SLICES).fill('');
  let next = 0;
  /** What is drawn, which follows what is. */
  let radii: number[] = Array(SLICES).fill(radius(4));
  let ties: number[] = Array(SLICES).fill(0);

  const name = () => `${s.size} ${s.k0} ${s.seed[0]} ${s.age}`;
  const done = () => worn.every((w) => w === name());

  /** One question after another, until the state is there with all its skins. */
  const ask = () => {
    if (asked || done()) return;
    asked = true;
    const some = !now ? [...worn.keys()] : running || !now.there ? [next] : null;
    if (some) next = (next + 5) % SLICES;
    const key = name();
    void work
      .ask('live', Number(s.size), s.k0, s.seed[0], s.age, 24, some)
      .then(({ skins, ...moment }) => {
        asked = false;
        now = moment;
        for (const { slice, skin } of skins) {
          dress(slice, skin);
          worn[slice] = moment.there ? key : '';
        }
        ask();
        stage.invalidate();
      });
  };

  /** Puts a new skin on a bead; the old one fades away. */
  const dress = (slice: number, skin: Float32Array) => {
    const [fresh, old] = list[slice];
    const parts: number[][] = [[], []];
    for (let i = 0; i < skin.length; i += ROW) {
      const far = (a: number, b: number) =>
        Math.hypot(skin[a] - skin[b], skin[a + 1] - skin[b + 1], skin[a + 2] - skin[b + 2]);
      const long = Math.max(far(i, i + 3), far(i + 3, i + 6), far(i + 6, i)) > LONG;
      parts[long ? 0 : 1].push(...skin.subarray(i, i + ROW));
    }
    fresh.meshes.forEach((mesh, k) => {
      [mesh.geometry, old.meshes[k].geometry] = [old.meshes[k].geometry, mesh.geometry];
      mesh.geometry.dispose();
      const g = new InstancedBufferGeometry();
      const { share, index } = k ? coarse : fine;
      g.setAttribute('share', share);
      g.setIndex(index);
      const rows = new InstancedInterleavedBuffer(new Float32Array(parts[k]), ROW);
      ['a', 'b', 'c', 'bend'].forEach((n, i) =>
        g.setAttribute(n, new InterleavedBufferAttribute(rows, 3, 3 * i)),
      );
      g.instanceCount = parts[k].length / ROW;
      mesh.geometry = g;
    });
    old.group.visible = fresh.group.visible;
    old.fade.value = 1;
    fresh.group.visible = true;
  };

  /** Moves what is drawn towards what is, by this share; true while something is on its way. */
  const follow = (share: number): boolean => {
    if (!now) return false;
    const goals = [Array.from(now.area, radius), Array.from(now.ties)];
    const off = (from: number[], to: number[]) =>
      Math.max(...from.map((x, i) => Math.abs(x - to[i])));
    const [far, more] = [off(radii, goals[0]), off(ties, goals[1])];
    if (far + more === 0) return false;
    const last = share >= 1 || (far < 2e-4 && more < 0.2);
    const go = (from: number[], to: number[]) =>
      last ? to : from.map((x, i) => x + share * (to[i] - x));
    [radii, ties] = [go(radii, goals[0]), go(ties, goals[1])];
    string();
    return !last;
  };

  /** Threads the beads on an upright ring, with the first middle of the universe below. */
  const string = () => {
    const place = ring(radii);
    const at = (a: number) => [place.size * Math.sin(a), 0, -place.size * Math.cos(a)];
    beads.value.forEach((b, i) => b.fromArray([...at(place.at[i]), radii[i]]));
    const line: number[][] = [];
    const thick: number[] = [];
    place.at.forEach((a, i) => {
      const end = i + 1 < SLICES ? place.at[i + 1] : place.at[0] + 2 * Math.PI;
      const most = 0.8 * Math.min(radii[i], radii[(i + 1) % SLICES]);
      for (const f of [0.02, 0.05, 0.95, 0.98]) {
        line.push(at(a + f * (end - a)));
        thick.push(Math.min(most, thickness(ties[i])));
      }
    });
    const { places, normals, index } = tube(line, (i) => thick[i], true, 24);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(places, 3));
    g.setAttribute('normal', new BufferAttribute(normals, 3));
    g.setIndex(new BufferAttribute(index, 1));
    thread.geometry.dispose();
    thread.geometry = g;
  };

  /** Looks at the whole, and from nearby at the chosen bead. */
  const look = () => {
    const near = MathUtils.smoothstep(FAR - s.camera[2], 0, FAR - NEAR);
    const { x, z } = beads.value[s.chosen[0]];
    eye.target.set(near * x, 0, near * z);
    eye.turn([s.camera[0], s.camera[1], s.camera[2] * (Number(s.size) / 8000) ** 0.42]);
  };
  /** The bead at a place of the picture, if there is one. */
  const touched = (at: Point) => {
    const ray = eye.ray(at);
    let [best, least] = [-1, Infinity];
    beads.value.forEach((b, i) => {
      const d = new Vector3(b.x, b.y, b.z).sub(eye.place);
      const t = d.dot(ray);
      if (d.lengthSq() - t * t < b.w * b.w && t < least) [best, least] = [i, t];
    });
    return best;
  };

  return {
    look: { curve: 'paint', exposure: 1.15, halo: 0.05 },
    bodies: true,
    get urged() {
      return running;
    },
    get busy() {
      return !done();
    },
    set(state, changed) {
      s = state;
      if (!own && [...changed].some((k) => k !== 'camera' && k !== 'chosen')) running = false;
      ask();
    },
    step(dt) {
      if (running && now?.there && !asked) {
        const age = Math.min(LAST, Math.round(s.age + Math.max(1, PACE * dt)));
        running = age < LAST;
        own = true;
        store.set({ age });
        own = false;
      }
      let moves = follow(1 - Math.exp(-GLIDE * dt));
      for (const [, { group, fade }] of list) {
        if (!group.visible) continue;
        fade.value -= FADE * dt;
        group.visible = fade.value > 0;
        moves ||= group.visible;
      }
      return running || moves;
    },
    draw(frame) {
      if (!stage.playing && !running) {
        follow(1);
        for (const [, old] of list) old.group.visible = false;
      }
      look();
      night.uniforms.lens.value = frame.lens;
      night.draw(stage.renderer, frame.target);
      stage.renderer.setRenderTarget(frame.target);
      stage.renderer.render(scene, eye.camera(frame));
    },
    grab(at) {
      if (s.camera[2] < FAR || touched(at) < 0) return undefined;
      // Outwards the beads come loose.
      const [from, start] = [Math.hypot(at.x, at.y), s.k0];
      return (near, to = near) => {
        const k0 = start + PULL * (Math.hypot(to.x, to.y) - from);
        store.set({ k0: Number(Math.min(8, Math.max(0, k0)).toFixed(2)) });
      };
    },
    tap(at) {
      const chosen = touched(at);
      if (chosen >= 0) store.set({ chosen: [chosen] });
    },
    act: {
      live() {
        if (s.age >= LAST) store.set({ age: 0 });
        running = !running;
        ask();
      },
      again() {
        store.set({ seed: [(s.seed[0] % 9999) + 1] });
      },
    },
    facts() {
      if (!now) return [];
      const triangles = now.area.reduce((a, b) => a + b, 0);
      return [
        {
          name: 'Tetrahedra',
          value: whole(now.cells),
          hint: 'A weak spring in the action holds their number near the one you chose',
        },
        {
          name: 'Ties for each triangle',
          value: ((now.cells - 2 * triangles) / triangles).toFixed(2),
          hint: 'Tetrahedra with two corners in each of two moments, by all triangles in the moments. Where this is near 0 the moments are loose',
        },
        {
          name: 'The chosen bead',
          value: `${whole(now.area[s.chosen[0]])} triangles`,
          hint: 'Touch another, and come closer to look at it',
        },
        {
          name: 'k₀ in the published program',
          value: (s.k0 + Math.LN2).toFixed(2),
          hint: 'It accepts new vertices half as often as its paper says, which shifts k₀ by ln 2',
        },
      ];
    },
    figure: () => (now ? profile(now) : null),
    words: () => {
      if (!now) return 'A necklace of enamelled beads that is being threaded in the dark.';
      const most = Math.max(...now.area);
      return `A ring of ${SLICES} enamelled beads with gold wires hangs in the dark, one for each moment. The largest has ${most} triangles, the smallest ${Math.min(...now.area)}. ${s.k0 < TURN ? 'They swell and shrink in order, as one universe.' : 'Large and small follow without order.'}`;
    },
    dispose() {
      work.dispose();
      for (const { meshes, material } of [
        { meshes: [thread], material: thread.material },
        ...list.flat(),
      ]) {
        for (const mesh of meshes) mesh.geometry.dispose();
        material.dispose();
      }
      night.dispose();
    },
  };
}

/** The areas now, their mean over the run, and the curve of a round sphere with the same volume. */
function profile({ area, mean }: Pick<Moment, 'area' | 'mean'>): Figure {
  const [W, H] = [210, 100];
  const ideal = round(area.reduce((a, b) => a + b, 0));
  const shift = Math.round(middle(area)) + MIDDLE;
  const top = Math.max(1.25 * Math.max(...ideal), ...area);
  const line = (y: (i: number) => number) =>
    Array.from({ length: SLICES }, (_, i): [number, number] => [
      6 + ((W - 12) * i) / (SLICES - 1),
      5 + ((H - 10) * y(i)) / top,
    ]);
  return {
    title: 'Area of the beads: now (blue), mean of this run (gold), a round sphere (white)',
    box: [W, H],
    lines: [
      { points: line((i) => ideal[i]), colour: '#ffffff', faint: true },
      { points: line((i) => area[(i + shift) % SLICES]), colour: '#7ab8ff' },
      { points: line((i) => mean[i]), colour: '#e9c46a' },
    ],
  };
}
