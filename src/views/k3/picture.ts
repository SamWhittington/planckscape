import { Vector3 } from 'three';
import { power } from '../../app/format';
import type { Store } from '../../app/store';
import type { Point, StateOf, ViewPicture } from '../../app/view';
import { Eye } from '../../gpu/eye';
import type { Stage } from '../../gpu/stage';
import { Bodies, GOLD, type Paint, type Shape } from '../../look/bodies';
import { ball, together, tube } from '../../look/shapes';
import { remote } from '../../worker/remote';
import type { Metric } from './metric';
import { shaped } from './shape';
import { gradient, height, mesh, nodes, reach, through, type Mesh } from './surface';
import type { controls } from './view';
import type { Level, Work } from './worker';

type S = StateOf<typeof controls>;
const NOTHING: Shape = {
  places: new Float32Array(9),
  normals: new Float32Array(9),
  index: new Uint32Array(3),
};
/** Glazed porcelain; its colours are the curvature, below. */
const GLAZE: Paint = { front: [1, 1, 1], rough: 0.42, coat: 1 };
/** No curvature, as a sphere has, and as a saddle has: linear light. */
const [FLAT, ROUND, SADDLE] = [
  [0.74, 0.68, 0.56],
  [0.3, 0.014, 0.012],
  [0.004, 0.03, 0.12],
];
/** The curvature at which the colour is halfway. */
const HALF = 2.6;
/** Cells of the grid for the picture that must be there at once. */
const QUICK = 32;

/** Beyond this σ a fit is no metric to speak of. */
const POOR = 0.5;

export default function k3(stage: Stage, store: Store<S>): ViewPicture<S> {
  const eye = new Eye(0.3);
  const bodies = new Bodies(stage, eye);
  const shell = bodies.add(NOTHING, GLAZE);
  const wire = bodies.add(NOTHING, GOLD);
  const work = remote<Work>(
    new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
  );
  let s = store.get();
  let now: Awaited<ReturnType<Work['metric']>> | null = null;
  let level: Level = 'moving';
  /** A metric of low degree, good for a first look at a quartic near its own. */
  let quick: Metric | null = null;
  let start = new Vector3();

  const dress = (surface: Mesh, curvature: Float32Array) => {
    const { places, index } = surface;
    const n = places.length / 3;
    const normals = new Float32Array(3 * n);
    const tints = new Float32Array(3 * n);
    for (let v = 0; v < n; v++) {
      const g = gradient(s, places[3 * v], places[3 * v + 1], places[3 * v + 2]);
      const m = Math.hypot(...g) || 1;
      const k = curvature[v];
      const share = Math.abs(k) / (Math.abs(k) + HALF);
      const to = k > 0 ? ROUND : SADDLE;
      for (let a = 0; a < 3; a++) {
        normals[3 * v + a] = g[a] / m;
        tints[3 * v + a] = FLAT[a] ** (1 - share) * to[a] ** share;
      }
    }
    shell.shape = n ? { places: Float32Array.from(places), normals, tints, index } : NOTHING;
  };
  const lay = (thread: Float64Array) => {
    if (!thread.length) return void (wire.shape = NOTHING);
    const thick = 0.0085 * reach(s);
    const line = Array.from({ length: thread.length / 3 }, (_, i) => [
      ...thread.subarray(3 * i, 3 * i + 3),
    ]);
    start = new Vector3(...line[0]);
    const bead = ball(line[0], 3 * thick, 18);
    wire.shape = line.length > 1 ? together([tube(line, thick, false, 8), bead]) : bead;
  };
  const threadOf = () => ({ start: s.start, aim: (s.aim * Math.PI) / 180, length: s.length });
  /** The size of what is seen, also where the quartic has no real points. */
  const size = () => reach(s) || 1;
  const quartic = () => ({ a: s.a, b: s.b, c: s.c });

  const ask = (how: Level) => {
    void work.ask('metric', quartic(), how, s.metric === 'flat', threadOf()).then((answer) => {
      now = answer;
      level = how;
      if (how === 'moving' && s.metric === 'flat') quick = answer.metric;
      dress(answer, answer.curvature);
      lay(answer.thread);
      if (how === 'moving' && !work.busy) ask('rest');
      stage.invalidate();
    });
  };

  /** Where a line of sight meets the surface first: signs along it, and then halves. */
  const meets = (at: Point): Vector3 | null => {
    const d = eye.ray(at);
    const p = (t: number) => eye.place.clone().addScaledVector(d, t);
    const f = (t: number) => height(s, ...(p(t).toArray() as [number, number, number]));
    const R = Math.sqrt(3) * reach(s);
    const middle = -eye.place.dot(d);
    const step = (2 * R) / 400;
    for (let t = Math.max(0, middle - R); t < middle + R; t += step) {
      if (f(t) < 0 === f(t + step) < 0) continue;
      let [lo, hi] = [t, t + step];
      for (let k = 0; k < 40; k++) {
        const m = (lo + hi) / 2;
        if (f(m) < 0 === f(lo) < 0) lo = m;
        else hi = m;
      }
      return p(lo);
    }
    return null;
  };

  return {
    look: { curve: 'paint', exposure: 1.05, halo: 0.05 },
    bodies: true,
    set(state, changed) {
      s = state;
      eye.turn([s.camera[0], s.camera[1], s.camera[2] * size()]);
      if ([...changed].every((k) => k === 'camera')) return;
      if (['a', 'b', 'c', 'metric'].some((k) => changed.has(k as keyof S)) || !now) {
        if (quick) {
          // At once, with the metric of a moment ago on the new surface.
          const surface = mesh(s, QUICK);
          dress(surface, shaped(s, quick, surface).curvature);
          wire.shape = NOTHING;
        }
        return ask('moving');
      }
      if (work.busy) return ask('moving');
      void work.ask('thread', quartic(), now.metric, threadOf(), now.places).then((thread) => {
        lay(thread);
        stage.invalidate();
      });
    },
    get busy() {
      return work.busy;
    },
    draw: (frame) => bodies.draw(frame),
    grab(at) {
      const near = eye.project(start);
      const seen = meets(at);
      if (
        Math.hypot(near.x - at.x, near.y - at.y) < 0.06 &&
        start.distanceTo(eye.place) < (seen?.distanceTo(eye.place) ?? Infinity) + 0.15 * size()
      )
        // prettier-ignore
        return (to) => {
          const p = meets(to);
          if (p) store.set({ start: p.toArray() });
        };
      if (!seen) return undefined;
      const from = quartic();
      return (to) => store.set(through(from, eye.onto(to, seen).toArray()));
    },
    tap(at) {
      const p = meets(at);
      if (p) store.set({ start: p.toArray() });
    },
    act: {
      sharpen: () => ask('best'),
    },
    facts() {
      if (!now) return [];
      const none = !now.places.length;
      const [node] = nodes(s);
      const { metric, bend, euler, curvature } = now;
      const vanishing = {
        name: 'Spheres nearest to vanishing',
        value: `${node.count}, at ${node.by} ${node.change < 0 ? '−' : '+'} ${Math.abs(node.change).toFixed(2)}`,
        hint: 'So far must this number be changed until so many spheres shrink to points; some of them lie where the coordinates are not real',
      };
      // So near to a node, or if the fit has failed, the numbers would mean nothing.
      if (!Number.isFinite(metric.sigma) || metric.sigma > POOR || Math.abs(node.change) < 0.015)
        return [
          {
            name: 'Not flat by',
            value: 'too much',
            hint: 'So near to a node forms of this degree cannot follow the metric',
          },
          vanishing,
        ];
      let [lo, hi] = [Infinity, -Infinity];
      for (const k of curvature) [lo, hi] = [Math.min(lo, k), Math.max(hi, k)];
      return [
        {
          name: 'Not flat by',
          value: `σ = ${power(metric.sigma, 2)}`,
          hint: 'The mean of |η/⟨η⟩ − 1| over the K3, at other points than those of the fit; it is 0 for the Ricci-flat metric',
        },
        {
          name: 'Metric',
          value:
            s.metric === 'flat'
              ? `degree ${metric.k}, ${metric.c.length} numbers`
              : 'of the space around',
          hint: level === 'rest' ? 'Degree 4 while you pull, 6 at rest' : '',
        },
        {
          name: 'Curvature',
          value: none
            ? 'no real points to show'
            : `${lo.toFixed(1)} to ${hi.toFixed(1)}`.replace(/-/g, '−'),
          hint: 'Of the surface, where a complex line has the area π and the curvature 4',
        },
        {
          name: 'Its sum over the surface',
          value: `${(bend / 2 / Math.PI).toFixed(2)} × 2π; exact: ${euler}`.replace(/-/g, '−'),
          hint: 'By Gauss and Bonnet it is 2π times the Euler number',
        },
        vanishing,
      ];
    },
    words: () =>
      `A surface of glazed porcelain with Euler number ${now?.euler ?? '…'}: red where it is curved like a sphere, blue where like a saddle, with a gold geodesic.`,
    dispose() {
      work.dispose();
      bodies.dispose();
    },
  };
}
