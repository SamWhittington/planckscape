import { Vector2, Vector3, Vector4 } from 'three';
import { power, sure } from '../../app/format';
import type { Store } from '../../app/store';
import type { Fact, Figure, StateOf, ViewPicture } from '../../app/view';
import { Pass } from '../../gpu/pass';
import type { Stage } from '../../gpu/stage';
import type { Vec2 } from '../../kernel/types';
import { Jewels, type Bead, type Wire } from '../../look/jewels';
import { Letters, type Word } from '../../look/letters';
import { silk, weave } from '../../look/silk';
import {
  classical,
  fixedPoint,
  matter,
  OURS,
  separatrix,
  slant,
  track,
  turning,
  type Fixed,
  type Model,
  type Track,
} from './paths';
import shader from './picture.glsl';
import type { controls } from './view';

type S = StateOf<typeof controls>;
const KINDS = ['Ia', 'Ib', 'II', 'III'] as const;
/** Where our universe turns, in powers of ten, and how many of them the way there passes in a second. */
export const DEEP = 60.3;
const PACE = 4;
/** How often in a second the threads run on by a period. */
const RUN = 0.35;
/** The size of the letters, in pixels. */
const TYPE = 15;
const GLYPHS = [...new Set('NogravityyourtheoryouruniversefixedpointotherwisecutheretheapproximationendscosmologicalconstantstrengthoffreevlaYTOIbIH0123456789−λg→↑')].join(''); // prettier-ignore

export const modelOf = (s: Pick<S, 'cutoff' | 'scalars' | 'fermions' | 'vectors'>): Model => {
  const kind = KINDS.indexOf(s.cutoff);
  return s.cutoff === 'II'
    ? { kind, scalars: s.scalars, fermions: s.fermions, vectors: s.vectors }
    : { kind, scalars: 0, fermions: 0, vectors: 0 };
};

/** What the picture shows: the middle and the extent of both couplings, in units of 10^−zoom. */
export function boxOf(fixed: Fixed | null, zoom: number) {
  const near = Math.min(1, zoom);
  const [l, g] = fixed && Math.abs(fixed.at[0]) < 20 && fixed.at[1] < 20 ? fixed.at : [0.19, 0.7];
  // Of a fixed point far from the usual place all is shown that lies between it and no gravity.
  const wide = Math.max(0.62, 0.34 - 0.62 * l);
  const high = Math.max(0.64, 0.78 * g);
  const mix = (a: number, b: number) => a + near * (b - a);
  return {
    l: mix(Math.min(0.06, 0.42 - 0.9 * wide), 0),
    g: mix(0.84 * high, 0.5),
    wide: mix(wide, 0.62),
    high: mix(high, 0.64),
  };
}

export default function flowOfTheories(stage: Stage, store: Store<S>): ViewPicture<S> {
  const pass = new Pass(shader, {
    lens: { value: new Vector3() },
    box: { value: new Vector4() },
    unit: { value: 1 },
    kind: { value: 0 },
    fields: { value: new Vector2() },
    way: { value: 0 },
    ...silk(),
  });
  const u = pass.uniforms;
  const jewels = new Jewels();
  const letters = new Letters(stage, () => draw(), GLYPHS, 72);
  let s = store.get();
  let model = modelOf(s);
  let fixed: Fixed | null = null;
  let others: Fixed[] = [];
  let border: Track = [];
  /** The theory of the hand, to larger and to smaller scales. */
  let golden: Track = [];
  let flying = 0;
  let pixel = 0;
  let half: readonly [number, number] = [1, 1];

  const box = () => boxOf(fixed, s.zoom);
  const unit = () => 10 ** -s.zoom;
  const place = ([l, g]: Vec2, b = box()): Vec2 => [(l - b.l) / b.wide, (g - b.g) / b.high];

  const trace = () => {
    const [b, z] = [box(), unit()];
    const from: Vec2 = [s.theory[0] / z, s.theory[1] / z];
    const inside = (p: Vec2) => {
      const [x, y] = place(p, b);
      return Math.abs(x) < 1.3 * half[0] && Math.abs(y) < 1.3 * half[1];
    };
    golden = inside(from)
      ? [...track(model, from, 16, z, inside).slice(1).reverse(), ...track(model, from, -16, z, inside)] // prettier-ignore
      : [];
  };

  const draw = () => {
    if (!pixel) return;
    const [b, z] = [box(), unit()];
    const put = (points: readonly Vec2[]) => points.map((p) => place(p, b));
    const wires: (Wire | Bead)[] = [];
    const words: Word[] = [];
    const size = TYPE * pixel;
    const say = (text: string, [x, y]: Vec2, side: -1 | 0 | 1 = 1, light = 1) => {
      const wide = letters.width(text) * size;
      // A word stays in the picture.
      const edge = half[0] - wide / 2 - 0.03;
      const at: Vec2 = [Math.min(edge, Math.max(-edge, x + side * (wide / 2 + 14 * pixel))), y];
      // And where two would lie on each other, the first stays.
      const free = words.every((w) => Math.abs(w.at[1] - y) > 1.3 * size || Math.abs(w.at[0] - at[0]) > (letters.width(w.text) * size + wide) / 2 + size); // prettier-ignore
      if (free && Math.abs(y) < half[1]) words.push({ text, at, size, light });
    };
    const far = 3 * Math.max(...half);
    wires.push({ wire: 'ivory', points: [[-far, place([0, 0], b)[1]], [far, place([0, 0], b)[1]]], radius: 0.7 * pixel, light: 0.35 }); // prettier-ignore
    wires.push({ wire: 'ivory', points: [[place([0, 0], b)[0], -far], [place([0, 0], b)[0], far]], radius: 0.7 * pixel, light: 0.35 }); // prettier-ignore
    // Our universe: by both parts of its law near no gravity, and further up by the whole flow.
    const a = slant(model);
    const ours: Vec2[] = Array.from({ length: 260 }, (_, i) => {
      const g = (b.g + b.high * half[1]) * 10 ** (-3.4 + (3.45 * i) / 259);
      return [OURS / z / z / g + a * g, g];
    });
    const line = s.zoom < 2 ? [...ours.filter(([, g]) => g * z < 1e-3), ...border.map(([, l, g]): Vec2 => [l / z, g / z])] : ours; // prettier-ignore
    wires.push({ wire: 'coral', points: put(line), radius: 1.9 * pixel });
    if (golden.length > 1) {
      wires.push({ wire: 'gold', points: put(golden.map(([, l, g]): Vec2 => [l, g])), radius: 2 * pixel }); // prettier-ignore
      // A pearl for each factor of ten in the scale.
      for (let k = 1; k < golden.length; k++) {
        const [p, q] = [golden[k - 1], golden[k]];
        const [m, n] = [p[0], q[0]].map((t) => Math.floor(t / Math.LN10));
        if (m === n) continue;
        const r = (Math.max(m, n) * Math.LN10 - p[0]) / (q[0] - p[0]);
        wires.push({ bead: 'pearl', at: place([p[1] + r * (q[1] - p[1]), p[2] + r * (q[2] - p[2])], b), radius: 3 * pixel }); // prettier-ignore
      }
      wires.push({ bead: 'gold', at: place([s.theory[0] / z, s.theory[1] / z], b), radius: 7 * pixel }); // prettier-ignore
    }
    const origin = place([0, 0], b);
    wires.push({ bead: 'night', at: origin, radius: 6 * pixel });
    say('no gravity', [origin[0], origin[1] - 1.1 * size], -1);
    if (s.zoom < 1.5) {
      for (const { at } of others) wires.push({ bead: 'gold', at: place([at[0] / z, at[1] / z], b), radius: 4 * pixel }); // prettier-ignore
      if (fixed) {
        const at = place([fixed.at[0] / z, fixed.at[1] / z], b);
        wires.push({ bead: 'pearl', at, radius: 8 * pixel });
        if (Math.abs(at[0]) < half[0] && Math.abs(at[1]) < half[1]) say('fixed point', at);
      }
    }
    // Where it is still alone: low in the whole picture, higher in an enlarged one.
    const [x, y] = put(line).find((p) => p[1] > (s.zoom < 1.5 ? -0.3 : 0.35)) ?? [9, 9];
    if (Math.abs(x) < half[0]) say('our universe', [x, y]);
    say('cosmological constant', [half[0], place([0, 0], b)[1] - 1.1 * size], -1, 0.75);
    say('strength of gravity', [place([0, 0], b)[0], half[1] - 64 * pixel], -1, 0.75);
    const end = place([0.5 / z, 0], b);
    if (model.kind !== 3 && s.zoom < 1.5 && end[0] < half[0])
      say('here the approximation ends', [end[0], half[1] - 64 * pixel], 1, 0.6);
    jewels.show(wires);
    letters.show(words);
  };

  return {
    look: { curve: 'paint', halo: 0.07 },
    get urged() {
      return flying !== 0;
    },
    set(state, changed) {
      s = state;
      if (['cutoff', 'scalars', 'fermions', 'vectors'].some((k) => changed.has(k as keyof S))) {
        model = modelOf(s);
        fixed = fixedPoint(model);
        others = KINDS.map((_, kind) => ({
          ...modelOf({ ...s, scalars: 0, fermions: 0, vectors: 0 }),
          kind,
        })) // prettier-ignore
          .filter((m) => m.kind !== model.kind)
          .flatMap((m) => fixedPoint(m) ?? []);
        border = separatrix(model);
        u.kind.value = model.kind;
        u.fields.value.set(...matter(model));
      }
      const b = box();
      u.box.value.set(b.l, b.g, b.wide, b.high);
      u.unit.value = unit();
      trace();
      draw();
    },
    step(dt) {
      u.way.value = (stage.time * RUN) % 1;
      if (!flying) return true;
      const zoom = Math.min(DEEP, Math.max(0, s.zoom + flying * PACE * dt));
      if (zoom === (flying > 0 ? DEEP : 0)) flying = 0;
      store.set({ zoom });
      return true;
    },
    draw(frame) {
      u.lens.value.copy(frame.lens);
      weave(u, stage, frame);
      const now = stage.place(1, 0).x - stage.place(0, 0).x;
      if (now !== pixel || frame.half[0] !== half[0] || frame.half[1] !== half[1]) {
        [pixel, half] = [now, [...frame.half]];
        trace();
        draw();
      }
      pass.draw(stage.renderer, frame.target);
      jewels.draw(stage.renderer, frame);
      letters.draw(stage.renderer, frame);
    },
    grab() {
      flying = 0;
      return ({ x, y }) => {
        const [b, z] = [box(), unit()];
        store.set({ theory: [(b.l + b.wide * x) * z, Math.max(0, b.g + b.high * y) * z] });
      };
    },
    tap(at) {
      this.grab!(at)!(at);
    },
    turn(right, up, factor) {
      flying = 0;
      if (factor !== 1) store.set({ zoom: Math.min(61, Math.max(0, s.zoom - 3 * Math.log10(factor))) }); // prettier-ignore
      else store.set({ theory: [s.theory[0] + 0.5 * right * unit(), Math.max(0, s.theory[1] + 0.5 * up * unit())] }); // prettier-ignore
    },
    act: {
      fly() {
        flying = s.zoom > DEEP - 1 ? -1 : 1;
      },
    },
    facts() {
      const list: Fact[] = [];
      if (fixed) {
        const { at, re, im, turns } = fixed;
        list.push(
          {
            name: 'Fixed point',
            value: `g = ${sure(at[1], 5e-6)}, λ = ${sure(at[0], 5e-6)}`,
            hint: 'g = G k² and λ = Λ/k²: there both stay the same at all small scales',
          },
          {
            name: 'Its exponents',
            value: turns
              ? `${sure(re, 5e-4)} ± ${sure(im, 5e-4)} i`
              : `${sure(re + im, 5e-4)} and ${sure(re - im, 5e-4)}`,
            hint: 'How fast theories leave it as the scale grows: two that are positive, two numbers to measure',
          },
        );
      } else
        list.push({ name: 'Fixed point', value: 'none with gravity that attracts', hint: 'Too much matter of one kind' }); // prettier-ignore
      list.push({
        name: 'The picture is',
        value: s.zoom < 0.05 ? `${sure(2 * box().wide, 0.05)} wide` : `${power(2 * box().wide * unit(), 2)} wide`, // prettier-ignore
        hint: 'In units of λ',
      });
      const [l, g] = s.theory as unknown as Vec2;
      const end = fate(model, [l, g]);
      list.push({ name: 'The golden theory', value: end.text, hint: end.hint });
      if (end.product !== undefined)
        list.push({
          name: 'Its Λ G, far away',
          value: power(end.product, 2),
          hint: 'The cosmological constant in natural units: for us it is 2.9 · 10⁻¹²²',
        });
      const ours = turning(model);
      list.push({
        name: 'Ours turns at',
        value: ours ? `${sure(1e6 * ours.length, 0.05)} µm` : 'no scale',
        hint: ours
          ? 'The length 1/k at which the line of our universe is nearest to no gravity. The number depends on the cutoff'
          : 'With this matter Λ only grows',
      });
      return list;
    },
    figure: () => strength(model, s.theory as unknown as Vec2),
    words: () =>
      `Silk whose threads are theories of gravity: blue where its strength stays as in classical physics, gold where it changes as at the fixed point${fixed ? `, a pearl at g = ${fixed.at[1].toFixed(2)} and λ = ${fixed.at[0].toFixed(2)}` : ', of which there is none here'}. A red thread is our universe, and a golden one the theory that was touched. The picture is ${(2 * box().wide * unit()).toExponential(1)} wide.`,
    dispose() {
      u.noise.value.dispose();
      for (const x of [pass, jewels, letters]) x.dispose();
    },
  };
}

/** What becomes of a theory at large scales, and its cosmological constant in natural units, if it has one there. */
export function fate(model: Model, at: Vec2): { text: string; hint: string; product?: number } {
  if (at[1] <= 0) return { text: 'has no gravity', hint: 'Without strength it stays without' };
  const down = track(model, at, -400, 1, ([l, g]) => g > 1e-9 || Math.abs(l) > 1e-3 * g);
  const [, l, g] = down.at(-1)!;
  // Where quantum effects are small, and l is still small too, both parts of the law can be told apart.
  const calm = down.find((p) => p[2] < 1e-4 && Math.abs(p[1]) < 1e-2);
  const product = calm ? classical(model, [calm[1], calm[2]]) : undefined;
  if (l > 0.3 || (product ?? 0) > 0)
    return {
      text: 'ends with Λ > 0',
      hint: 'As λ grows to ½ the approximation breaks down, before the largest scales are reached',
      product,
    };
  if (l < 0 && g < 0.5)
    return { text: 'ends with Λ < 0', hint: 'At large scales it is classical gravity in anti-de Sitter space', product }; // prettier-ignore
  return { text: 'ends where the flow breaks down', hint: 'It does not become classical gravity' };
}

/** Newton's constant of a theory by the scale, both by powers of ten, in units of what it is far away. */
function strength(model: Model, at: Vec2): Figure {
  const [wide, high] = [220, 118];
  const title = 'The strength of gravity G in the golden theory, by powers of ten: on the left at large scales, on the right at small ones'; // prettier-ignore
  const all = at[1] > 0 ? [...track(model, at, 9).slice(1).reverse(), ...track(model, at, -9)] : [];
  // G = g/k². The scale at which quantum effects begin is where g = 1/2 of its value at the fixed point.
  const points = all.map(([t, , g]) => [t / Math.LN10, (Math.log(g) - 2 * t) / Math.LN10] as const);
  const far = points.reduce((most, p) => Math.max(most, p[1]), points.length ? -Infinity : 0);
  const [x, y] = [(t: number) => 110 + 25 * t, (v: number) => 92 + 9.5 * (v - far)];
  const here = [x(0), y(Math.log10(at[1] || 1))] as const;
  return {
    title,
    box: [wide, high],
    lines: [
      { points: [[10, y(far)], [210, y(far)]], colour: '#8a94a8', faint: true }, // prettier-ignore
      { points: points.map(([t, v]) => [x(t), y(v)] as const).filter(([a, b]) => a > 8 && a < 212 && b > 6), colour: '#e9c46a' }, // prettier-ignore
      ...(points.length
        ? [{
            points: Array.from({ length: 12 }, (_, i) => [here[0] + 3 * Math.cos((i * Math.PI) / 6), here[1] + 3 * Math.sin((i * Math.PI) / 6)] as const),
            colour: '#e9c46a', fill: '#e9c46a', closed: true,
          }]
        : []), // prettier-ignore
    ],
  };
}
