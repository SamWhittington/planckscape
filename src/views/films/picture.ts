import { Scene, Vector2, Vector3, Vector4 } from 'three';
import { sure } from '../../app/format';
import type { Store } from '../../app/store';
import type { Fact, Point, StateOf, ViewPicture } from '../../app/view';
import { Eye } from '../../gpu/eye';
import { Pass } from '../../gpu/pass';
import type { Stage } from '../../gpu/stage';
import type { Vec2 } from '../../kernel/types';
import { soapUniforms } from '../../look/soap';
import { remote } from '../../worker/remote';
import { fromStroke, outside, regionOf, SPOKES, STEP, tamed, within, type Region } from './curve';
import type { Drawn, Films } from './film';
import { Layer } from './layer';
import tableShader from './table.glsl';
import type { controls } from './view';
import type { Work } from './worker';

type S = StateOf<typeof controls>;
/** Seconds in which one film gives way to another. */
const SNAP = 0.35;
/** How long the hand must rest before the films are found from nothing and in full (ms). */
const PAUSE = 180;
/** As surely as |k| is known, threads prove a film the least up to here. */
export const SURE = 0.97;

/** What is certain if no number is. */
const certain = (least: number, most: number): string => {
  const [low, high] = [least, most].map((x) => x.toFixed(1));
  if (least < 0.05) return most < Infinity ? `at most ${high} L²/4G` : 'not known';
  return `${most < Infinity ? `${low} to ${high}` : `at least ${low}`} L²/4G`;
};

export default function picture(stage: Stage, store: Store<S>): ViewPicture<S> {
  const eye = new Eye(0.3, new Vector3(0, 0, 0.35));
  const table = new Pass(tableShader, {
    ...eye.uniforms,
    lens: { value: new Vector3() },
    middles: { value: new Vector4() },
    knots: { value: Array.from({ length: 2 * SPOKES }, () => new Vector4()) },
    regions: { value: 1 },
  });
  const clock = { value: 0 };
  const soap = { ...soapUniforms(), facing: { value: new Vector2() } };
  const scene = new Scene();
  /** One kind of film: in front the last that were found, and those before them, which fade. */
  const kind = () => [0, 1, 2].map(() => new Layer(scene, clock, soap, stage.software ? 1 : 2));
  const [apart, joined] = [kind(), kind()];
  const layers = () => [...apart, ...joined];
  const work = remote<Work>(
    new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
  );
  let s = store.get();
  let regions: Region[] = [];
  let found: Films | null = null;
  let rough = false;
  let timer = 0;
  /** Whether the films have still to be taken to their places. */
  let stale = false;
  /** 0 while each region has its own film, 1 while one joins both, and where this is going. */
  let mix = 0;
  let goal = 0;
  let pen = false;
  /** The share of the way that the second region has gone, while a button moves it. */
  let going = -1;
  let own = false;

  const F = (list: readonly Drawn[]) => list.reduce((sum, f) => sum + f.F, 0);
  const wins = () => found?.joined && found.joined.F > F(found.apart);
  const show = () => {
    const other = s.other ? 0.16 : 0;
    // Slowly at first and in the end.
    const now = mix * mix * (3 - 2 * mix);
    for (const [k, part] of [
      [apart, 1 - now],
      [joined, now],
    ] as const)
      // prettier-ignore
      for (const layer of k) layer.show(other + (1 - other) * part, s.threads ? part ** 2 : 0);
  };
  /** What was found for these regions: a little further on, or anew, and then the old films fade. */
  const put = (k: Layer[], list: readonly Drawn[], same: boolean, at: Region[]) => {
    const [front] = k;
    if (!list.length) front.goal = 0;
    else if (same && front.goal) front.glide(list, at, regions);
    else {
      // In place of those of which least is still seen.
      front.goal = 0;
      const next = k.reduce((a, b) => (b.seen < a.seen ? b : a));
      k.splice(k.indexOf(next), 1);
      k.unshift(next);
      next.lay(list, at);
      // With nothing before them they are there at once.
      next.seen = found ? 0 : 1;
      next.goal = 1;
    }
  };
  const ask = (moving: boolean) => {
    rough = moving;
    clearTimeout(timer);
    const at = regions;
    void work.ask('films', s.first, s.two ? s.second : [], !moving).then((answer) => {
      // One region has become two, or two one: this was for what was before.
      if (at.length === regions.length) {
        put(apart, answer.apart, answer.same.apart, at);
        put(joined, answer.joined ? [answer.joined] : [], answer.same.joined, at);
        const begun = found === null;
        found = answer;
        goal = wins() ? 1 : 0;
        if (begun) mix = goal;
        stale = true;
        show();
        stage.invalidate();
      }
      if (rough && !work.busy) timer = window.setTimeout(() => ask(false), PAUSE);
    });
  };
  const settling = () => mix !== goal || layers().some((l) => l.moving || l.seen !== l.goal);
  const pose = () => {
    stale = false;
    for (const layer of layers()) if (layer.seen > 0 || layer.goal > 0) layer.pose(regions);
  };

  /** A place on the table under the hand. */
  const onTable = (p: Point): Vec2 | null => {
    if (eye.ray(p).z > -0.02) return null;
    const { x, y } = eye.onto(p, [0, 0, 0], new Vector3(0, 0, 1));
    return [x, y];
  };
  const keep = (which: 'first' | 'second', list: readonly number[]) =>
    store.set({ [which]: list.map((x) => Math.round(1e4 * x) / 1e4) });
  const lists = () =>
    s.two ? ([['first', s.first], ['second', s.second]] as const) : ([['first', s.first]] as const); // prettier-ignore

  /** Draws a region: a new second one, or in place of that which is nearer. */
  const stroke = (from: Vec2) => {
    const line = [from];
    let which: 'first' | 'second' = 'second';
    return (to: Point) => {
      const p = onTable(to);
      if (!p || Math.hypot(p[0] - line.at(-1)![0], p[1] - line.at(-1)![1]) < 0.02) return;
      line.push(p);
      const next = fromStroke(line);
      if (!next) return;
      if (line.length < 14 && s.two)
        which = near(s.first, next) < near(s.second, next) ? 'first' : 'second';
      if (!s.two) store.set({ two: true });
      keep(which, next);
    };
  };
  const near = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  return {
    look: { curve: 'paint', exposure: 1.15, halo: 0.09 },
    get urged() {
      return settling() || going >= 0;
    },
    get busy() {
      return work.busy || rough;
    },
    set(state, changed) {
      s = state;
      if (!own && [...changed].some((k) => k !== 'camera')) going = -1;
      eye.turn(s.camera);
      soap.facing.value.set(-Math.cos(s.camera[0]), -Math.sin(s.camera[0]));
      if (['first', 'second', 'two'].some((k) => changed.has(k as keyof S))) {
        const before = regions.length;
        regions = lists().map(([, list]) => regionOf(list));
        // Films over one region know nothing of a second.
        if (before !== regions.length) for (const l of layers()) l.goal = l.seen = 0;
        stale = true;
        table.uniforms.regions.value = regions.length;
        regions.forEach(({ knots: [r, bend] }, k) =>
          r.forEach((x, i) => table.uniforms.knots.value[k * SPOKES + i].set(x, bend[i], 0, 0)),
        );
        const [a, b = a] = regions;
        table.uniforms.middles.value.set(...a.middle, ...b.middle);
        ask(found !== null);
      }
      show();
    },
    step(dt) {
      // Also while a film gives way to another, a picture that is paused keeps its colours.
      if (stage.playing) clock.value += dt;
      if (going >= 0 && s.two) {
        going = Math.min(1, going + dt / 9);
        const [x, y] = [s.second[0] - s.first[0], s.second[1] - s.first[1]];
        const long = Math.hypot(x, y) || 1;
        const reach = regionOf(s.first).mean + regionOf(s.second).mean;
        // Away, near, and away again.
        const far = reach * (1.06 + 0.34 * (0.5 + 0.5 * Math.cos(4 * Math.PI * going)));
        own = true;
        keep('second', [s.first[0] + (far * x) / long, s.first[1] + (far * y) / long, ...s.second.slice(2)]); // prettier-ignore
        own = false;
        if (going === 1) going = -1;
      }
      if (settling()) {
        const to = (x: number, goal: number) => x + Math.sign(goal - x) * Math.min(Math.abs(goal - x), dt / SNAP); // prettier-ignore
        mix = to(mix, goal);
        for (const layer of layers()) {
          layer.seen = to(layer.seen, layer.goal);
          if (layer.moving) stale = true;
          layer.step(dt);
        }
        show();
        return true;
      }
      return stage.playing || going >= 0;
    },
    draw(frame) {
      if (stage.resting && settling()) {
        mix = goal;
        for (const layer of layers()) layer.stop();
        show();
        stale = true;
      }
      if (stale) pose();
      table.uniforms.lens.value = frame.lens;
      table.draw(stage.renderer, frame.target);
      for (const layer of layers()) layer.pixel = frame.lens.z * eye.wide;
      stage.renderer.setRenderTarget(frame.target);
      stage.renderer.render(scene, eye.camera(frame));
    },
    act: {
      draw: () => void (pen = !pen),
      approach() {
        if (!s.two || within(s.first, s.second))
          store.set({ two: true, first: disc(-0.75, 0, 0.7), second: disc(0.75, 0, 0.7) });
        going = 0;
      },
    },
    grab(at) {
      const p = onTable(at);
      if (!p) return undefined;
      if (pen) {
        pen = false;
        return stroke(p);
      }
      const off = lists().map(([name, list]) => ({ name, list, d: outside(regionOf(list), p) }));
      // The rim that is nearest, or the smallest region under the hand.
      const edge = off.reduce((a, b) => (Math.abs(b.d) < Math.abs(a.d) ? b : a));
      if (Math.abs(edge.d) < 0.06) {
        const { name, list } = edge;
        const [x, y] = [p[0] - list[0], p[1] - list[1]];
        const k = Math.round(Math.atan2(y, x) / STEP + SPOKES) % SPOKES;
        // The hand may have taken it a little beside the rim.
        const more = list[k + 2] - Math.hypot(x, y);
        return (to) => {
          const q = onTable(to);
          if (!q) return;
          const r = Math.hypot(q[0] - list[0], q[1] - list[1]) + more;
          keep(name, tamed(list.map((x, i) => (i === k + 2 ? r : x)), k)); // prettier-ignore
        };
      }
      const held = off.filter((x) => x.d < 0).sort((a, b) => regionOf(a.list).mean - regionOf(b.list).mean)[0]; // prettier-ignore
      if (!held) return undefined;
      return (to) => {
        const q = onTable(to);
        if (q) keep(held.name, [held.list[0] + q[0] - p[0], held.list[1] + q[1] - p[1], ...held.list.slice(2)]); // prettier-ignore
      };
    },
    facts() {
      if (!found) return [];
      if (found.apart.length < lists().length)
        return [{ name: 'The film', value: 'was not found for this shape' }];
      const two = found.apart.length > 1;
      const sum = F(found.apart);
      const other = found.joined?.F;
      const joins = Boolean(wins());
      const best = joins ? [found.joined!] : found.apart;
      const most = Math.max(...best.map((f) => f.most));
      const off = (list: readonly Drawn[]) => list.reduce((x, f) => x + f.error, 0);
      const [offApart, offJoined] = [off(found.apart), found.joined?.error ?? 0];
      /** A joined film exists for certain, and was not found. */
      const missed = Boolean(found.open?.[0]);
      const facts: Fact[] = [
        {
          name: 'The film',
          value: pen ? 'draw on the table' : !two ? 'one' : joins ? 'joins both rims' : missed ? 'joins both rims, but was not found' : `one for each${found.open ? ', if none was missed' : ''}`, // prettier-ignore
          hint: 'The one with the least area; the other kind is drawn faintly',
        },
        {
          name: 'Finite part F of its area',
          value: joins
            ? sure(other!, offJoined)
            : `${missed ? 'more than ' : ''}${sure(sum, offApart)}`,
          hint: 'Area = length of the rims by the cutoff − F, in units of the radius of curvature squared. A disc has 2π, every other region more',
        },
      ];
      if (two)
        facts.push(
          {
            name: 'Of the other kind',
            value: joins
              ? sure(sum, offApart)
              : other === undefined
                ? 'none was found'
                : sure(other, offJoined),
            hint: 'The film with the greater F has the lesser area',
          },
          {
            name: 'Mutual information',
            value: joins
              ? `${sure(other! - sum, offJoined + offApart)} L²/4G`
              : found.open
                ? certain(...found.open)
                : '0',
            hint: found.open
              ? 'A film that joins them may have been missed. Discs within both regions and round them, whose films are known exactly, leave this much open'
              : 'What the two regions know of one another, to leading order; for a ring, its hole and what lies outside',
          },
        );
      facts.push({
        name: 'Threads',
        value: most < SURE ? (two ? 'prove each alone the least' : 'prove it the least') : 'crowd, and prove nothing', // prettier-ignore
        hint: `The greatest curvature of the film is ${sure(most, 0.02)}; up to 1 no two threads come closer than they may`,
      });
      return facts;
    },
    words: () =>
      `A dark table with ${s.two ? 'two regions' : 'one region'} outlined in gold; ${wins() ? 'one film of soap joins both outlines like a bridge' : 'a dome of soap film stands on each'}${s.threads ? ', crossed by golden threads in half circles' : ''}.`,
    dispose() {
      clearTimeout(timer);
      work.dispose();
      for (const x of [table, soap.newton.value, soap.swirl.value, ...layers()]) x.dispose();
    },
  };
}

const disc = (x: number, y: number, r: number) => [x, y, ...new Array<number>(SPOKES).fill(r)];
