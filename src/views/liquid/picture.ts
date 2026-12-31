import { Vector3, Vector4 } from 'three';
import { sure } from '../../app/format';
import type { Store } from '../../app/store';
import type { Figure, StateOf, ViewPicture } from '../../app/view';
import { Eye } from '../../gpu/eye';
import { Pass } from '../../gpu/pass';
import type { Stage } from '../../gpu/stage';
import type { Vec4 } from '../../kernel/types';
import { Fluid } from './fluid';
import shader from './picture.glsl';
import { begin, HALF, sums, type Sums } from './solver';
import type { controls } from './view';

type S = StateOf<typeof controls>;
/** How much of the fluid's time passes in a second, and the longest film. */
const FLOW = 1.6;
export const LAST = 80;
/** Steps in one frame while a time is sought. */
const MOST = 130;
/** A larger share of the mass than this at the rim, or lost beyond it, and the picture is no longer true. */
const LOST = 0.02;
/** The throw is drawn as the way of this much time. */
const THROW = 2.2;

export const holesOf = (list: readonly number[]): Vec4[] =>
  Array.from(
    { length: list.length / 4 },
    (_, i) => list.slice(4 * i, 4 * i + 4) as unknown as Vec4,
  );

export default function liquid(stage: Stage, store: Store<S>): ViewPicture<S> {
  const eye = new Eye(0.3, new Vector3(0, 0, -1.1));
  const fluid = new Fluid(stage.renderer);
  const pass = new Pass(shader, {
    ...eye.uniforms,
    lens: { value: new Vector3() },
    fluid: { value: fluid.state.texture },
    wide_: { value: HALF },
    n: { value: 9 },
    shown: { value: 0 },
    throws: { value: Array.from({ length: 4 }, () => new Vector4()) },
    holes: { value: 0 },
  });
  const u = pass.uniforms;
  let s = store.get();
  let arrived = false;
  let running = false;
  /** Whether the film itself is changing the state. */
  let own = false;
  let seen: Sums | null = null;
  /** The mass at the beginning. */
  let whole = 0;
  const gone = () => seen !== null && (seen.leaving > LOST || seen.mass < (1 - LOST) * whole);
  let looked = -1;

  const tips = () =>
    holesOf(s.holes).flatMap(
      ([x, y, a, b]) =>
        [
          [x, y, 0],
          [x + THROW * a, y + THROW * b, 0],
        ] as const,
    );
  const look = () => {
    const places = tips().map((p) => eye.project(p));
    u.shown.value = s.time === 0 ? 1 : 0;
    u.holes.value = places.length / 2;
    for (let i = 0; i < places.length / 2; i++) {
      const [a, b] = [places[2 * i], places[2 * i + 1]];
      u.throws.value[i].set(a.x, a.y, b.x, b.y);
    }
  };

  return {
    look: { curve: 'paint', exposure: 1.2, halo: 0.07 },
    get urged() {
      return running;
    },
    get busy() {
      return !arrived;
    },
    set(state, changed) {
      s = state;
      eye.turn(s.camera);
      if (['holes', 'spin'].some((k) => changed.has(k as keyof S))) {
        const first = begin(holesOf(s.holes), s.spin);
        whole = sums(first).mass;
        fluid.begin(first);
        looked = -1;
      }
      // Whoever changes something else than the eye takes the film into their hand.
      if (!own && [...changed].some((k) => k !== 'camera')) running = false;
      look();
    },
    step(dt) {
      if (running && arrived) {
        const time = Math.min(LAST, s.time + FLOW * dt);
        running = time < LAST && !gone();
        own = true;
        store.set({ time });
        own = false;
      }
      return running;
    },
    draw(frame) {
      arrived = fluid.seek(s.time, MOST);
      if (!arrived) stage.invalidate();
      // The sums are read rarely while time runs, for the card must wait for them.
      if (Math.abs(fluid.time - looked) > 0.4 || (arrived && !running && fluid.time !== looked)) {
        looked = fluid.time;
        seen = sums(fluid.read());
      }
      u.fluid.value = fluid.state.texture;
      u.lens.value = frame.lens;
      pass.draw(stage.renderer, frame.target);
    },
    grab(at) {
      if (s.time > 0) return undefined;
      const places = tips();
      // The ends of the throws first: they may lie on another hole.
      const ends = places.filter((_, i) => i % 2 === 1);
      const end = eye.nearest(at, ends);
      const hole =
        end >= 0
          ? end
          : eye.nearest(
              at,
              places.filter((_, i) => i % 2 === 0),
              0.2,
            );
      if (hole < 0) return undefined;
      const from = end >= 0 ? ends[end] : places[2 * hole];
      const old = holesOf(s.holes)[hole];
      const up = new Vector3(0, 0, 1);
      const start = eye.onto(at, from, up);
      return (to) => {
        const d = eye.onto(to, from, up).sub(start);
        const next: number[] =
          end >= 0
            ? [old[0], old[1], old[2] + d.x / THROW, old[3] + d.y / THROW]
            : [old[0] + d.x, old[1] + d.y, old[2], old[3]];
        store.set({ holes: s.holes.map((x, k) => (Math.floor(k / 4) === hole ? next[k % 4] : x)) });
      };
    },
    act: {
      throw() {
        if (s.time >= LAST || gone()) store.set({ time: 0 });
        running = true;
      },
      again() {
        store.set({ time: 0 });
      },
      more() {
        const list = holesOf(s.holes);
        if (list.length < 4)
          store.set({
            time: 0,
            holes: [
              ...s.holes,
              ...([
                [0, 6, 0, -1],
                [0, -6, 0, 1],
                [6, 0, -1, 0],
              ][list.length - 1] ?? [0, 0, 0, 0]),
            ],
          });
      },
    },
    facts() {
      if (!seen) return [];
      if (gone())
        return [
          {
            name: 'The drops',
            value: 'fly out of the picture',
            hint: 'Beyond its rim nothing is computed: go back in time',
          },
        ];
      const spin = sure(seen.spin, 0.005);
      return [
        {
          name: 'Time',
          value: sure(fluid.time, 0.05),
          hint: 'In units of the size of a hole by the square root of the number of dimensions',
        },
        {
          name: 'Spin by mass, J/M',
          value: spin,
          hint: 'It is kept',
        },
        {
          name: 'Turns at the rate',
          value: sure(seen.turn, 0.005),
          hint: 'A rigid body with this spin and shape would turn so fast; no bar can turn faster than ½',
        },
        {
          name: 'Length by width',
          value: sure(Math.sqrt(seen.axes[0] / seen.axes[1]), 0.05),
          hint: 'Of the whole, by its moments',
        },
      ];
    },
    figure: () => (seen && !gone() ? drawing(seen) : null),
    words: () =>
      `${s.holes.length / 4} black holes of many dimensions as drops of black glass, ${s.time === 0 ? 'before they are thrown' : `at the time ${s.time.toFixed(1)}`}.`,
    dispose() {
      fluid.dispose();
      pass.dispose();
    },
  };
}

/** The resting shapes, by spin and rate of turning, and where this state is among them. */
function drawing({ spin, turn }: Sums): Figure {
  const [W, H] = [220, 120];
  const x = (j: number) => 12 + (W - 24) * Math.min(1, j / 4.5);
  const y = (o: number) => 12 + (H - 24) * Math.min(1, o / 0.56);
  const list = (from: number, to: number, f: (j: number) => number) =>
    Array.from({ length: 41 }, (_, i): [number, number] => {
      const j = from + ((to - from) * i) / 40;
      return [x(j), y(f(j))];
    });
  const round = (j: number) => j / 2 / (1 + (j / 2) ** 2);
  const edge = 4 / Math.sqrt(3);
  return {
    title:
      'Rate of turning over spin. Blue: round holes and bars that last; faint: those that do not. White: now',
    box: [W, H],
    lines: [
      {
        points: [
          [12, 12],
          [W - 12, 12],
        ],
        colour: '#5b6577',
        faint: true,
      },
      {
        points: [
          [12, 12],
          [12, H - 12],
        ],
        colour: '#5b6577',
        faint: true,
      },
      { points: list(0, 2, round), colour: '#8fb4e8' },
      { points: list(2, 4.5, round), colour: '#8fb4e8', faint: true },
      { points: list(2, edge, (j) => 1 / j), colour: '#e9c46a' },
      { points: list(edge, 4.5, (j) => 1 / j), colour: '#e9c46a', faint: true },
      {
        points: Array.from({ length: 13 }, (_, i): [number, number] => [
          x(Math.abs(spin)) + 3.5 * Math.cos((i * Math.PI) / 6),
          y(Math.abs(turn)) + 3.5 * Math.sin((i * Math.PI) / 6),
        ]),
        colour: '#fff',
        fill: '#fff',
        closed: true,
      },
    ],
  };
}
