import { Vector3 } from 'three';
import { sure } from '../../app/format';
import type { Store } from '../../app/store';
import type { Figure, StateOf, ViewPicture } from '../../app/view';
import { Eye } from '../../gpu/eye';
import type { Stage } from '../../gpu/stage';
import { Bodies, ENAMEL, PORCELAIN, type Paint } from '../../look/bodies';
import { ball, together, tube } from '../../look/shapes';
import { remote } from '../../worker/remote';
import { shape, turned, type Sum } from './kernel';
import { stone } from './stone';
import type { controls } from './view';
import type { Work } from './worker';

type S = StateOf<typeof controls>;
type Place = [number, number, number];

/** The gap opens towards this azimuth; across it lies the line about which the fourth dimension turns. */
const GAP = -1.15;
const ACROSS = GAP + Math.PI / 2 + 0.17;
/** Edges to the outer corners have this length. */
const SIZE = 1.4;
/** The bars stand on an arc of this radius, turned aside and half as wide (radians), so far below the hinge. */
const ARC = 1.62;
const ASIDE = 0.42;
const HALF = 1.12;
const FLOOR = -1;
/** Height of the longest bar. */
const TALL = 0.46;
/** Seconds for bending and back. */
const SWING = 12;

/** Satin gold, which also throws back some light in all directions; the walls are engraved along the hinge. */
const GILT: Paint = {
  front: [1, 0.66, 0.25],
  metal: 1,
  rough: 0.3,
  glsl: `
    float w = fwidth(more.x) * 34., line = more.x > .04 ? smoothstep(.1 + w, .06, abs(fract(more.x * 34.) - .5)) * min(1., .2 / w) : 0.;
    s.rough += .3 * line;
    s.colour *= 1. - .3 * line;
    s.glow = vec3(1, .56, .16) * .075 * dot(front.rgb, vec3(.33)) * (1. - .4 * line);`,
};
const CLAY: Paint = { ...PORCELAIN, front: [0.56, 0.54, 0.51], rough: 0.35 };
const RAIL: Paint = { ...ENAMEL, front: [0.03, 0.1, 0.2] };

const toward = (p: readonly number[], q: readonly number[], t: number) =>
  p.map((x, k) => x + t * (q[k] - x)) as Place;
const middle = (c: readonly Place[]) =>
  [0, 1, 2].map((k) => c.reduce((x, p) => x + p[k], 0) / c.length) as Place;

/**
 * The corners of the hinge, and those round it, laid out flat with the gap open: the shadow in our space of
 * a body in four dimensions, turned by `turn` from the direction in which the hinge is seen edge on.
 */
export function corners({ atoms, bend, turn }: Pick<S, 'atoms' | 'bend' | 'turn'>) {
  const { edge2, angle } = shape(atoms, bend);
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const [e, f] = [Math.cos(ACROSS), Math.sin(ACROSS)];
  /** (x, y) lies in the plane of the hinge and (u, v) across it. */
  const shadow = (x: number, y: number, u: number, v: number): Place => {
    const more = (c - 1) * (u * e + v * f) + s * y;
    return [SIZE * (u + more * e), SIZE * (v + more * f), SIZE * x];
  };
  const [near, far] = [Math.sqrt(edge2 / 3), Math.sqrt(1 - edge2 / 3)];
  return {
    hinge: [0, 1, 2].map((k) => {
      const a = (2 * Math.PI * k) / 3;
      return shadow(near * Math.cos(a), near * Math.sin(a), 0, 0);
    }),
    ring: Array.from({ length: atoms + 1 }, (_, k) => {
      const a = GAP + bend / 2 + k * angle;
      return shadow(0, 0, far * Math.cos(a), far * Math.sin(a));
    }),
  };
}

export default function hinge(stage: Stage, store: Store<S>): ViewPicture<S> {
  const eye = new Eye(0.3, new Vector3(0, 0, -0.42));
  const bodies = new Bodies(stage, eye);
  const nothing = ball([0, 0, 0], 1e-6, 3);
  const stones = bodies.add(nothing, CLAY);
  const walls = bodies.add(nothing, GILT);
  const bars = bodies.add(nothing, GILT);
  const rail = bodies.add(nothing, RAIL);
  const work = remote<Work>(
    new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
  );
  let s = store.get();
  let sum: Sum = { terms: Array<number>(3 * s.spin + 1).fill(0), sum: 0 };
  /** How many terms the row was made for: the bead stands by it. */
  let many = 0;
  let swing = 0;
  /** On a small screen the drawing would cover the picture: a touch brings it. */
  let drawing = stage.width > 700;

  /** Up to which spin there are bars. Beyond twice that of the others and one none reaches 1 % of the longest. */
  const shown = () => (2 * sum.terms.length + 4) / 3;
  /** Where the bar of the spin b has its end, at this height. */
  const place = (b: number, height: number): Place => {
    const f = GAP + ASIDE + HALF * ((2 * b + 1) / shown() - 1);
    return [ARC * Math.cos(f), ARC * Math.sin(f), FLOOR + height];
  };

  /** The atoms round the hinge. */
  const build = () => {
    const { hinge, ring } = corners(s);
    stones.shape = together([
      ...ring.slice(1).map((q, k) => {
        const atom = [...hinge, ring[k], q];
        return stone(
          atom.map((p) => toward(p, middle(atom), 0.2)),
          0.022,
        );
      }),
      ball(place(shape(s.atoms, s.bend).area * s.spin, 0), 0.06),
    ]);
    walls.shape = together([
      ...ring.slice(s.bend < 0.02 ? 1 : 0).map((q) => stone([q, ...hinge], 0.005, 26)),
      ...[0, 1, 2].map((k) => tube([hinge[k], hinge[(k + 1) % 3]], 0.024)),
    ]);
  };

  /** The terms of the sum, and what is left. */
  const count = () => {
    const scale = TALL / Math.max(...sum.terms.map(Math.abs), 1e-9);
    const bar = (b: number, value: number, thick: number) => {
      const height = value * scale;
      return tube([place(b, 0), place(b, Math.abs(height) < 2e-3 ? 2e-3 : height)], thick);
    };
    bars.shape = together([
      ...sum.terms.slice(0, shown()).map((a, b) => bar(b, a, Math.min(0.045, 1.2 / shown()))),
      bar(1.06 * shown(), sum.sum, 0.07),
    ]);
    rail.shape = tube(
      Array.from({ length: 90 }, (_, i) => place((i / 89) * shown() - 0.5, 0)),
      0.013,
      false,
      10,
    );
  };

  const ask = () =>
    void work.ask('around', s.atoms, s.spin, s.bend).then((found) => {
      sum = found;
      count();
      if (many !== sum.terms.length) build();
      many = sum.terms.length;
      stage.invalidate();
    });

  return {
    look: { curve: 'paint', exposure: 1, halo: 0.06 },
    bodies: true,
    set(state, changed) {
      s = state;
      eye.turn(s.camera);
      if (['atoms', 'spin', 'bend'].some((k) => changed.has(k as keyof S))) ask();
      if ([...changed].some((k) => k !== 'camera')) build();
    },
    get busy() {
      return work.busy;
    },
    get urged() {
      return swing > 0;
    },
    step(dt) {
      if (!swing) return false;
      swing = Math.max(0, swing - dt / SWING);
      store.set({ bend: 1.1 * (1 - Math.cos(2 * Math.PI * swing)) });
      return swing > 0;
    },
    draw: (frame) => bodies.draw(frame),
    grab(at) {
      const { ring } = corners(s);
      const k = eye.nearest(at, ring, 0.16);
      // An atom opposite to the gap says little about how far it is open.
      const share = 0.5 - k / s.atoms;
      if (k < 0 || Math.abs(share) < 0.2) return undefined;
      swing = 0;
      return (to) => {
        const [x, y] = eye.onto(to, [0, 0, 0], new Vector3(0, 0, 1)).toArray();
        // Undo the turn in the fourth dimension, which makes the ring narrower.
        const [e, f] = [Math.cos(ACROSS), Math.sin(ACROSS)];
        const more = (1 / Math.max(0.1, Math.cos(s.turn)) - 1) * (x * e + y * f);
        const angle = Math.atan2(y + more * f, x + more * e) - GAP;
        const round = (((angle - (2 * Math.PI * k) / s.atoms) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI; // prettier-ignore
        store.set({ bend: Math.min(2.4, Math.max(0, round / share)) });
      };
    },
    act: {
      swing() {
        swing = 1;
      },
    },
    facts() {
      const { terms, sum: left } = sum;
      const longest = terms.reduce((m, a, b) => (Math.abs(a) > Math.abs(terms[m]) ? b : m), 0);
      const { angle, area } = shape(s.atoms, s.bend);
      return [
        {
          name: 'Left over',
          value: `${sure(100 * left, Math.max(1e-7, Math.abs(left)))} %`,
          hint: 'The sum of all bars, as a share of the sum of their lengths',
        },
        {
          name: 'Longest bar',
          value: `b = ${longest}`,
          hint: 'The spin of the hinge that contributes most',
        },
        {
          name: 'By geometry',
          value: `b = ${sure(area * s.spin, 0.05)}`,
          hint: 'The area that the hinge has in the bent geometry of the boundary: the porcelain bead',
        },
        {
          name: 'Angle in each atom',
          value: `${sure((angle * 180) / Math.PI, 0.05)}°`,
          hint: 'Between the two golden walls of an atom, at the hinge',
        },
      ];
    },
    tap() {
      drawing = !drawing;
    },
    figure: () => (drawing ? wave(sum.terms) : null),
    words: () =>
      `${s.atoms} porcelain stones with golden walls between them stand round a golden triangle, ${s.bend < 0.02 ? 'closed' : `with a gap of ${s.bend.toFixed(2)} radians`}. Before them a row of golden bars, up and down, of whose length ${(100 * sum.sum).toFixed(1)} per cent is left when all are added.`,
    dispose() {
      work.dispose();
      bodies.dispose();
    },
  };
}

/** The same amplitude by the turn round the hinge: the sum of the bars is its height at no turn. */
function wave(terms: readonly number[]): Figure {
  const n = 160;
  const heights = Array.from({ length: n + 1 }, (_, i) => turned(terms, (Math.PI * i) / n));
  const most = Math.max(...heights.map(Math.abs), 1e-9);
  const at = (i: number, y: number): [number, number] => [12 + (196 * i) / n, 62 + 44 * y];
  return {
    title: 'The amplitude, by how far one is turned on a way round the hinge',
    box: [220, 116],
    lines: [
      { points: [at(0, 0), at(n, 0)], colour: '#8a94a8', faint: true },
      { points: heights.map((y, i) => at(i, y / most)), colour: '#e9c46a' },
      { points: circle(at(0, heights[0] / most), 3), colour: '#e9c46a', fill: '#e9c46a', closed: true }, // prettier-ignore
    ],
    words: [
      { at: [16, 4], text: 'not at all' },
      { at: [176, 4], text: '180°' },
    ],
  };
}
const circle = ([x, y]: readonly [number, number], r: number) =>
  Array.from({ length: 16 }, (_, i): [number, number] => [
    x + r * Math.cos((i * Math.PI) / 8),
    y + r * Math.sin((i * Math.PI) / 8),
  ]);
