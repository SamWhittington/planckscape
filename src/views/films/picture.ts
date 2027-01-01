import {
  AddEquation,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  GLSL3,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  RawShaderMaterial,
  Scene,
  Vector2,
  Vector3,
  Vector4,
  type IUniform,
} from 'three';
import { sure } from '../../app/format';
import type { Store } from '../../app/store';
import type { Fact, Point, StateOf, ViewPicture } from '../../app/view';
import { Eye } from '../../gpu/eye';
import { Pass } from '../../gpu/pass';
import type { Stage } from '../../gpu/stage';
import type { Vec2 } from '../../kernel/types';
import { soapUniforms } from '../../look/soap';
import { remote } from '../../worker/remote';
import { fromStroke, outside, regionOf, SPOKES, STEP, tamed, within } from './curve';
import type { Drawn, Films } from './film';
import filmShader from './film.glsl';
import filmVertex from './film.vert.glsl';
import tableShader from './table.glsl';
import threadShader from './thread.glsl';
import threadVertex from './thread.vert.glsl';
import type { controls } from './view';
import type { Work } from './worker';

type S = StateOf<typeof controls>;
/** Threads in all, and into how many pieces each is cut. */
const THREADS = 260;
const PIECES = 96;
/** Seconds in which one film gives way to another. */
const SNAP = 0.35;
/** As surely as |k| is known, threads prove a film the least up to here. */
export const SURE = 0.97;

/** Light that is added to what is behind it, in any order. */
const glow = (vertexShader: string, fragmentShader: string, uniforms: Record<string, IUniform>) =>
  new RawShaderMaterial({
    glslVersion: GLSL3,
    vertexShader,
    fragmentShader,
    uniforms,
    side: 2,
    depthTest: false,
    depthWrite: false,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
  });

/** What is certain if no number is. */
const certain = (least: number, most: number): string => {
  const [low, high] = [least, most].map((x) => x.toFixed(1));
  if (least < 0.05) return most < Infinity ? `at most ${high} L²/4G` : 'not known';
  return `${most < Infinity ? `${low} to ${high}` : `at least ${low}`} L²/4G`;
};

export default function picture(stage: Stage, store: Store<S>): ViewPicture<S> {
  const eye = new Eye(0.3, new Vector3(0, 0, 0.35));
  const table = new Pass(tableShader, {
    ...eye.uniforms,
    lens: { value: new Vector3() },
    middles: { value: new Vector4() },
    knots: { value: Array.from({ length: 2 * SPOKES }, () => new Vector4()) },
    regions: { value: 1 },
  });
  const clock = { value: 0 };
  const soap = { ...soapUniforms(), facing: { value: new Vector2() } };
  const scene = new Scene();
  const mesh = (material: RawShaderMaterial) => {
    const m = new Mesh(new BufferGeometry(), material);
    m.frustumCulled = false;
    m.visible = false;
    scene.add(m);
    return m;
  };
  /** One kind of film with its image in the table, and its threads. */
  const kind = () => {
    const strength = { value: 0 };
    const films = [-1, 1].map((side) =>
      mesh(
        glow(filmVertex, filmShader, {
          side: { value: side },
          strength,
          clock,
          ...soap,
        }),
      ),
    );
    const light = { value: 0 };
    const threads = mesh(
      glow(threadVertex, threadShader, {
        thick: { value: 0.0042 },
        pixel: { value: 0 },
        strength: light,
        clock,
      }),
    );
    return { strength, light, films, threads };
  };
  const [apart, joined] = [kind(), kind()];
  const work = remote<Work>(
    new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
  );
  let s = store.get();
  let found: Films | null = null;
  let rough = false;
  /** 0 while each region has its own film, 1 while one joins both, and where this is going. */
  let mix = 0;
  let goal = 0;
  let pen = false;
  /** The share of the way that the second region has gone, while a button moves it. */
  let going = -1;
  let own = false;

  const F = (list: readonly Drawn[]) => list.reduce((sum, f) => sum + f.F, 0);
  const wins = () => found?.joined && found.joined.F > F(found.apart);
  const show = () => {
    const other = s.other ? 0.16 : 0;
    apart.strength.value = other + (1 - other) * (1 - mix);
    joined.strength.value = other + (1 - other) * mix;
    apart.light.value = s.threads ? (1 - mix) ** 2 : 0;
    joined.light.value = s.threads ? mix ** 2 : 0;
    for (const k of [apart, joined]) {
      for (const f of k.films) f.visible = k.strength.value > 0 && f.geometry.index !== null;
      k.threads.visible = k.light.value > 0 && k.threads.geometry.index !== null;
    }
  };
  const lay = (k: typeof apart, list: readonly Drawn[]) => {
    const old = k.films[0].geometry;
    const g = list.length ? together(list) : new BufferGeometry();
    for (const f of k.films) f.geometry = g;
    old.dispose();
    k.threads.geometry.dispose();
    k.threads.geometry = list.length ? threadsOf(list) : new BufferGeometry();
  };
  const ask = (moving: boolean) => {
    rough = moving;
    void work.ask('films', s.first, s.two ? s.second : [], !moving).then((answer) => {
      const begun = found === null;
      found = answer;
      lay(apart, answer.apart);
      lay(joined, answer.joined ? [answer.joined] : []);
      goal = wins() ? 1 : 0;
      if (begun || !answer.joined || !answer.apart.length) mix = goal;
      show();
      stage.invalidate();
      if (rough && !work.busy) ask(false);
    });
  };

  /** A place on the table under the hand. */
  const onTable = (p: Point): Vec2 | null => {
    if (eye.ray(p).z > -0.02) return null;
    const { x, y } = eye.onto(p, [0, 0, 0], new Vector3(0, 0, 1));
    return [x, y];
  };
  const keep = (which: 'first' | 'second', list: readonly number[]) =>
    store.set({ [which]: list.map((x) => Math.round(1e4 * x) / 1e4) });
  const lists = () =>
    s.two ? ([['first', s.first], ['second', s.second]] as const) : ([['first', s.first]] as const); // prettier-ignore

  /** Draws a region: a new second one, or in place of that which is nearer. */
  const stroke = (from: Vec2) => {
    const line = [from];
    let which: 'first' | 'second' = 'second';
    return (to: Point) => {
      const p = onTable(to);
      if (!p || Math.hypot(p[0] - line.at(-1)![0], p[1] - line.at(-1)![1]) < 0.02) return;
      line.push(p);
      const next = fromStroke(line);
      if (!next) return;
      if (line.length < 14 && s.two)
        which = near(s.first, next) < near(s.second, next) ? 'first' : 'second';
      if (!s.two) store.set({ two: true });
      keep(which, next);
    };
  };
  const near = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  return {
    look: { curve: 'paint', exposure: 1.15, halo: 0.09 },
    get urged() {
      return mix !== goal || going >= 0;
    },
    get busy() {
      return work.busy || rough;
    },
    set(state, changed) {
      s = state;
      if (!own && [...changed].some((k) => k !== 'camera')) going = -1;
      eye.turn(s.camera);
      soap.facing.value.set(-Math.cos(s.camera[0]), -Math.sin(s.camera[0]));
      if (['first', 'second', 'two'].some((k) => changed.has(k as keyof S))) {
        const regions = lists().map(([, list]) => regionOf(list));
        table.uniforms.regions.value = regions.length;
        regions.forEach(({ knots: [r, bend] }, k) =>
          r.forEach((x, i) => table.uniforms.knots.value[k * SPOKES + i].set(x, bend[i], 0, 0)),
        );
        const [a, b = a] = regions;
        table.uniforms.middles.value.set(...a.middle, ...b.middle);
        ask(found !== null);
      }
      show();
    },
    step(dt) {
      clock.value += dt;
      if (going >= 0 && s.two) {
        going = Math.min(1, going + dt / 9);
        const [x, y] = [s.second[0] - s.first[0], s.second[1] - s.first[1]];
        const long = Math.hypot(x, y) || 1;
        const reach = regionOf(s.first).mean + regionOf(s.second).mean;
        // Away, near, and away again.
        const far = reach * (1.06 + 0.34 * (0.5 + 0.5 * Math.cos(4 * Math.PI * going)));
        own = true;
        keep('second', [s.first[0] + (far * x) / long, s.first[1] + (far * y) / long, ...s.second.slice(2)]); // prettier-ignore
        own = false;
        if (going === 1) going = -1;
      }
      if (mix !== goal) {
        mix = Math.max(0, Math.min(1, mix + Math.sign(goal - mix) * (dt / SNAP)));
        show();
      }
      return stage.playing || mix !== goal || going >= 0;
    },
    draw(frame) {
      table.uniforms.lens.value = frame.lens;
      table.draw(stage.renderer, frame.target);
      for (const k of [apart, joined])
        k.threads.material.uniforms.pixel.value = frame.lens.z * eye.wide;
      stage.renderer.setRenderTarget(frame.target);
      stage.renderer.render(scene, eye.camera(frame));
    },
    act: {
      draw: () => void (pen = !pen),
      approach() {
        if (!s.two || within(s.first, s.second))
          store.set({ two: true, first: disc(-0.75, 0, 0.7), second: disc(0.75, 0, 0.7) });
        going = 0;
      },
    },
    grab(at) {
      const p = onTable(at);
      if (!p) return undefined;
      if (pen) {
        pen = false;
        return stroke(p);
      }
      const off = lists().map(([name, list]) => ({ name, list, d: outside(regionOf(list), p) }));
      // The rim that is nearest, or the smallest region under the hand.
      const edge = off.reduce((a, b) => (Math.abs(b.d) < Math.abs(a.d) ? b : a));
      if (Math.abs(edge.d) < 0.06) {
        const { name, list } = edge;
        const angle = Math.atan2(p[1] - list[1], p[0] - list[0]);
        const k = Math.round(angle / STEP + SPOKES) % SPOKES;
        return (to) => {
          const q = onTable(to);
          if (!q) return;
          const r = Math.hypot(q[0] - list[0], q[1] - list[1]);
          keep(name, tamed(list.map((x, i) => (i === k + 2 ? r : x)), k)); // prettier-ignore
        };
      }
      const held = off.filter((x) => x.d < 0).sort((a, b) => regionOf(a.list).mean - regionOf(b.list).mean)[0]; // prettier-ignore
      if (!held) return undefined;
      return (to) => {
        const q = onTable(to);
        if (q) keep(held.name, [held.list[0] + q[0] - p[0], held.list[1] + q[1] - p[1], ...held.list.slice(2)]); // prettier-ignore
      };
    },
    facts() {
      if (!found) return [];
      if (found.apart.length < lists().length)
        return [{ name: 'The film', value: 'was not found for this shape' }];
      const two = found.apart.length > 1;
      const sum = F(found.apart);
      const other = found.joined?.F;
      const joins = Boolean(wins());
      const best = joins ? [found.joined!] : found.apart;
      const most = Math.max(...best.map((f) => f.most));
      const off = (list: readonly Drawn[]) => list.reduce((x, f) => x + f.error, 0);
      const [offApart, offJoined] = [off(found.apart), found.joined?.error ?? 0];
      /** A joined film exists for certain, and was not found. */
      const missed = Boolean(found.open?.[0]);
      const facts: Fact[] = [
        {
          name: 'The film',
          value: pen ? 'draw on the table' : !two ? 'one' : joins ? 'joins both rims' : missed ? 'joins both rims, but was not found' : `one for each${found.open ? ', if none was missed' : ''}`, // prettier-ignore
          hint: 'The one with the least area; the other kind is drawn faintly',
        },
        {
          name: 'Finite part F of its area',
          value: joins
            ? sure(other!, offJoined)
            : `${missed ? 'more than ' : ''}${sure(sum, offApart)}`,
          hint: 'Area = length of the rims by the cutoff − F, in units of the radius of curvature squared. A disc has 2π, every other region more',
        },
      ];
      if (two)
        facts.push(
          {
            name: 'Of the other kind',
            value: joins
              ? sure(sum, offApart)
              : other === undefined
                ? 'none was found'
                : sure(other, offJoined),
            hint: 'The film with the greater F has the lesser area',
          },
          {
            name: 'Mutual information',
            value: joins
              ? `${sure(other! - sum, offJoined + offApart)} L²/4G`
              : found.open
                ? certain(...found.open)
                : '0',
            hint: found.open
              ? 'A film that joins them may have been missed. Discs within both regions and round them, whose films are known exactly, leave this much open'
              : 'What the two regions know of one another, to leading order; for a ring, its hole and what lies outside',
          },
        );
      facts.push({
        name: 'Threads',
        value: most < SURE ? (two ? 'prove each alone the least' : 'prove it the least') : 'crowd, and prove nothing', // prettier-ignore
        hint: `The greatest curvature of the film is ${sure(most, 0.02)}; up to 1 no two threads come closer than they may`,
      });
      return facts;
    },
    words: () =>
      `A dark table with ${s.two ? 'two regions' : 'one region'} outlined in gold; ${wins() ? 'one film of soap joins both outlines like a bridge' : 'a dome of soap film stands on each'}${s.threads ? ', crossed by golden threads in half circles' : ''}.`,
    dispose() {
      work.dispose();
      for (const x of [table, soap.newton.value, soap.swirl.value]) x.dispose();
      for (const k of [apart, joined])
        for (const m of [...k.films, k.threads]) {
          m.geometry.dispose();
          m.material.dispose();
        }
    },
  };
}

const disc = (x: number, y: number, r: number) => [x, y, ...new Array<number>(SPOKES).fill(r)];

/** Several films as one body. */
function together(list: readonly Drawn[]): BufferGeometry {
  const join = (pick: (f: Drawn) => Float32Array) => {
    const out = new Float32Array(list.reduce((n, f) => n + pick(f).length, 0));
    let at = 0;
    for (const f of list) {
      out.set(pick(f), at);
      at += pick(f).length;
    }
    return out;
  };
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(join((f) => f.places), 3)); // prettier-ignore
  g.setAttribute('normal', new BufferAttribute(join((f) => f.normals), 3)); // prettier-ignore
  let from = 0;
  const index = list.flatMap((f) => {
    const part = Array.from(f.index, (i) => i + from);
    from += f.bend.length;
    return part;
  });
  g.setIndex(new BufferAttribute(Uint32Array.from(index), 1));
  return g;
}

/** Threads through places that lie evenly on the films, as they measure area; near the table there would be too many. */
function threadsOf(list: readonly Drawn[]): BufferGeometry {
  const sizes = list.map(({ places, index }) => {
    let sum = 0;
    return Float64Array.from({ length: index.length / 3 }, (_, f) => {
      const [i, j, k] = [3 * index[3 * f], 3 * index[3 * f + 1], 3 * index[3 * f + 2]];
      const [a, b] = [j, k].map((o) => [0, 1, 2].map((c) => places[o + c] - places[i + c]));
      const size = Math.hypot(
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
      );
      const z = (places[i + 2] + places[j + 2] + places[k + 2]) / 3;
      return (sum += z > 0.13 ? size / z ** 2 : 0);
    });
  });
  const all = sizes.reduce((sum, x) => sum + x.at(-1)!, 0);
  const [root, way] = [new Float32Array(4 * THREADS), new Float32Array(4 * THREADS)];
  for (let t = 0; t < THREADS; t++) {
    let goal = ((t + 0.5) / THREADS) * all;
    let which = 0;
    while (which < list.length - 1 && goal > sizes[which].at(-1)!) goal -= sizes[which++].at(-1)!;
    const { places, normals, bend, index } = list[which];
    const sums = sizes[which];
    let [low, high] = [0, sums.length - 1];
    while (low < high) {
      const m = (low + high) >> 1;
      if (sums[m] < goal) low = m + 1;
      else high = m;
    }
    // A place by chance within the triangle, the same for the same thread.
    let [u, v] = [(0.7548776662 * (t + 1)) % 1, (0.5698402909 * (t + 1)) % 1];
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    const shares = [1 - u - v, u, v];
    const corners = [0, 1, 2].map((c) => index[3 * low + c]);
    const blend = (a: Float32Array, size: number, k: number) =>
      corners.reduce((sum, c, i) => sum + shares[i] * a[size * c + k], 0);
    const n = [0, 1, 2].map((k) => blend(normals, 3, k));
    const long = Math.hypot(...n);
    root.set([0, 1, 2].map((k) => blend(places, 3, k)).concat(blend(bend, 1, 0)), 4 * t);
    way.set([...n.map((x) => x / long), (0.618034 * t) % 1], 4 * t);
  }
  const g = new InstancedBufferGeometry();
  const corner = new Float32Array(4 * (PIECES + 1));
  const index: number[] = [];
  for (let i = 0; i <= PIECES; i++) {
    const x = (2 * i) / PIECES - 1;
    corner.set([x, -1, x, 1], 4 * i);
    if (i < PIECES) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
  }
  g.setAttribute('corner', new BufferAttribute(corner, 2));
  g.setIndex(index);
  g.setAttribute('root', new InstancedBufferAttribute(root, 4));
  g.setAttribute('way', new InstancedBufferAttribute(way, 4));
  g.instanceCount = THREADS;
  return g;
}
