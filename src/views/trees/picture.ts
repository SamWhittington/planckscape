import { sure, whole as thousands } from '../../app/format';
import type { Store } from '../../app/store';
import type { Figure, StateOf, ViewPicture } from '../../app/view';
import { handled, inSight, onBall } from '../../gpu/ball';
import { Eye } from '../../gpu/eye';
import type { Stage } from '../../gpu/stage';
import type { Vec3 } from '../../kernel/types';
import { drawn, inverse, move, times, whole, type Lorentz } from '../../maths/lorentz';
import { Spring } from '../../maths/spring';
import { remote } from '../../worker/remote';
import { exponent, foretold, means, type Count } from './circles';
import { Jewel } from './jewel';
import { Slide, type Seen } from './slide';
import { NONE } from './smith';
import { inlay, type Rod } from './wires';
import type { controls } from './view';
import { gammaOf } from './walk';
import type { Work } from './worker';

type S = StateOf<typeof controls>;

const BEAD = 0.042;
/** Seconds for sewing the whole sphere. */
const SEWING = 14;
/** Another map is found in full when nothing has asked for a further one for so long (ms); until then a coarse one. */
const PATIENCE = 90;
const COARSE = 4096;
/** Spheres of a measurement. */
const ROUNDS = 120;
/** Most that one may come nearer: exp of this. */
const DEEP = 7;

export default function trees(stage: Stage, store: Store<S>): ViewPicture<S> {
  const eye = new Eye(0.23);
  eye.turn([-Math.PI / 2, 0.12, 5.6]);
  const jewel = new Jewel(stage, eye);
  const open = () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const work = remote<Work>(open());
  let s = store.get();
  const slide = new Slide();
  let seen = whole(s.gaze);
  /** The poles as they are seen. */
  const poles = new Float64Array(6);
  let timer = 0;
  let sewing = false;
  /**
   * A pole in the hand: which, where it is on the ball before the map of the hand, and the sphere as it was when it was taken.
   * By that sphere the vertex is found that is nearest to the hand: by the one that is seen, which changes with each vertex,
   * it would go to and fro for ever.
   */
  let held: { pole: number; at: Vec3; home: Seen } | null = null;
  /** How far a pole is drawn from its vertex towards the hand: when that lets go it comes back. */
  const lead = new Spring(3, 1e-4);
  let led = 0;
  let counter: ReturnType<typeof remote<Work>> | null = null;
  let rounds: Count[][] = [];

  const size = () => Number(s.squares);
  const ask = (n: number) => {
    clearTimeout(timer);
    timer = 0;
    const { matter, seed } = s;
    void work.ask('sphere', matter, seed, n).then((found) => {
      slide.to(found, s.poles);
      look();
      stage.invalidate();
      const same = matter === s.matter && seed === s.seed;
      if (same && n !== size() && !timer) timer = window.setTimeout(() => ask(size()), PATIENCE);
    });
  };

  /** Everything as it is seen now. */
  const look = () => {
    const now = slide.seen;
    if (!now) return;
    // The ball is free up to conformal maps: what is near the hand goes along with it, and its squares stay squares.
    const own = move(now.map, [0, 0, led ? 1 : -1], [0, 0, 0]) as unknown as Vec3;
    if (held) held.at.forEach((x, i) => (lead.off[i] = x - own[i]));
    const to = own.map((x, i) => x + lead.off[i]);
    const long = Math.hypot(...to);
    const all = times(seen, drawn(own, to.map((x) => x / long) as unknown as Vec3));
    move(times(all, now.map), [0, 0, -1, 0, 0, 1], poles);
    jewel.squares(now, all);
    wires(now, all);
  };
  const wires = (now: Seen, all: Lorentz) => {
    const rods: Rod[] = inlay(now, times(all, now.map), s.show, s.sewn);
    for (const i of [0, 1]) {
      const p = [...poles.subarray(3 * i, 3 * i + 3)];
      const at = [...p.map((x) => x * (1 + 0.45 * BEAD)), BEAD];
      rods.push([at, at, 2 + i]);
    }
    jewel.wires(rods);
  };

  /** When the walk is at the vertex nearest to a place of the ball, as a share of all its steps. */
  const timeAt = (sphere: Seen, p: Vec3): number => {
    const { edges, from, to, height, round, kind, begun, closed, map } = sphere;
    const [x, y, z] = move(inverse(map), p, [0, 0, 0]);
    // On the cylinder what is nearest is so too, but for a factor that hardly changes.
    const [up, turn] = [Math.atanh(Math.max(-1, Math.min(1, z))), Math.atan2(y, x)];
    let [best, least] = [0, Infinity];
    for (let e = 0; e < edges; e++)
      for (const first of [true, false]) {
        const h = height[first ? from[e] : to[e]] - up;
        const f = Math.sin((round[e] - turn) / 2) * 2;
        if (h * h + f * f >= least) continue;
        least = h * h + f * f;
        best = first === (kind[e] === 1) ? begun[e] : closed[e];
      }
    return Number(((best + 0.5) / (2 * edges)).toPrecision(5));
  };

  const count = () => {
    counter?.dispose();
    const mine = (counter = remote<Work>(open()));
    rounds = [];
    const next = () => {
      if (rounds.length >= ROUNDS || mine !== counter) return;
      void mine.ask('hits', s.matter, rounds.length).then((r) => {
        if (mine !== counter) return;
        rounds.push(r);
        if (rounds.length % 5 === 0) stage.invalidate();
        next();
      });
    };
    next();
  };
  const counting = () => rounds.length > 0 && rounds.length < ROUNDS;

  return {
    look: { curve: 'paint', exposure: 1, halo: 0.05 },
    bodies: true,
    get busy() {
      return work.busy || timer !== 0;
    },
    get urged() {
      return sewing || slide.moving || (lead.moving && !held);
    },
    set(state, changed) {
      s = state;
      const has = (...names: (keyof S)[]) => names.some((n) => changed.has(n));
      jewel.uniforms.sewn.value = s.sewn;
      jewel.uniforms.far.value = s.show === 'distances';
      if (has('matter')) {
        counter?.dispose();
        counter = null;
        rounds = [];
      }
      if (has('gaze')) seen = whole(s.gaze);
      slide.distances = s.show === 'distances';
      if (has('matter', 'seed', 'squares')) ask(Math.min(COARSE, size()));
      if (has('poles')) slide.aim(s.poles);
      if (has('gaze', 'sewn', 'show')) look();
    },
    step(dt) {
      const moves = sewing || slide.moving || (lead.moving && !held);
      if (sewing) {
        const sewn = Math.min(1, s.sewn + dt / SEWING);
        sewing = sewn < 1;
        store.set({ sewn });
      }
      if (slide.moving || (lead.moving && !held)) {
        slide.step(dt);
        if (!held) lead.step(dt);
        look();
      }
      return moves;
    },
    draw(frame) {
      if (stage.resting && (slide.moving || (lead.moving && !held))) {
        slide.stop();
        if (!held) lead.stop();
        look();
      }
      jewel.draw(frame);
    },
    grab(at) {
      const places = [0, 1].map((i) => [...poles.subarray(3 * i, 3 * i + 3)] as unknown as Vec3);
      const front = places.map((p) => (inSight(eye, p) ? p : ([0, 0, 1e6] as Vec3))); // prettier-ignore
      const pole = eye.nearest(at, front, 0.1);
      const home = slide.seen;
      if (pole < 0 || !home) return undefined;
      const back = inverse(seen);
      const canonical = (p: Vec3) => move(back, p, [0, 0, 0]) as unknown as Vec3;
      // The hand may have taken it a little beside its middle.
      const taken = canonical(onBall(eye, at));
      const own = canonical(places[pole]);
      return (to) => {
        const p = canonical(onBall(eye, to)).map((x, i) => x + own[i] - taken[i]);
        const long = Math.hypot(...p);
        const there = p.map((x) => x / long) as unknown as Vec3;
        // It, or the other pole, may still be on its way back.
        if (!held) lead.stop();
        led = pole;
        held = { pole, at: there, home };
        lead.moving = true;
        store.set({ poles: s.poles.map((x, i) => (i === pole ? timeAt(home, there) : x)) });
        look();
        stage.invalidate();
      };
    },
    drop() {
      held = null;
      stage.invalidate();
    },
    turn(right, up, factor) {
      store.set({ gaze: handled(eye, seen, right, up, factor, DEEP) });
    },
    act: {
      sew() {
        if (s.sewn >= 1) store.set({ sewn: 0 });
        sewing = true;
      },
      measure: count,
    },
    facts() {
      const sphere = slide.seen;
      const { value, error } = rounds.length > 9 ? exponent(rounds) : { value: NaN, error: 1 };
      return [
        { name: 'Roughness of the surface, γ', value: sure(gammaOf(s.matter), 5e-6), hint: 'c = 25 − 6 (2/γ + γ/2)²' }, // prettier-ignore
        { name: 'Squares', value: sphere ? thousands(filled(sphere)) : '–', hint: 'One for each edge of the map through which a current flows' }, // prettier-ignore
        { name: 'Height by girth', value: sphere ? sure(1 / sphere.current, 5e-6) : '–', hint: 'Of the cylinder that the squares tile: the resistance between the poles' }, // prettier-ignore
        { name: 'Closes up to', value: sphere ? `${sphere.gap < 1e-9 ? '10⁻⁹' : sphere.gap.toExponential(0)}` : '–', hint: 'By how much the squares miss one another once round, as a share of the way' }, // prettier-ignore
        { name: 'Power for a circle', value: rounds.length > 9 ? `${value.toFixed(3)} ± ${error.toFixed(3)}` : 'not measured', hint: `Tiles that a circle meets grow as their number to this power; KPZ says ${foretold(s.matter).toFixed(4)}. Near c = 1 it is approached slowly, and comes out too large here` }, // prettier-ignore
      ];
    },
    figure: () => {
      if (!slide.seen) return null;
      return rounds.length > 9 ? line(rounds, s.matter) : contours(slide.seen, s.sewn);
    },
    words: () =>
      `A ball of enamel, tiled by ${slide.seen ? thousands(filled(slide.seen)) : 'many'} squares between golden wires, ${s.sewn < 1 ? `sewn along ${Math.round(100 * s.sewn)} per cent of its seam` : 'all sewn'}. ${s.show === 'trees' ? 'Branches of a golden and of a silver tree lie on it' : s.show === 'distances' ? 'Its colours tell the distance from a pearl, and golden lines run there by the shortest way' : 'Its colours follow the curve that fills it'}; a pearl and a ruby mark the poles.${counting() ? ' Circles are being counted.' : ''}`,
    dispose() {
      clearTimeout(timer);
      work.dispose();
      counter?.dispose();
      jewel.dispose();
    },
  };
}

/** Squares of some width: an edge through which no current flows has none. */
const filled = ({ sizes }: Seen) => sizes.reduce((n, x) => n + Number(x > NONE), 0);

/** The outlines of the two trees, one upright and one hanging, as far as they are sewn. */
function contours({ outlines: [L, R] }: Seen, sewn: number): Figure {
  const [W, H] = [232, 104];
  const n = L.length;
  // The two never touch: the gap between them is least where both are high.
  const both = Math.max(...L.map((x, i) => x + R[i]));
  const at = (i: number, y: number): [number, number] => [4 + ((W - 8) * i) / (n - 1), y];
  const [low, high] = [
    [...L].map((x, i) => at(i, 6 + (x / both) * (H - 16))),
    [...R].map((x, i) => at(i, H - 6 - (x / both) * (H - 16))),
  ];
  const now = 4 + (W - 8) * sewn;
  return {
    title:
      'The outlines of both trees. The sphere is this picture with every upright line drawn together',
    box: [W, H],
    lines: [
      { points: low, colour: '#e9c46a' },
      { points: high, colour: '#dfe5ee' },
      { points: [[now, 2], [now, H - 2]], colour: '#ffffff', faint: true }, // prettier-ignore
    ],
  };
}

/** Edges that a circle meets by the edges of the map, both as powers of ten, and the slope that KPZ foretell. */
function line(rounds: readonly (readonly Count[])[], matter: number): Figure {
  const [W, H] = [232, 104];
  const all = means(rounds);
  const [first, last] = [all[0], all.at(-1)!];
  const x = (n: number) => 22 + ((W - 44) * Math.log(n / first[0])) / Math.log(last[0] / first[0]);
  const y = (m: number) => 22 + ((H - 44) * Math.log(m / first[1])) / Math.log(last[1] / first[1]);
  const law = all.map(([n]) => [x(n), y(last[1] * (n / last[0]) ** foretold(matter))] as const);
  return {
    title: `Edges that a circle meets, on ${rounds.length} spheres of each size. Faint: the slope of KPZ`,
    box: [W, H],
    lines: [
      { points: law, colour: '#8fb4e8', faint: true },
      ...all.map(([n, m]) => ({
        points: Array.from(
          { length: 13 },
          (_, i) =>
            [
              x(n) + 3 * Math.cos((i * Math.PI) / 6),
              y(m) + 3 * Math.sin((i * Math.PI) / 6),
            ] as const,
        ),
        colour: '#e9c46a',
        fill: '#e9c46a',
        closed: true,
      })),
    ],
    words: all.map(([n, m]) => ({
      at: [x(n) - 14, y(m) + 7],
      text: `${m.toFixed(0)} of ${n.toFixed(0)}`,
    })),
  };
}
