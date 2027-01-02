import { Vector3 } from 'three';
import { power } from '../../app/format';
import type { Store } from '../../app/store';
import type { Point, StateOf, ViewPicture } from '../../app/view';
import { Eye } from '../../gpu/eye';
import type { Stage } from '../../gpu/stage';
import { Bodies, GOLD, type Paint, type Shape } from '../../look/bodies';
import { ball, together, tube } from '../../look/shapes';
import { Spring } from '../../maths/spring';
import { remote } from '../../worker/remote';
import { POOR, STUDY, type Metric } from './metric';
import { shaped, type Shaped } from './shape';
import { beside, gradient, height, mesh, nodes, reach, through, type Mesh } from './surface';
import { laid, Thread } from './thread';
import { controls } from './view';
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
/** Cells of the grid for a surface that is made anew in every frame, and for one at rest. */
const QUICK = 64;
const FINE = 112;
/** So much may the surface outgrow the size at which it was taken, before the eye steps back. */
const ROOM = 1.25;
/** How fast the eye comes back to its distance when the hand lets go (per second). */
const BACK = 7;
/** How fast one metric gives way to a better one, and how fast that which goes with the hand follows it (per second). */
const TURN = 5;
const KEEP = 18;
/** How long the hand must rest before a better metric is worth its while (ms). */
const PAUSE = 120;
const LIMITS = [controls.a, controls.b, controls.c].map(({ min, max }) => [min, max] as const);

export default function k3(stage: Stage, store: Store<S>): ViewPicture<S> {
  const eye = new Eye(0.3);
  const bodies = new Bodies(stage, eye);
  const shell = bodies.add(NOTHING, GLAZE);
  const wire = bodies.add(NOTHING, GOLD);
  const open = () =>
    remote<Work>(new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }));
  /** One goes along with the hand, and the other need not be done in time. */
  const [swift, slow] = [open(), open()];
  let s = store.get();

  /** Metrics that are good for the surface that is seen, and how much of its colours comes from each. */
  const known: Record<'quick' | 'fine' | 'study', Metric | null> = { quick: null, fine: null, study: STUDY }; // prettier-ignore
  const share = { quick: 0, fine: 0, study: 0 };
  /** The latest metric of low degree, to which the one that is seen is on its way. */
  let wanted: Metric | null = null;
  /** Whether the fine one belongs to the quartic as it is now; else its colours still fade. */
  let exact = false;
  let level: Level = 'moving';
  let sigma = Infinity;
  let timer = 0;
  /** Whether the best fit was asked for, for the numbers as they are: no lesser one takes its place. */
  let sharp: 'asked' | 'known' | null = null;

  /**
   * The surface that is seen, its quartic, how finely it is made, and what each metric makes of it. Where a neck is thin
   * a hair's breadth of the hand changes all: the quartic glides to that which the hand asks for.
   */
  let surface: Mesh | null = null;
  let quartic = { a: s.a, b: s.b, c: s.c };
  const lag = new Spring(3, 1e-5);
  let cells = 0;
  const shapes = new Map<Metric, Shaped>();
  const thread = new Thread();
  /** Whether the thread has still to be laid out. */
  let astray = true;
  /** What the hand holds: the surface, or the bead at which the thread starts. */
  let hand: 'surface' | 'bead' | null = null;
  let done = false;

  let start = new Vector3();
  /**
   * The eye is as far away as the surface is large; but while the hand pulls at it, it stands still: if it went
   * away from what grows, the hand would pull still further. This is the size that it goes by.
   */
  let seen = 0;
  let held: number | null = null;
  let gliding = false;

  /** The size of what is seen, also where the quartic has no real points. */
  const size = () => reach(quartic) || 1;
  const look = (eye: Eye, size: number) => eye.turn([s.camera[0], s.camera[1], s.camera[2] * size]);
  const stand = () => {
    if (held !== null) seen = Math.max(held, size() / ROOM);
    else if (!gliding) seen = size();
    look(eye, seen);
  };
  const same = (q: { a: number; b: number; c: number }) =>
    q.a === s.a && q.b === s.b && q.c === s.c;
  /** The best that is known. */
  const best = (): 'quick' | 'fine' | 'study' =>
    s.metric === 'study' ? 'study' : exact ? 'fine' : 'quick';
  const shapeOf = (metric: Metric): Shaped => {
    let found = shapes.get(metric);
    if (!found) shapes.set(metric, (found = shaped(quartic, metric, surface!)));
    return found;
  };

  /** The colours of the surface, from the metrics that have a share in them. */
  const tints = (): Float32Array => {
    const { like } = surface!;
    const parts = (['quick', 'fine', 'study'] as const).flatMap((k) => {
      const metric = known[k];
      return metric && share[k] > 0 ? [[shapeOf(metric).curvature, share[k]] as const] : [];
    });
    const all = parts.reduce((sum, [, x]) => sum + x, 0);
    const out = new Float32Array(3 * like.length);
    like.forEach((first, v) => {
      if (first !== v) return void out.copyWithin(3 * v, 3 * first, 3 * first + 3);
      let k = 0;
      for (const [curvature, x] of parts) if (Number.isFinite(curvature[v])) k += (x / all) * curvature[v]; // prettier-ignore
      const part = Math.abs(k) / (Math.abs(k) + HALF);
      const to = k > 0 ? ROUND : SADDLE;
      for (let a = 0; a < 3; a++) out[3 * v + a] = FLAT[a] ** (1 - part) * to[a] ** part;
    });
    return out;
  };
  /** Makes the surface for the numbers as they are now, and takes the thread along. */
  const make = (fine: number) => {
    const before = quartic;
    const moved = !same(before);
    const [a, b, c] = lag.off;
    quartic = { a: s.a + a, b: s.b + b, c: s.c + c };
    cells = fine;
    surface = mesh(quartic, fine);
    shapes.clear();
    const { places, index } = surface;
    const normals = new Float32Array(places.length);
    for (let i = 0; i < places.length; i += 3) {
      const [x, y, z] = gradient(quartic, places[i], places[i + 1], places[i + 2]);
      const m = Math.hypot(x, y, z) || 1;
      normals[i] = x / m;
      normals[i + 1] = y / m;
      normals[i + 2] = z / m;
    }
    shell.shape = places.length ? { places: Float32Array.from(places), normals, tints: tints(), index } : NOTHING; // prettier-ignore
    const metric = known[s.metric === 'study' ? 'study' : 'quick'];
    if (moved && metric) thread.pull(before, quartic, metric, s.start);
  };
  const lay = () => {
    const line = thread.seen;
    if (!line.length) return void (wire.shape = NOTHING);
    const thick = 0.0085 * reach(quartic);
    start = new Vector3(...line[0]);
    const bead = ball(line[0], 3 * thick, 18);
    wire.shape = line.length > 1 ? together([tube(line, thick, false, 8), bead]) : bead;
  };
  /** Lays the thread out on the best metric, if there is one yet, and nothing is in the hand. */
  const course = () => {
    const metric = known[best()];
    if (!astray || hand || best() === 'quick' || !metric || lag.moving) return;
    astray = false;
    thread.to(laid(quartic, metric, { start: s.start, aim: (s.aim * Math.PI) / 180, length: s.length }), size()); // prettier-ignore
  };

  /** What is still on its way: colours to those of the best metric, and the thread to its course. */
  const unsettled = () =>
    surface !== null &&
    (known.quick !== wanted || share[best()] < 1 || thread.moving || (astray && !hand && best() !== 'quick')); // prettier-ignore
  const stirred = () =>
    (wanted !== null || s.metric === 'study') && (!same(quartic) || unsettled());

  /** Goes on by dt seconds; all the way if there is to be no motion. */
  const go = (dt: number) => {
    const now = best();
    if (wanted && known.quick !== wanted) {
      const old = known.quick;
      const part = old?.k === wanted.k ? 1 - Math.exp(-KEEP * dt) : 1;
      const c = wanted.c.map((x, i) => (old ? old.c[i] + part * (x - old.c[i]) : x));
      const off = c.reduce((most, x, i) => Math.max(most, Math.abs(x - wanted!.c[i])), 0);
      if (old) shapes.delete(old);
      known.quick = off < 1e-5 ? wanted : { ...wanted, c };
    }
    for (const k of ['quick', 'fine', 'study'] as const)
      share[k] = k === now ? Math.min(1, share[k] + TURN * dt) : Math.max(0, share[k] - TURN * dt);
    // Where there was none before, the first has all.
    const first = !share.quick && !share.fine && !share.study;
    if (share[now] === 1 || first) for (const k of ['quick', 'fine', 'study'] as const) share[k] = Number(k === now); // prettier-ignore
    lag.step(dt);
    if (!surface || !same(quartic)) {
      make(QUICK);
      stand();
    } else if (surface.places.length) shell.tints = tints();
    course();
    if (stage.playing) thread.step(dt);
    else if (!hand) thread.finish();
    lay();
  };
  /** Everything as it is to stay. */
  const finish = () => {
    if (done || (!wanted && s.metric !== 'study')) return;
    done = true;
    go(1e3);
    if (held === null) gliding = false;
    if (cells !== FINE) make(FINE);
    if (!hand) thread.finish();
    lay();
    stand();
  };

  const flat = () => s.metric === 'flat';
  const numbers = () => ({ a: s.a, b: s.b, c: s.c });
  const ask = () => {
    clearTimeout(timer);
    timer = 0;
    sharp = null;
    const isFlat = flat();
    void swift.ask('metric', numbers(), 'moving', isFlat).then((metric) => {
      if (isFlat) {
        // The size of p is free; of two that are alike one goes to the other without a detour.
        const long = Math.hypot(...metric.c);
        wanted = { ...metric, c: metric.c.map((x) => x / long) };
      }
      if (sharp !== 'known') [sigma, level] = [metric.sigma, 'moving'];
      done = false;
      if (!swift.busy && !sharp) timer = window.setTimeout(() => refine('rest'), PAUSE);
      stage.invalidate();
    });
  };
  const refine = (how: Level) => {
    clearTimeout(timer);
    timer = 0;
    if (how === 'best') sharp = 'asked';
    const [q, isFlat] = [numbers(), flat()];
    void slow.ask('metric', q, how, isFlat).then((metric) => {
      // The hand has gone on.
      if (!same(q) || isFlat !== flat() || (how === 'rest' && sharp === 'known')) return;
      if (how === 'best') sharp = 'known';
      if (isFlat) [known.fine, exact, astray] = [metric, true, true];
      [sigma, level, done] = [metric.sigma, how, false];
      stage.invalidate();
    });
  };

  /** Where a line of sight meets the surface first: signs along it, and then halves. */
  const meets = (at: Point): Vector3 | null => {
    const d = eye.ray(at);
    const p = (t: number) => eye.place.clone().addScaledVector(d, t);
    const f = (t: number) => height(quartic, ...(p(t).toArray() as [number, number, number]));
    const R = Math.sqrt(3) * reach(quartic);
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
      const has = (...names: (keyof S)[]) => names.some((k) => changed.has(k));
      if (surface && has('a', 'b', 'c')) lag.shift([s.a, s.b, s.c], [state.a, state.b, state.c]);
      else if (!surface) quartic = { a: state.a, b: state.b, c: state.c };
      s = state;
      stand();
      if ([...changed].every((k) => k === 'camera')) return;
      done = false;
      if (has('a', 'b', 'c')) exact = false;
      if (has('a', 'b', 'c', 'metric') || !(wanted || s.metric === 'study')) ask();
      astray = true;
      const metric = known[best()];
      // The thread goes with the bead that is in the hand; its course is found when that lets go.
      if (hand === 'bead' && has('start') && metric) {
        thread.pull(quartic, quartic, metric, s.start);
        lay();
      }
    },
    get busy() {
      return swift.busy || slow.busy || timer !== 0;
    },
    get urged() {
      return gliding || stirred();
    },
    step(dt) {
      const moves = gliding || stirred();
      if (gliding) {
        seen += (size() - seen) * (1 - Math.exp(-BACK * dt));
        gliding = Math.abs(seen / size() - 1) > 1e-3;
        stand();
      }
      if (stirred()) {
        done = false;
        go(dt);
      }
      return moves;
    },
    draw(frame) {
      if (stage.resting) finish();
      bodies.draw(frame);
    },
    grab(at) {
      const near = eye.project(start);
      const place = meets(at);
      if (
        Math.hypot(near.x - at.x, near.y - at.y) < 0.06 &&
        start.distanceTo(eye.place) < (place?.distanceTo(eye.place) ?? Infinity) + 0.15 * size()
      )
        // prettier-ignore
        return (to) => {
          hand = 'bead';
          const p = meets(to);
          if (p) store.set({ start: p.toArray() });
        };
      if (!place) return undefined;
      const from = { ...quartic };
      hand = 'surface';
      gliding = false;
      const first = (held = seen);
      const there = new Eye(eye.wide);
      return (to) => {
        look(there, first);
        const next = through(from, there.onto(to, place).toArray(), LIMITS);
        // Something is always left in the hand.
        if (reach({ ...next, c: beside(next.c) })) store.set(next);
      };
    },
    drop() {
      hand = null;
      astray = true;
      done = false;
      stage.invalidate();
      if (held === null) return;
      held = null;
      gliding = true;
      stand();
    },
    tap(at) {
      const p = meets(at);
      if (p) store.set({ start: p.toArray() });
    },
    act: {
      sharpen: () => refine('best'),
    },
    facts() {
      const metric = known[best()];
      if (!metric || !surface) return [];
      const none = !surface.places.length;
      const [node] = nodes(s);
      const empty = {
        name: 'Nothing to see',
        value: 'no real points',
        hint: 'The K3 is there, but the quartic has no solution in real numbers; smaller b or c bring them back',
      };
      const vanishing = {
        name: 'Spheres nearest to vanishing',
        value: `${node.count}, at ${node.by} ${node.change < 0 ? '−' : '+'} ${Math.abs(node.change).toFixed(2)}`,
        hint: 'So far must this number be changed until so many spheres shrink to points; some of them lie where the coordinates are not real',
      };
      // So near to a node, or if the fit has failed, the numbers would mean nothing.
      if (!Number.isFinite(sigma) || sigma > POOR || Math.abs(node.change) < 0.015)
        return [
          ...(none ? [empty] : []),
          {
            name: 'Not flat by',
            value: 'too much',
            hint: 'So near to a node forms of this degree cannot follow the metric',
          },
          vanishing,
        ];
      if (none) return [empty, vanishing];
      const { bend, curvature } = shapeOf(metric);
      const { euler } = surface;
      let [lo, hi] = [Infinity, -Infinity];
      for (const k of curvature) [lo, hi] = [Math.min(lo, k), Math.max(hi, k)];
      return [
        {
          name: 'Not flat by',
          value: `σ = ${power(sigma, 2)}`,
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
          value: `${lo.toFixed(1)} to ${hi.toFixed(1)}`.replace(/-/g, '−'),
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
      surface && !surface.places.length
        ? 'An empty picture: this quartic has no real points.'
        : `A surface of glazed porcelain with Euler number ${surface?.euler ?? '…'}: red where it is curved like a sphere, blue where like a saddle, with a gold geodesic.`,
    dispose() {
      clearTimeout(timer);
      swift.dispose();
      slow.dispose();
      bodies.dispose();
    },
  };
}
