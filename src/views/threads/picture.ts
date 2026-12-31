import { DataTexture, LinearFilter, RepeatWrapping, RGFormat, Vector2, Vector3 } from 'three';
import { power } from '../../app/format';
import type { Store } from '../../app/store';
import type { Fact, Figure, StateOf, ViewPicture } from '../../app/view';
import { Pass } from '../../gpu/pass';
import type { Stage } from '../../gpu/stage';
import type { Vec2 } from '../../kernel/types';
import { Jewels, type Bead, type Wire } from '../../look/jewels';
import { ray, saddle, smooth, spectrum, type State } from './spectrum';
import shader from './picture.glsl';
import type { controls } from './view';
import { wall } from './wall';

type S = StateOf<typeof controls>;

const DEGREE = Math.PI / 180;
/** Within so many degrees of its own phase a thread is all gold, and beyond so many not at all. */
const NEAR = 0.45;
const FAR = 3;
/** How fast the phase turns by itself (degrees per second). */
const PACE = 14;
/** The width of the veil: that of the two-sphere above each point of a thread, times this. */
const VEIL = 0.055;

/** Even noise that repeats, the same at every start. */
function dust(): DataTexture {
  const size = 256;
  let seed = 7;
  const data = Uint8Array.from({ length: 2 * size * size }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed >>> 24;
  });
  const t = new DataTexture(data, size, size, RGFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.minFilter = t.magFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}
/** From a phase to another, in degrees and the shorter way: after 180 the silk is the same. */
const apart = (from: number, to: number) => ((((to - from + 90) % 180) + 180) % 180) - 90;
const turned = (phase: number) => ((phase % 180) + 180) % 180;

export default function threads(stage: Stage, store: Store<S>): ViewPicture<S> {
  const pass = new Pass(shader, {
    lens: { value: new Vector3() },
    scale: { value: 1 },
    phase: { value: new Vector2() },
    count: { value: 3 },
    grain: { value: 0.002 },
    offset: { value: 0 },
    noise: { value: dust() },
    zeros: { value: new Float32Array(24) },
  });
  const u = pass.uniforms;
  const jewels = new Jewels();
  let s = store.get();
  let zeros: Vec2[] = [];
  let states: State[] = [];
  /** The threads of the particles, once they are needed. */
  let lines: ReturnType<typeof saddle>[] = [];
  /** The zero that was moved last: the wall is drawn for it. */
  let moved = 2;
  /** Degrees that the phase still has to turn by itself. */
  let left = 0;

  const size = () => s.size[0];
  const phaseOf = (state: State) => turned(state.phase / DEGREE);
  /** How golden a thread is. */
  const light = (state: State) => {
    const off = Math.abs(apart(s.phase, phaseOf(state)));
    const k = Math.min(1, Math.max(0, (FAR - off) / (FAR - NEAR)));
    return Math.max(s.shown === 'all' ? 0.85 : 0, k * k * (3 - 2 * k));
  };
  /** The particles whose threads are there now. */
  const present = () =>
    states.flatMap((x, i) => (Math.abs(apart(s.phase, phaseOf(x))) <= NEAR ? [i] : []));
  const middle = (): Vec2 =>
    [0, 1].map((k) => zeros.reduce((sum, z) => sum + z[k], 0) / zeros.length) as unknown as Vec2;

  const weave = () => {
    const phase = s.phase * DEGREE;
    const put = (list: readonly Vec2[]) => list.map(([x, y]): Vec2 => [x / size(), y / size()]);
    const things: (Wire | Bead)[] = [];
    if (s.wall && s.degree === 3)
      for (const piece of wall(zeros, Math.min(moved, 2), 9 * size()))
        things.push({ wire: 'coral', points: put(piece), radius: 0.0026 });
    zeros.forEach((_, i) => {
      for (const m of [0, 1, 2]) {
        const points = put(smooth(ray(zeros, i, m, phase, Infinity, 3 * size()), phase));
        things.push({ wire: 'ivory', points, radius: 0.0021, light: 0.9 });
      }
    });
    states.forEach((state, i) => {
      const k = light(state);
      if (k === 0) return;
      const { points } = (lines[i] ??= saddle(zeros, state));
      // The two-sphere above a point has the radius |P|^½.
      const radius = points.map(([x, y]) =>
        Math.sqrt(zeros.reduce((p, z) => p * Math.hypot(x - z[0], y - z[1]), 1)),
      );
      const most = Math.max(...radius);
      const wide = (VEIL * Math.min(most, 1.6)) / most;
      things.push({ wire: 'veil', points: put(points), radius: radius.map((r) => r * wide + 1e-4), light: k }); // prettier-ignore
      things.push({ wire: 'gold', points: put(points), radius: 0.0058, light: k });
    });
    for (const at of put(zeros)) things.push({ bead: 'pearl', at, radius: 0.0195 });
    jewels.show(things);
  };

  return {
    look: { curve: 'paint', halo: 0.07 },
    set(state, changed) {
      s = state;
      if (changed.has('zeros') || changed.has('degree')) {
        zeros = Array.from({ length: s.degree }, (_, i) => [s.zeros[2 * i], s.zeros[2 * i + 1]]);
        [states, lines] = [spectrum(zeros), []];
        zeros.forEach((z, i) => u.zeros.value.set(z, 4 * i));
        u.count.value = zeros.length;
      }
      u.phase.value.set(Math.cos(s.phase * DEGREE), Math.sin(s.phase * DEGREE));
      u.scale.value = size();
      weave();
    },
    step(dt) {
      if (left <= 0) return false;
      // It lingers where a thread turns to gold.
      const slow = Math.max(
        0,
        ...states.map((x) => 1 - Math.abs(apart(s.phase, phaseOf(x))) / 2.4),
      );
      const by = Math.min(left, PACE * dt * (1 - 0.93 * slow));
      left -= by;
      store.set({ phase: turned(s.phase + by) });
      return true;
    },
    draw(frame) {
      u.lens.value.copy(frame.lens);
      u.grain.value = 1.15 * (stage.place(1, 0).x - stage.place(0, 0).x);
      u.offset.value = (0.5 + frame.sample * 0.6180339887) % 1;
      pass.draw(stage.renderer, frame.target);
      jewels.draw(stage.renderer, frame);
    },
    act: {
      turn() {
        left = left > 0 ? 0 : 180;
        if (!stage.playing) store.set({ phase: turned(s.phase + 90) });
      },
    },
    grab(from) {
      left = 0;
      const i = zeros.findIndex((z) => Math.hypot(z[0] / size() - from.x, z[1] / size() - from.y) < 0.06); // prettier-ignore
      if (i >= 0) {
        moved = i;
        return ({ x, y }) =>
          store.set({ zeros: s.zeros.with(2 * i, x * size()).with(2 * i + 1, y * size()) });
      }
      // Far out the silk turns as a whole when the phase does: so it follows the hand.
      const [cx, cy] = middle().map((c) => c / size());
      let last = Math.atan2(from.y - cy, from.x - cx);
      return ({ x, y }) => {
        const now = Math.atan2(y - cy, x - cx);
        const by = Math.atan2(Math.sin(now - last), Math.cos(now - last));
        last = now;
        store.set({ phase: turned(s.phase + (by * (s.degree + 2)) / 2 / DEGREE) });
      };
    },
    tap({ x, y }) {
      // A touch on a golden thread turns the silk to its phase.
      const far = lines.map((line, i) => (line && light(states[i]) ? Math.min(...line.points.map((p) => Math.hypot(p[0] / size() - x, p[1] / size() - y))) : 9)); // prettier-ignore
      const i = far.indexOf(Math.min(...far));
      if (far[i] < 0.05) store.set({ phase: phaseOf(states[i]) });
    },
    turn(right, up, factor) {
      if (factor !== 1) store.set({ size: [size() * factor] });
      else store.set({ phase: turned(s.phase + (right + up) * 10) });
    },
    facts() {
      const n = zeros.length;
      const now = present();
      const gap = Math.max(...now.map((i) => (lines[i] ??= saddle(zeros, states[i])).gap));
      const masses = now.map((i) => Math.hypot(...states[i].Z).toFixed(3));
      const next = Math.min(...states.map((x) => turned(phaseOf(x) - s.phase)));
      const here = (text: () => string) => (now.length ? text() : '–');
      const list: Fact[] = [
        {
          name: 'Particles',
          value: String(states.length),
          hint: 'Hypermultiplets, each with its antiparticle',
        },
        {
          name: `Possible with ${n} zeros`,
          value: n === 2 ? '1' : `${n - 1} to ${(n * (n - 1)) / 2}`,
        },
        {
          name: 'Of this phase',
          value: String(now.length),
          hint: 'Threads that run from zero to zero now',
        },
        {
          name: 'Exact phase',
          value: here(() => `${phaseOf(states[now[0]]).toFixed(3)}°`),
          hint: 'That of the central charge',
        },
        {
          name: 'Mass',
          value: here(() => [...new Set(masses)].join(', ')),
          hint: '|∫ √P dz| along the thread, in units that the tension of the brane sets',
        },
        {
          name: 'Closed to within',
          value: here(() => power(10 ** Math.ceil(Math.log10(gap + 1e-15)), 1)),
          hint: 'Followed from both ends, the halves of a thread miss each other by less',
        },
        {
          name: 'Until the next',
          value: `${next.toFixed(1)}°`,
          hint: 'So far the phase has to turn',
        },
      ];
      return list;
    },
    // On a phone it would hide the zeros.
    figure: () => (stage.width > 720 ? charges(states, s.phase, light) : null),
    words() {
      const now = present();
      const joined = now.map((i) => states[i].zeros.map((k) => k + 1).join(' and ')).join(', ');
      return `Blue silk whose threads run between and round ${zeros.length} zeros of a polynomial, at the phase ${s.phase.toFixed(1)} degrees. There are ${states.length} particles in this vacuum${joined ? `; golden threads join the zeros ${joined}` : '; none has this phase'}.`;
    },
    dispose() {
      u.noise.value.dispose();
      pass.dispose();
      jewels.dispose();
    },
  };
}

/** The central charges as arrows, and the phase as a line through them: where two arrows align is a wall. */
function charges(states: State[], phase: number, light: (s: State) => number): Figure {
  const [wide, high] = [226, 170];
  const most = Math.max(1e-9, ...states.map(({ Z }) => Math.hypot(...Z)));
  const to = ([x, y]: Vec2): Vec2 => [wide / 2 + (x * 76) / most, high / 2 + (y * 76) / most];
  const way: Vec2 = [Math.cos(phase * DEGREE) * 1.1 * most, Math.sin(phase * DEGREE) * 1.1 * most];
  const back = ([x, y]: Vec2): Vec2 => [-x, -y];
  return {
    title:
      'The central charges: mass as length, phase as direction. The blue line is the phase of the silk',
    box: [wide, high],
    lines: [
      { points: [to(back(way)), to(way)], colour: '#7ab8ff' },
      ...states.flatMap((s) => {
        const lit = light(s) > 0.5;
        const [x, y] = s.Z;
        const m = Math.hypot(x, y);
        const tip = [0.42, -0.42].map((t): Vec2 => {
          const [c, d] = [Math.cos(t), Math.sin(t)];
          const k = (0.1 * most) / m;
          return [x - k * (c * x - d * y), y - k * (d * x + c * y)];
        });
        const arrow = (sign: (z: Vec2) => Vec2, faint: boolean) => ({
          points: [[0, 0] as Vec2, s.Z, tip[0], s.Z, tip[1]].map((z) => to(sign(z))),
          colour: lit ? '#e9c46a' : '#eceef3',
          faint,
        });
        return [arrow((z) => z, false), arrow(back, true)];
      }),
    ],
  };
}
