import { Matrix3, Vector3, Vector4 } from 'three';
import { power, whole } from '../../app/format';
import type { Store } from '../../app/store';
import type { Fact, Figure, StateOf, ViewPicture } from '../../app/view';
import { Pass } from '../../gpu/pass';
import type { Stage } from '../../gpu/stage';
import type { Vec2 } from '../../kernel/types';
import { Jewels, type Bead, type Wire } from '../../look/jewels';
import { Letters } from '../../look/letters';
import { along, Chart } from '../../maths/hyperbolic';
import { half } from '../../maths/igusa';
import * as kernel from './kernel';
import { dial, typeset } from './numbers';
import { attractor, bound, entropy, first, halves, ln, lone, states, tileAt, walls } from './tiles';
import type { Charges, Tile } from './tiles';
import shader from './picture.glsl';
import type { controls } from './view';

type S = StateOf<typeof controls>;

/** Numbers of half-BPS states are written out up to this Q²/2: with three hundred digits. */
const MOST = 700;
/** How fast one walks (lengths of the plane per second), and how far by one touch of a key. */
const PACE = 0.55;
const STRIDE = 1.5;
/** The radius of the disc at zoom 1, and the part of it beyond which the map follows the visitor. */
const DISC = 0.87;
const REACH = 0.62;

const charges = (s: S): Charges => [s.electric, s.magnetic, s.both];
const same = (a: Tile, b: Tile) => a.cusps.every((c, i) => c.join() === b.cusps[i].join());

export default function counting(stage: Stage, store: Store<S>): ViewPicture<S> {
  const pass = new Pass(shader, {
    lens: { value: new Vector3() },
    map: { value: new Vector4() },
    disc: { value: DISC },
    ground: { value: 1 },
    first: { value: new Vector3() },
    alone: { value: 1 },
    even: { value: false },
    pairs: { value: true },
    here: { value: new Matrix3() },
  });
  const u = pass.uniforms;
  const letters = new Letters(() => {
    pixel = 0;
    stage.invalidate();
  });
  const jewels = new Jewels();
  let s = store.get();
  let chart = new Chart(s.map, DISC);
  let alone = 1n;
  let here = first([1, 1, 1]);
  let hole: Vec2 = [0, 1];
  /** A pixel of the page in the picture, for which the numbers have been set; 0 if they have to be. */
  let pixel = 0;
  let goal: Vec2 | null = null;

  /** The index in a tile, or nothing if it has too many digits. */
  const index = (tile: Tile): bigint | null => {
    const { pairs } = bound(tile);
    if (!s.pairs) return alone;
    if (pairs.some((p) => Math.max(...p.halves) > MOST)) return null;
    return pairs.reduce((sum, p) => sum + states(p), alone);
  };
  const go = (to: Vec2) => {
    if (stage.playing) goal = to;
    else store.set({ vacuum: to, map: followed(to) });
  };
  /** The map, moved on if this point would come too near to its edge. */
  const followed = (t: Vec2): number[] => {
    const p = chart.to(t);
    const far = Math.hypot(...p) / (REACH * (chart.disc ? Math.min(1, chart.disc) : 1));
    return far > 1 ? [...chart.pulled(p, [p[0] / far, p[1] / far]), s.map[3]] : [...s.map];
  };
  const set = (now: number) => {
    pixel = now;
    const [low, high] = [stage.place(0, stage.height), stage.place(stage.width, 0)];
    const numbers = typeset(
      chart,
      tileAt(chart.from([0, 0]), charges(s)),
      [low.x, high.x, low.y, high.y],
      pixel,
      letters.width,
      { at: chart.to(hole), radius: 0.045, outside: true },
      (tile) => {
        const value = index(tile);
        return value === null ? null : { text: whole(value), light: same(tile, here) ? 1 : 0.78 };
      },
    );
    letters.show([...numbers, ...dial(chart, pixel)]);
  };
  /** The way that the black hole's pull takes, the pairs bound here, the hole, and the visitor. */
  const adorn = () => {
    const line = (a: Vec2, b: Vec2) => {
      const { length } = along(a, b, 0);
      return Array.from({ length: 49 }, (_, i) => chart.to(along(a, b, (i / 48) * length).at));
    };
    const t = s.vacuum as Vec2;
    const things: (Wire | Bead)[] = [{ wire: 'gold', points: line(t, hole), radius: 0.0032 }];
    for (const p of s.pairs ? bound(here).pairs : []) {
      const [a, b] = halves(p, t).at;
      things.push({ wire: 'ivory', points: line(a, b), radius: 0.0045 });
      for (const at of [a, b]) things.push({ bead: 'gold', at: chart.to(at), radius: 0.015 });
    }
    things.push({ bead: 'night', at: chart.to(hole), radius: 0.034 });
    things.push({ bead: 'pearl', at: chart.to(t), radius: 0.026 });
    jewels.show(things);
  };

  return {
    look: { curve: 'paint', halo: 0.05 },
    set(state, changed) {
      s = state;
      const c = charges(s);
      if (changed.has('electric') || changed.has('magnetic') || changed.has('both')) {
        alone = lone(c);
        hole = attractor(c);
      }
      chart = new Chart(s.map, s.plane === 'half' ? 0 : DISC * s.map[3]);
      const old = here;
      here = tileAt(s.vacuum as Vec2, c);
      if (!same(old, here) || [...changed].some((k) => k !== 'vacuum')) pixel = 0;
      u.map.value.set(chart.x, chart.y, Math.cos(chart.turn), Math.sin(chart.turn));
      u.disc.value = chart.disc;
      u.ground.value = chart.ground;
      u.first.value.set(...first(c).f);
      u.alone.value = ln(alone);
      u.even.value = s.both % 2 === 0;
      u.pairs.value = s.pairs;
      u.here.value.fromArray(walls(here).flat());
      adorn();
    },
    step(dt) {
      if (!goal) return false;
      const { at, length } = along(s.vacuum as Vec2, goal, PACE * dt);
      if (length <= PACE * dt) goal = null;
      store.set({ vacuum: at, map: followed(at) });
      return true;
    },
    draw(frame) {
      const now = stage.place(1, 0).x - stage.place(0, 0).x;
      if (now !== pixel) set(now);
      u.lens.value.copy(frame.lens);
      pass.draw(stage.renderer, frame.target);
      letters.draw(stage.renderer, frame);
      jewels.draw(stage.renderer, frame);
    },
    act: { walk: () => go(hole) },
    grab(from) {
      goal = null;
      const at = chart.to(s.vacuum as Vec2);
      if (Math.hypot(at[0] - from.x, at[1] - from.y) < 0.07)
        return ({ x, y }) => store.set({ vacuum: chart.from(chart.within([x, y])) });
      const start = chart;
      return ({ x, y }) =>
        store.set({ map: [...start.pulled([from.x, from.y], [x, y]), s.map[3]] });
    },
    tap({ x, y }) {
      if (!chart.disc || Math.hypot(x, y) < chart.disc) go(chart.from([x, y]));
    },
    turn(right, up, factor) {
      if (factor !== 1) {
        const [x, y, turn, zoom] = s.map;
        store.set({ map: chart.disc ? [x, y, turn, zoom / factor] : [x, y * factor, turn, zoom] });
        return;
      }
      goal = null;
      const t = s.vacuum as Vec2;
      const [x, y] = chart.to(t);
      // As far in the plane wherever one stands: found from a small step in the picture.
      const near = chart.from(chart.within([x + right / 100, y + up / 100]));
      const { length } = along(t, near, 0);
      const stride = (STRIDE * Math.hypot(right, up)) / Math.max(length, 1e-9) / 100;
      const at = chart.from(chart.within([x + right * stride, y + up * stride]));
      store.set({ vacuum: at, map: followed(at) });
    },
    facts() {
      const c = charges(s);
      const value = index(here);
      const { pairs } = bound(here);
      const size = kernel.index(here.f, ln(alone), s.both % 2 === 0)[0] / Math.LN10;
      const short = (x: bigint) => (String(x).length > 21 ? power(Number(x), 5) : whole(x));
      const [loose] = pairs;
      const few = (f: number) => {
        const n = f > MOST ? null : half(f);
        return n === null ? '…' : n < 1_000_000n ? whole(n) : power(Number(n), 3);
      };
      const sized = (x: number) => (x < 1e4 ? x.toPrecision(3) : power(x));
      const list: Fact[] = [
        {
          name: 'Index here',
          value: value === null ? `has about ${Math.round(size)} digits` : short(value),
          hint: 'States that rotate an even number of half turns, minus the others',
        },
        { name: 'The hole alone', value: short(alone), hint: 'It is there in every vacuum' },
        {
          name: 'Pairs bound here',
          value: String(pairs.length),
          hint: 'One for each wall on the way to the hole',
        },
        {
          name: 'Loosest pair',
          value: loose ? `${loose.product} × ${loose.halves.map(few).join(' × ')}` : 'none',
          hint: 'States of its rotation, and of its two halves',
        },
        {
          name: 'Its halves are apart',
          value: loose ? sized(halves(loose, s.vacuum as Vec2).distance) : '–',
          hint: 'In units of |Q_R ∧ P_R|^(−½), which the moduli set',
        },
      ];
      if (s.entropy) {
        const [area, corrected] = entropy(c);
        list.push(
          { name: 'ln of the hole’s index', value: ln(alone).toFixed(2) },
          {
            name: 'A quarter of its area',
            value: area.toFixed(2),
            hint: 'π√(Q²P² − (Q·P)²), after Bekenstein and Hawking',
          },
          {
            name: 'With the first correction',
            value: corrected.toFixed(2),
            hint: 'From terms with four derivatives',
          },
        );
      }
      return list;
    },
    figure: () => (s.entropy ? drawing(charges(s)) : null),
    words() {
      const { length } = bound(here).pairs;
      const value = index(here);
      return `A hyperbolic plane tiled with enamel between walls of gold, a number on every tile. You stand on one with ${value === null ? 'a very long number' : `the number ${value}`}; ${length || 'no'} bound ${length === 1 ? 'pair adds' : 'pairs add'} to the ${alone} of the black hole alone.`;
    },
    dispose() {
      for (const x of [pass, letters, jewels]) x.dispose();
    },
  };
}

/** Area law, first correction and exact logarithm for many holes, and for this one. */
let cloud: { area: number; corrected: number; exact: number }[] = [];
const point = (c: Charges) => {
  const [area, corrected] = entropy(c);
  return { area, corrected, exact: ln(lone(c)) };
};
function drawing(c: Charges): Figure {
  const upTo = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  if (!cloud.length)
    cloud = upTo(1, 6).flatMap((m) =>
      upTo(m, 6).flatMap((n) => upTo(0, m).map((l) => point([n, m, l]))),
    );
  const it = point(c);
  const most = Math.max(40, 1.08 * it.exact);
  const [wide, high] = [226, 170];
  const to = (x: number, y: number): Vec2 => [(x / most) * wide, (y / most) * high];
  const dot = (x: number, y: number, r: number) =>
    Array.from({ length: 12 }, (_, i): Vec2 => {
      const [p, q] = to(x, y);
      return [p + r * Math.cos((i * Math.PI) / 6), q + r * Math.sin((i * Math.PI) / 6)];
    });
  return {
    title:
      'Each dot is a black hole: the logarithm of its index over a quarter of its area. The line is the area law, the rings add its first correction',
    box: [wide, high],
    lines: [
      { points: [to(0, 0), to(most, most)], colour: '#a3acbd', faint: true },
      ...cloud.flatMap(({ area, corrected, exact }) => [
        { points: dot(area, exact, 1.1), colour: '#7ab8ff', fill: '#7ab8ff', closed: true },
        { points: dot(area, corrected, 2.6), colour: '#e9c46a', faint: true, closed: true },
      ]),
      { points: [to(it.area, it.area), to(it.area, it.exact)], colour: '#ffffff', faint: true },
      { points: dot(it.area, it.exact, 2.8), colour: '#ffffff', fill: '#ffffff', closed: true },
      { points: dot(it.area, it.corrected, 4.6), colour: '#e9c46a', closed: true },
    ],
  };
}
