import { MathUtils, Vector3 } from 'three';
import type { Store } from '../../app/store';
import type { StateOf, ViewPicture } from '../../app/view';
import { sure } from '../../app/format';
import { Eye } from '../../gpu/eye';
import type { Stage } from '../../gpu/stage';
import { Bodies, BLACK_GLASS, GOLD, type Paint, type Shape } from '../../look/bodies';
import { together, tube } from '../../look/shapes';
import { remote } from '../../worker/remote';
import { radius, type Cut, type Hole } from './charged';
import type { Work } from './worker';
import type { controls } from './view';

type S = StateOf<typeof controls>;
const NOTHING: Shape = {
  places: new Float32Array(9),
  normals: new Float32Array(9),
  index: new Uint32Array(3),
};
const GLASS: Paint = { ...BLACK_GLASS, front: [0.006, 0.008, 0.013], rough: 0.24 };
/** Fine lines through the light that spins the horizon: rays from circles and spokes on the sky. */
const SPUN: Paint = {
  ...GLASS,
  glsl: `
    float r = length(more.xy);
    vec2 u = vec2(r / 1.5, atan(more.y, more.x) / .2617994);
    vec2 w = vec2(fwidth(r) / 1.5, length(vec2(dFdx(more.x), dFdy(more.x))) + length(vec2(dFdx(more.y), dFdy(more.y))));
    w.y = w.y * .5 / (max(r, 1e-3) * .2617994);
    vec2 line = smoothstep(1.6 * w, .4 * w, abs(fract(u - .5) - .5)) * smoothstep(.2, .06, w);
    s.glow += max(line.x, line.y) * step(.001, r) * vec3(.035, .075, .16);`,
};
const CAGE: Paint = { front: [0.1, 0.24, 0.5], rough: 0.5, glow: 0.6 };
/** The whole merger lasts so many seconds. */
const LASTS = 14;

export const holesOf = (s: Pick<S, 'holes' | 'mass'>): Hole[] =>
  Array.from({ length: s.holes.length / 3 }, (_, i) => [
    s.holes[3 * i],
    s.holes[3 * i + 1],
    s.holes[3 * i + 2],
    (s.mass * 3) / s.holes.length,
  ]);

/** The time s, which runs down to 0, for the slider: in units in which the last hole fills the space at 1. */
export function timeOf(s: Pick<S, 'holes' | 'mass' | 'shrink' | 'time'>): number {
  const holes = holesOf(s);
  const M = s.mass;
  const middle = [0, 1, 2].map((k) => holes.reduce((v, q) => v + (q[k] * q[3]) / M, 0));
  const size = Math.sqrt(
    holes.reduce((v, q) => v + (q[3] / M) * middle.reduce((u, m, k) => u + (q[k] - m) ** 2, 0), 0),
  );
  return (radius(M, s.shrink) ** 2 / Math.max(0.3, size)) * 2.7 * 0.27 ** s.time;
}
/** So near to the moment at which they touch the seam is seen closely, and so far from it not at all (M). */
const CLOSE = [0.35, 2.5] as const;
/** The time t for the wall. */
export const wallTime = (time: number): number => -11 + 15 * time;

export default function merger(stage: Stage, store: Store<S>): ViewPicture<S> {
  const eye = new Eye(0.3);
  const bodies = new Bodies(stage, eye);
  const horizon = bodies.add(NOTHING, GLASS);
  const spun = bodies.add(NOTHING, SPUN);
  const seams = bodies.add(NOTHING, GOLD);
  const cages = bodies.add(NOTHING, CAGE);
  const work = remote<Work>(
    new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
  );
  let s = store.get();
  let pieces = 0;
  let area = 0;
  let creases: Cut['creases'] = [];
  let touch: readonly [number, number, number] = [-3.3, 0.5, 0];
  let meeting = -7.2;
  let running = false;
  /** Whether the film itself is changing the state. */
  let own = false;
  let rough = false;

  /** Gold along the creases, as thick as it looks good from here; where a crease fades, so does the gold. */
  const gild = () => {
    const thick = 0.0035 * eye.distance;
    const lines = creases.map(({ line: rough, sharp: fades }) => {
      // The creases of charged holes are closed; between the triangles of the surface they are evened out.
      const [line, sharp] = fades.length
        ? [even(even(rough)), even(even(fades.map((x) => [x]))).flat()]
        : [rough, fades];
      // Never so thick that it hides the tip that it frames.
      const wide = Math.max(...line.map((p) => Math.hypot(...p.map((x, a) => x - line[0][a]))));
      const most = Math.min(thick, 0.06 * wide);
      return tube(line, (i) => most * Math.min(1, 0.05 + 3 * (sharp[i] ?? 1)), sharp.length > 0, 8);
    });
    seams.shape = lines.length ? together(lines) : NOTHING;
  };

  /** Looks at the middle of the holes, at the small hole and the wall, or closely at where they touch. */
  const aim = () => {
    const [azimuth, elevation, distance] = s.camera;
    if (s.room === 'charged') {
      eye.target.set(0, 0, 0);
      return eye.turn([azimuth, elevation, distance]);
    }
    // Before they touch and long after there is nothing in that place: the further from then, the more is seen.
    const away = s.seam ? MathUtils.smoothstep(Math.abs(wallTime(s.time) - meeting), ...CLOSE) : 1;
    eye.target.set(...touch).lerp(new Vector3(-2, 0, 0), away);
    eye.turn([azimuth, elevation, distance * 0.25 * (6 / 0.25) ** away]);
  };

  const ask = (moving: boolean) => {
    rough = moving;
    const done = () => {
      gild();
      stage.invalidate();
      if (rough && !work.busy) ask(false);
    };
    if (s.room === 'charged')
      void work
        .ask(
          'charged',
          holesOf(s),
          s.shrink,
          timeOf(s),
          timeOf({ ...s, time: 0 }),
          moving ? 'rough' : 'fine',
        )
        .then((c) => {
          ({ pieces, area, creases } = c);
          horizon.shape = c.index.length ? c : NOTHING;
          spun.shape = NOTHING;
          done();
        });
    else
      void work
        .ask('wall', { spin: s.spin, tilt: (s.tilt * Math.PI) / 180 }, wallTime(s.time))
        .then((f) => {
          spun.shape = together([f.hole, f.wall]);
          horizon.shape = NOTHING;
          creases = f.creases.map((line) => ({ line, sharp: [] }));
          ({ touch, meeting } = f);
          rough = false;
          aim();
          done();
        });
  };

  return {
    look: { curve: 'paint', exposure: 1.25, halo: 0.06 },
    bodies: true,
    set(state, changed) {
      s = state;
      // Whoever changes something else than the eye takes the film into their hand.
      if (!own && [...changed].some((k) => k !== 'camera')) running = false;
      aim();
      if ([...changed].every((k) => k === 'camera')) return gild();
      const holes = holesOf(s);
      cages.shape =
        s.room === 'charged'
          ? together(
              holes.flatMap(([x, y, z]) =>
                [0, 1, 2].map((a) => tube(circle([x, y, z], 0.075, a), 0.0035, true, 6)),
              ),
            )
          : NOTHING;
      const other = ['holes', 'mass', 'shrink', 'room'].some((k) => changed.has(k as keyof S));
      ask(other && s.room === 'charged');
    },
    get urged() {
      return running;
    },
    get busy() {
      return work.busy || rough;
    },
    step(dt) {
      if (running) {
        const time = Math.min(1, s.time + dt / LASTS);
        running = time < 1;
        own = true;
        store.set({ time });
        own = false;
      }
      return running;
    },
    draw: (frame) => bodies.draw(frame),
    grab(at) {
      if (s.room !== 'charged') return undefined;
      const holes = holesOf(s).map((h) => [h[0], h[1], h[2]] as const);
      const i = eye.nearest(at, holes);
      if (i < 0) return undefined;
      const from = holes[i];
      const off = eye.onto(at, from).sub({ x: from[0], y: from[1], z: from[2] } as never);
      return (to) => {
        const p = eye.onto(to, from).sub(off).toArray();
        store.set({ holes: s.holes.map((x, k) => (Math.floor(k / 3) === i ? p[k % 3] : x)) });
      };
    },
    act: {
      play() {
        if (s.time > 0.98) store.set({ time: 0 });
        running = true;
      },
    },
    facts() {
      if (s.room === 'wall')
        return [
          {
            name: 'Time',
            value: `${sure(wallTime(s.time), 0.005)} M`,
            hint: 'Of a clock far from the small hole, whose mass is M',
          },
        ];
      return [
        {
          name: 'Time to the end',
          value: `${sure(timeOf(s), 0.05)}`,
          hint: 'The time s of the solution, which runs down to 0',
        },
        {
          name: 'Pieces of horizon',
          value: String(pieces),
          hint: 'Separate surfaces at this moment',
        },
        {
          name: 'Area',
          value: `${sure(100 * area, 0.5)} % of the last`,
          hint: 'It never shrinks',
        },
      ];
    },
    words: () =>
      s.room === 'wall'
        ? 'A small black hole and a wall of black glass, the horizon of a much larger one, reach for each other.'
        : `${s.holes.length / 3} charged black holes; their event horizon has ${pieces} pieces of black glass with gilded creases.`,
    dispose() {
      work.dispose();
      bodies.dispose();
    },
  };
}

/** Each place of a closed line halfway to the middle of its neighbours. */
const even = (l: number[][]) =>
  l.map((p, i) => p.map((x, a) => x / 2 + (l.at(i - 1)![a] + l[(i + 1) % l.length][a]) / 4));
const circle = (p: readonly number[], r: number, axis: number) =>
  Array.from({ length: 40 }, (_, i) => {
    const f = (i * Math.PI) / 20;
    const q = [...p];
    q[(axis + 1) % 3] += r * Math.cos(f);
    q[(axis + 2) % 3] += r * Math.sin(f);
    return q;
  });
