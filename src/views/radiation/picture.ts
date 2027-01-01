import {
  DataTexture,
  DataUtils,
  DoubleSide,
  GLSL3,
  HalfFloatType,
  LinearFilter,
  Mesh,
  RawShaderMaterial,
  RGBAFormat,
  Scene,
  Vector3,
} from 'three';
import { sure } from '../../app/format';
import type { Store } from '../../app/store';
import type { Fact, Figure, StateOf, ViewPicture } from '../../app/view';
import { Eye } from '../../gpu/eye';
import { grid } from '../../gpu/grid';
import { Pass } from '../../gpu/pass';
import type { Stage } from '../../gpu/stage';
import type { Vec2 } from '../../kernel/types';
import backdrop from '../../look/backdrop.glsl';
import { Jewels } from '../../look/jewels';
import { Letters, type Word } from '../../look/letters';
import { remote } from '../../worker/remote';
import { across, type Film } from './film';
import { law, light, outgoing, ray, shape, temperature, type Packet } from './kernel';
import shader from './sheet.glsl';
import vertexShader from './sheet.vert.glsl';
import type { controls } from './view';
import type { Work } from './worker';

type S = StateOf<typeof controls>;
/** Half the width and the depth of the sheet, and how high a wave stands: on a wide screen, and on an upright one. */
const SIZES: readonly (readonly [number, number, number])[] = [
  [1.72, 1.16, 0.075],
  [1.4, 1.55, 0.062],
];
/** The whole film in so many seconds. */
const SECONDS = 15;
const TYPE = 15;
const GLYPHS = [...new Set('insidehorizonoutsidenowthepast')].join(''); // prettier-ignore

export const packetOf = ({ grain, gravity, energy }: Pick<S, 'grain' | 'gravity' | 'energy'>): Packet => ({ grain, kappa: gravity, q: energy }); // prettier-ignore

/** Numbers as a texture that is read between its points: in 16 bits, which every card can do. */
function texture(data: Float32Array, width: number, height: number): DataTexture {
  const t = new DataTexture(Uint16Array.from(data, DataUtils.toHalfFloat), width, height, RGBAFormat, HalfFloatType); // prettier-ignore
  t.minFilter = t.magFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

export default function radiation(stage: Stage, store: Store<S>): ViewPicture<S> {
  const eye = new Eye(0.3, new Vector3(0, -0.06, 0));
  const night = new Pass(backdrop, { lens: { value: new Vector3() } });
  const nothing = texture(new Float32Array(4), 1, 1);
  const uniforms = {
    film: { value: nothing },
    paths: { value: nothing },
    size: { value: new Vector3(...SIZES[0]) },
    now: { value: 0 },
    horizon: { value: 0.3 },
    shown: { value: 0 },
  };
  const fine = stage.software ? [260, 90] : [900, 320];
  const sheet = new Mesh(
    grid(fine[0], fine[1]),
    new RawShaderMaterial({ glslVersion: GLSL3, vertexShader, fragmentShader: shader, uniforms, side: DoubleSide }), // prettier-ignore
  );
  sheet.frustumCulled = false;
  const scene = new Scene().add(sheet);
  const jewels = new Jewels();
  const letters = new Letters(stage, () => label(), GLYPHS, 72);
  const work = remote<Work>(
    new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
  );
  const count = remote<Work>(
    new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
  );

  let s = store.get();
  let film: Film | null = null;
  /** Whether the film is the one in full detail, and of the packet that is asked for. */
  let whole = false;
  let curve: { kappa: number; list: number[] } = { kappa: 0, list: [] };
  let running = false;
  let own = false;
  let half: readonly [number, number] = [1, 1];
  let pixel = 0;

  const show = (next: Film, packet: Packet) => {
    film = next;
    for (const u of [uniforms.film, uniforms.paths]) if (u.value !== nothing) u.value.dispose();
    uniforms.film.value = texture(next.data, next.columns, next.rows);
    uniforms.horizon.value = across(next, 0);
    // Two paths: of the middle of the packet, and of light without a grain.
    const { k, at } = shape(packet);
    const rows = 256;
    const times = Array.from({ length: rows }, (_, i) => next.begin + ((next.end - next.begin) * i) / (rows - 1)); // prettier-ignore
    const both = (path: (t: readonly number[]) => number[]) => {
      const before = times.filter((t) => t <= 0);
      return [...path(before.toReversed()).toReversed(), ...path(times.slice(before.length))];
    };
    const packetPath = both((t) => ray(packet, at, k, t).map((p) => p[0]));
    const lightPath = both((t) => light(packet.kappa, at, t));
    uniforms.paths.value = texture(
      Float32Array.from(packetPath.flatMap((x, i) => [across(next, x), across(next, lightPath[i]), 0, 0])),
      rows,
      1,
    ); // prettier-ignore
  };
  const ask = () => {
    const packet = packetOf(s);
    whole = false;
    const still = () => JSON.stringify(packetOf(s)) === JSON.stringify(packet);
    void work.ask('film', packet, false).then((rough) => {
      if (!still()) return;
      show(rough, packet);
      stage.invalidate();
      void work.ask('film', packet, true).then((good) => {
        if (!still()) return;
        show(good, packet);
        whole = true;
        stage.invalidate();
      });
    });
    void count.ask('curve', packet.grain, packet.kappa).then((list) => {
      curve = { kappa: packet.kappa, list };
      stage.invalidate();
    });
  };

  const size = uniforms.size.value;
  const upright = () => half[1] > half[0];
  /** The line of the present, from its left to its right end on the sheet. */
  const present = () =>
    [-1, 1].map((side) => new Vector3(side * size.x, size.y * (1 - 2 * s.time), 0));
  const label = () => {
    if (!pixel || !film) return;
    const words: Word[] = [];
    const type = TYPE * pixel;
    const say = (text: string, x: number, y: number, up: number, side = 0) => {
      const p = eye.project([size.x * (2 * x - 1), size.y * (1 - 2 * y), 0]);
      const wide = letters.width(text) * type;
      const edge = half[0] - wide / 2 - 0.03;
      const at: Vec2 = [Math.min(edge, Math.max(-edge, p.x + side * (wide / 2 + type))), p.y + up * type]; // prettier-ignore
      const free = words.every((w) => Math.abs(w.at[1] - at[1]) > 1.3 * type || Math.abs(w.at[0] - at[0]) > (letters.width(w.text) * type + wide) / 2 + type); // prettier-ignore
      if (p.depth > 0 && free && Math.abs(at[1]) < half[1])
        words.push({ text, at, size: type, light: 1 });
    };
    const h = uniforms.horizon.value;
    const slow = s.grain === 'slow';
    say('now', 1, s.time, upright() ? 1.3 : 0, upright() ? 0 : 1);
    say('horizon', h, 0, 1.1);
    say('inside', slow ? h / 2 : 0.3, 0, 1.1);
    say('outside', slow ? 0.66 : 0.85, 0, 1.1);
    say('the past', 0, 0.06, 0, -1);
    letters.show(words);
    const [a, b] = present().map((p) => eye.project(p));
    jewels.show([
      { bead: 'gold', at: [a.x, a.y], radius: 6 * pixel },
      { bead: 'gold', at: [b.x, b.y], radius: 6 * pixel },
    ]);
  };

  return {
    look: { curve: 'paint', exposure: 1.15, halo: 0.16 },
    bodies: true,
    get urged() {
      return running;
    },
    get busy() {
      return !whole || work.busy || count.busy;
    },
    set(state, changed) {
      s = state;
      eye.turn(s.camera);
      if (!own && changed.has('time')) running = false;
      if (['grain', 'gravity', 'energy'].some((k) => changed.has(k as keyof S))) ask();
      uniforms.now.value = s.time;
      uniforms.shown.value = s.paths ? 1 : 0;
      label();
    },
    step(dt) {
      if (!running && !stage.playing) return false;
      // At its end the film waits for a moment, and begins again.
      let time = s.time + dt / SECONDS;
      if (time >= 1) {
        time = running ? 1 : 0;
        running = false;
      }
      own = true;
      store.set({ time });
      own = false;
      return true;
    },
    draw(frame) {
      const now = stage.place(1, 0).x - stage.place(0, 0).x;
      if (now !== pixel || frame.half[0] !== half[0] || frame.half[1] !== half[1]) {
        [pixel, half] = [now, [...frame.half]];
        size.set(...SIZES[upright() ? 1 : 0]);
        label();
      }
      night.uniforms.lens.value = frame.lens;
      night.draw(stage.renderer, frame.target);
      if (!film) return;
      stage.renderer.render(scene, eye.camera(frame));
      jewels.draw(stage.renderer, frame);
      letters.draw(stage.renderer, frame);
    },
    grab(at) {
      const [a, b] = present().map((p) => eye.project(p));
      const [dx, dy] = [b.x - a.x, b.y - a.y];
      const t = Math.min(1, Math.max(0, ((at.x - a.x) * dx + (at.y - a.y) * dy) / (dx * dx + dy * dy))); // prettier-ignore
      if (Math.hypot(at.x - a.x - t * dx, at.y - a.y - t * dy) > 0.09) return undefined;
      running = false;
      const up = new Vector3(0, 0, 1);
      return (to) => {
        const d = eye.ray(to);
        // Above the edge of the world there is no sheet.
        const y = d.z < -0.02 ? eye.onto(to, [0, 0, 0], up).y : 9;
        store.set({ time: Math.min(1, Math.max(0, (1 - y / size.y) / 2)) });
      };
    },
    act: {
      run() {
        store.set({ time: 0 });
        running = true;
      },
    },
    facts() {
      const packet = packetOf(s);
      const k = outgoing(packet.q * temperature(packet.kappa), packet.grain);
      const short = packet.grain === 'slow' ? 3.74 : 3.92;
      const list: Fact[] = [];
      if (film && whole)
        list.push(
          {
            name: 'Particles made',
            value: sure(film.created, 5e-6),
            hint: 'How many the hole makes, in the mean: the blue share of the wave at the start',
          },
          {
            name: 'By Hawking’s law',
            value: sure(film.expected, 5e-6),
            hint: 'The thermal number, for the same packet',
          },
          {
            name: 'They differ by',
            value: difference(film),
            hint: 'That is what the grain changes. It grows with the gravity at the horizon',
          },
        );
      list.push(
        {
          name: 'Temperature',
          value: sure(temperature(packet.kappa), 5e-5),
          hint: 'The gravity over 2π, in units in which the grain has the size 1',
        },
        {
          name: 'The wave was shorter by',
          value: `${sure(short / k, 0.5)} ×`,
          hint: `It leaves with the length ${((2 * Math.PI) / k).toFixed(0)}, and came from waves of 1.7 grains`,
        },
      );
      return list;
    },
    figure: () => spectrum(curve, packetOf(s)),
    words() {
      return `A dark sheet of space and time. On it a golden wave comes from ${s.grain === 'slow' ? 'outside' : 'inside'}, mixed with blue and very short, lingers at the red line of the horizon and leaves as one long golden wave.${film ? ` The blue share is ${film.created.toFixed(4)}, and Hawking’s law gives ${film.expected.toFixed(4)}.` : ''}`;
    },
    dispose() {
      for (const w of [work, count]) w.dispose();
      for (const t of [uniforms.film.value, uniforms.paths.value, nothing]) t.dispose();
      sheet.geometry.dispose();
      sheet.material.dispose();
      for (const x of [night, jewels, letters]) x.dispose();
    },
  };
}

/** How far a film is from Hawking's law, in hundredths. */
function difference({ created, expected }: Film): string {
  const off = 100 * Math.abs(created / expected - 1);
  return off < 1e-3 ? 'less than 0.001 %' : `${sure(off, 5e-4)} %`;
}

/** How many particles a hole makes at each energy: by Hawking's law, and as computed here. */
function spectrum({ list }: { list: number[] }, { q }: Packet): Figure {
  const [wide, high] = [220, 130];
  const at = (q: number, n: number) => [30 + 29 * q, 20 + 14.5 * (Math.log(n) + 6.6)] as const;
  const curve = Array.from({ length: 60 }, (_, i) => 0.35 + 0.1 * i);
  const ring = ([x, y]: readonly [number, number], r: number) =>
    Array.from({ length: 14 }, (_, i) => [x + r * Math.cos((i * Math.PI) / 7), y + r * Math.sin((i * Math.PI) / 7)] as const); // prettier-ignore
  return {
    title:
      'Particles made, by their energy over the temperature. Blue: Hawking’s law. Gold: this hole',
    box: [wide, high],
    lines: [
      { points: [at(0, 1), at(6.3, 1)], colour: '#8a94a8', faint: true },
      { points: [at(0, 0.01), at(6.3, 0.01)], colour: '#8a94a8', faint: true },
      { points: curve.map((q) => at(q, law(q))), colour: '#7ab8ff' },
      ...list.map((n, i) => ({ points: ring(at(0.35 + 0.225 * i, n), 1.9), colour: '#e9c46a', closed: true })), // prettier-ignore
      { points: ring(at(q, law(q)), 4), colour: '#e9c46a', fill: '#e9c46a', closed: true },
    ],
    words: [
      { at: [8, at(0, 1)[1] - 4], text: '1' },
      { at: [4, at(0, 0.01)[1] - 4], text: '0.01' },
      ...[1, 3, 5].map((q) => ({ at: [at(q, 1)[0] - 3, 4] as const, text: `${q} T` })),
    ],
  };
}
