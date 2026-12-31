import { Vector3 } from 'three';
import type { Store } from '../../app/store';
import type { Figure, StateOf, ViewPicture } from '../../app/view';
import { Eye } from '../../gpu/eye';
import type { Stage } from '../../gpu/stage';
import { Bodies, ENAMEL, GOLD, type Paint, type Shape } from '../../look/bodies';
import { ball, sheet, together, tube } from '../../look/shapes';
import { remote } from '../../worker/remote';
import { sure } from '../../app/format';
import { closedBetween, curveFrom, still, type Closed, type Point, type Space } from './kernel';
import type { controls } from './view';
import type { Work } from './worker';

type S = StateOf<typeof controls>;

/** A curve that runs off is drawn as far as this. */
const FAR = 3.1;
/** The cut is a little to the left of the eye as it first stands, so that both sides are seen. */
const FRONT = -1.75;
/** Within this distance of a height at which the surface closes, the hand is taken to mean it. */
const NEAR = 0.006;

/** Enamel with gilded wires along the parallels, evenly spaced, and along the meridians. */
const WIRED: Paint = {
  ...ENAMEL,
  glsl: `
    vec2 d = vec2(abs(fract(more.x / .11) - .5) * .11, abs(fract(more.y / .2617994) - .5) * .2617994 * more.z);
    float wire = smoothstep(.0052, .0036, min(.055 - d.x, more.z < .06 ? 1. : .1309 * more.z - d.y));
    s.colour = mix(s.colour, vec3(1, .71, .29), wire);
    s.metal = wire; s.rough = mix(s.rough, .3, wire); s.coat *= 1. - wire;`,
};
const RIM: Paint = GOLD;
const FAINT: Paint = { front: [0.05, 0.1, 0.2], rough: 0.5, glow: 0.35 };

export const spaceOf = (s: Pick<S, 'holes' | 'share' | 'distance'>): Space =>
  s.holes === 'one'
    ? { kind: 'falling', holes: [{ z: 0, m: 1 }] }
    : {
        kind: 'resting',
        holes: [
          { z: 0, m: 1 - s.share },
          { z: s.distance, m: s.share },
        ],
      };

export default function vases(stage: Stage, store: Store<S>): ViewPicture<S> {
  const eye = new Eye(0.3);
  const bodies = new Bodies(stage, eye);
  const nothing: Shape = ball([0, 0, 0], 1e-6, 3);
  const vase = bodies.add(nothing, WIRED);
  const rim = bodies.add(nothing, RIM);
  const faint = bodies.add(nothing, FAINT);
  const work = remote<Work>(
    new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
  );
  let s = store.get();
  let list: Closed[] = [];
  let searching = false;
  let curve: Point[] = [];
  let closed: Closed | undefined;

  /** What closes near the bead, at once: while the search for all goes on. */
  const glance = () => {
    const reach = NEAR * size();
    list.push(...closedBetween(spaceOf(s), s.height - reach, s.height + reach, 3, 1));
  };
  const search = () => {
    const space = spaceOf(s);
    // What is closed stays closed while the holes move; the rest is found in a moment.
    const kept = closed && s.holes === 'two' ? still(space, closed) : undefined;
    list = kept ? [kept] : [];
    if (!kept) glance();
    if (kept) queueMicrotask(() => store.set({ height: kept.z }));
    searching = true;
    void work.ask('closed', space).then((found) => {
      const [now] = list;
      list =
        now && !found.some((c) => Math.abs(c.s - now.s) < 0.05 && Math.abs(c.z - now.z) < 1e-5)
          ? [now, ...found]
          : found;
      searching = work.busy;
      form();
      stage.invalidate();
    });
  };

  /** The middle of what there is to see: the hole, or between the two. */
  const middle = () => (s.holes === 'one' ? 0 : s.distance / 2);
  const size = () => (s.holes === 'one' ? 1 : 0.42);

  /** Several may start at almost the same height: an exact one means itself, any other the simplest. */
  const meant = () =>
    list.find((c) => Math.abs(c.z - s.height) < 1e-8) ??
    list.filter((c) => Math.abs(c.z - s.height) < NEAR * size()).sort((a, b) => a.s - b.s)[0];

  const form = () => {
    const space = spaceOf(s);
    closed = meant();
    const whole = curveFrom(space, closed?.z ?? s.height, {
      far: FAR * size() + middle(),
      fine: 0.03 * size(),
    });
    curve = whole;
    if (closed) {
      const { s: end, low } = closed;
      const inside = whole.filter((p) => p.s < end - 1e-3);
      curve = [...inside, { ...inside.at(-1)!, P: 0, Z: low, s: end }];
    }
    // Even steps along the curve, for even facets.
    const half = (Math.PI * (360 - s.cut)) / 360;
    const around = Math.round(20 + half * 26);
    const at = (p: (typeof curve)[number], f: number) => [
      p.P * Math.cos(f),
      p.P * Math.sin(f),
      p.Z,
    ];
    const angle = (j: number) => FRONT + Math.PI - half + (2 * half * j) / around;
    const shape = sheet(curve.length, around + 1, (i, j) =>
      at(curve[curve.length - 1 - i], angle(j)),
    );
    const extra = new Float32Array(4 * curve.length * (around + 1));
    for (let i = 0; i < curve.length; i++)
      for (let j = 0; j <= around; j++) {
        const p = curve[curve.length - 1 - i];
        extra.set([p.s / size(), angle(j), p.P / size(), 0], 4 * (i * (around + 1) + j));
      }
    vase.shape = { ...shape, extra };
    const thick = 0.011 * size();
    const edges =
      s.cut > 0
        ? [0, around].map((j) =>
            tube(
              curve.map((p) => at(p, angle(j))),
              thick,
              false,
              10,
            ),
          )
        : [];
    const marks = list.map((c) => ring(0.05 * size(), c.z, 0.006 * size()));
    rim.shape = together([ball([0, 0, closed?.z ?? s.height], 0.045 * size()), ...edges, ...marks]);
    const top = FAR * size() * 0.86;
    faint.shape = together([
      tube(
        [
          [0, 0, middle() - top],
          [0, 0, middle() + top],
        ],
        0.004 * size(),
        false,
        8,
      ),
      ...space.holes.flatMap((h) =>
        s.holes === 'one'
          ? [meridian(2 * h.m, h.z, FRONT + Math.PI / 2, 0.006)]
          : [ball([0, 0, h.z], 0.018 * size(), 12)],
      ),
    ]);
  };

  return {
    look: { curve: 'paint', exposure: 1.05, halo: 0.05 },
    bodies: true,
    set(state, changed) {
      s = state;
      if (['holes', 'share', 'distance'].some((k) => changed.has(k as keyof S))) search();
      else if (searching && changed.has('height') && !meant()) glance();
      eye.target.set(0, 0, middle());
      eye.turn([s.camera[0], s.camera[1], s.camera[2] * size()]);
      if ([...changed].some((k) => k !== 'camera')) form();
    },
    get busy() {
      return work.busy;
    },
    draw: (frame) => bodies.draw(frame),
    grab(at) {
      const bead = new Vector3(0, 0, closed?.z ?? s.height);
      if (eye.nearest(at, [bead], 0.12) < 0) return undefined;
      const facing = new Vector3(eye.ahead.x, eye.ahead.y, 0).normalize();
      return (to) => store.set({ height: eye.onto(to, bead, facing).z });
    },
    act: {
      next() {
        const now = closed?.z ?? s.height;
        const all = [...list].sort((a, b) => b.z - a.z);
        const c = all.find((x) => x.z < now - 1e-6) ?? all[0];
        if (c) store.set({ height: c.z });
      },
    },
    facts() {
      const facts = [
        {
          name: 'Starts at',
          value: `${sure(closed?.z ?? s.height, closed ? 1e-6 : 1e-3)} M`,
          hint: 'Height on the axis',
        },
      ];
      if (closed)
        facts.push(
          {
            name: 'Closes',
            value:
              closed.loops === 0
                ? 'without a loop'
                : closed.loops === 1
                  ? 'with one loop'
                  : `with ${closed.loops} loops`,
            hint: 'How often the curve crosses itself',
          },
          ...(s.holes === 'two'
            ? [{ name: 'Holds', value: holds(closed, s), hint: 'Which holes are inside' }]
            : []),
          {
            name: 'Area',
            value: `${sure(closed.area, 1e-5)} × 16π M²`,
            hint: 'The horizon of a hole without spin has 16π M²',
          },
        );
      else
        facts.push({
          name: 'Closes',
          value: 'no: it runs off',
          hint: 'Move the bead to one of the small rings on the axis',
        });
      facts.push({
        name: 'Closed surfaces found',
        value: searching ? '…' : String(list.length),
        hint: 'There are more, ever closer to these',
      });
      return facts;
    },
    figure: () => section(curve, spaceOf(s), middle(), size()),
    words: () =>
      closed
        ? `A closed vase of enamel, cut open, inside a black hole: its wall crosses itself ${closed.loops} times.`
        : 'A bowl of enamel, cut open, whose wall leaves the black hole and runs off.',
    dispose() {
      work.dispose();
      bodies.dispose();
    },
  };
}

const holds = ({ z, low }: Closed, { distance }: S): string => {
  const [top, bottom] = [Math.max(z, low), Math.min(z, low)];
  const [lower, upper] = [bottom < 0 && top > 0, bottom < distance && top > distance];
  return lower && upper
    ? 'both holes'
    : lower
      ? 'the lower hole'
      : upper
        ? 'the upper hole'
        : 'neither';
};

const ring = (r: number, z: number, thick: number): Shape =>
  tube(
    Array.from({ length: 40 }, (_, i) => [
      r * Math.cos((i * Math.PI) / 20),
      r * Math.sin((i * Math.PI) / 20),
      z,
    ]),
    thick,
    true,
    8,
  );
const meridian = (r: number, z: number, f: number, thick: number): Shape =>
  tube(
    Array.from({ length: 160 }, (_, i) => {
      const t = (i * Math.PI) / 80;
      return [r * Math.sin(t) * Math.cos(f), r * Math.sin(t) * Math.sin(f), z + r * Math.cos(t)];
    }),
    thick,
    true,
    8,
  );

/** The curve itself, on both sides of the axis. */
function section(curve: Point[], space: Space, middle: number, size: number): Figure {
  const k = 40 / size;
  const at = (P: number, Z: number): [number, number] => [100 + k * P, 95 + k * (Z - middle)];
  const half = curve.filter((_, i) => i % 2 === 0 || i === curve.length - 1);
  const circle = Array.from({ length: 61 }, (_, i) =>
    at(2 * Math.cos((i * Math.PI) / 30), 2 * Math.sin((i * Math.PI) / 30)),
  );
  return {
    title: 'The section',
    box: [200, 190],
    lines: [
      {
        points: [
          [100, 4],
          [100, 186],
        ],
        colour: '#8a94a8',
        faint: true,
      },
      ...(space.kind === 'falling' ? [{ points: circle, colour: '#7ab8ff', faint: true }] : []),
      { points: half.map((p) => at(-p.P, p.Z)), colour: '#e9c46a', faint: true },
      { points: half.map((p) => at(p.P, p.Z)), colour: '#e9c46a' },
    ],
    words: space.kind === 'falling' ? [{ at: [150, 176], text: 'horizon' }] : [],
  };
}
