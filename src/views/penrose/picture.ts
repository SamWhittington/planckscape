import type { Store } from '../../app/store';
import type { Fact, Figure, Point, ViewPicture } from '../../app/view';
import { Cosmos } from '../../causal/cosmos';
import { plus } from '../../causal/motion';
import type { End, Space, Traveller } from '../../causal/space';
import { Still } from '../../causal/still';
import { Wave } from '../../causal/wave';
import type { Frame, Stage } from '../../gpu/stage';
import type { Vec2 } from '../../kernel/types';
import { ARROW, Chart, type Pane } from './chart';
import { plan } from './plan';
import { paceOf, spaceOf, type S } from './spaces';
import { gazeOf, Window } from './window';

/** A push of the engine changes the speed by this rapidity. */
const KICK = 0.15;
/** The arrow of the speed comes no nearer to light than this, for the hand. */
const STEEP = 0.985;
/** Rays that are drawn in the diagram, from each side of the traveller. */
const RAYS = 4;
/** Whoever turns to the window moves it by so many radians for one unit of the picture. */
const TURN = 0.9;
const ENDS: Record<End, string> = {
  singularity: 'ends at the singularity',
  star: 'ends on the star',
  far: 'leaves what is shown',
  late: 'goes on beyond the map',
};

/** How the picture is divided: what is free of it for the window and for the diagram. An upright one has the window above. */
export function panes([x, y]: readonly [number, number], show: S['show']): { window: Pane | null; map: Pane | null } {
  const all: Pane = [-x, x, -y, y];
  if (show !== 'both') return { window: show === 'window' ? all : null, map: show === 'map' ? all : null };
  const cut = 0.12 * x;
  return x >= y
    ? { window: [-x, cut, -y, y], map: [cut, x, -y, y] }
    : { window: [-x, x, 0, y], map: [-x, x, -y, 0] };
} // prettier-ignore
/** The window goes on to the edges of the canvas, where there is no diagram. */
const whole = ([, right, low]: Pane, map: Pane | null): Pane => {
  if (!map) return [-FAR, FAR, -FAR, FAR];
  return map[0] >= right ? [-FAR, right, -FAR, FAR] : [-FAR, FAR, low, FAR];
};
const FAR = 99;

/** The direction in the diagram in which somebody goes, as a speed between −1 and 1. */
function slope(space: Space, m: Traveller): number {
  const [a, b] = [structuredClone(m), structuredClone(m)];
  const h = space instanceof Cosmos ? 1e-4 * m.clock : 1e-4;
  space.go(b, h);
  const [p, q] = [space.at(a), space.at(b)];
  const dt = q[1] - p[1];
  return dt > 0 ? Math.min(1, Math.max(-1, (q[0] - p[0]) / dt)) : 0;
}
const rapidity = (v: number) => Math.atanh(Math.min(0.999999, Math.max(-0.999999, v)));

export default function penrose(stage: Stage, store: Store<S>): ViewPicture<S> {
  const view = new Window(stage);
  const chart = new Chart(stage);
  let s = store.get();
  let space: Space;
  let m: Traveller;
  /** The numbers from which this journey began. */
  let begun: readonly number[] = s.flight;
  let past: Vec2[] = [];
  let [ahead, ticks]: [Vec2[], Vec2[]] = [[], []];
  /** How much time is left on the clock of somebody whose way ends, and how it ends. */
  let rest: { time: number; end: End } | null = null;
  let [own, held] = [false, false];
  let sketch: Figure | null = null;
  let stale = true;
  let split = panes([1.3, 1], s.show);
  const engine = () => (s.engine === 'hover' ? space.hover : undefined);

  /** Follows the way on from here, if nobody interferes, with a mark for each tick of the clock. */
  const foresee = () => {
    [ahead, ticks, rest] = [[], [], null];
    if (m.end) return;
    const far = structuredClone(m);
    const unit = space instanceof Cosmos ? 0.06 * m.clock : space instanceof Still ? 0.1 * space.plan.size : 0.25;
    const times: { at: Vec2; clock: number }[] = [{ at: space.at(far), clock: far.clock }];
    for (let i = 0; i < 260 && !far.end; i++) {
      space.go(far, unit * (1 + 0.03 * i), engine());
      times.push({ at: space.at(far), clock: far.clock });
    }
    if (far.end) rest = { time: far.clock - m.clock, end: far.end };
    ahead = times.map((t) => t.at);
    // A tick of 1, 2 or 5 times a power of ten, so that there are some ten of them.
    const all = far.clock - m.clock;
    const rough = Math.min(all, 30 * (space instanceof Still ? space.plan.size : 1)) / 10;
    const ten = 10 ** Math.floor(Math.log10(rough));
    const tick = ten * ([1, 2, 5, 10].find((k) => k * ten >= rough) ?? 10);
    let next = m.clock + tick;
    times.forEach(({ at, clock }, i) => {
      for (; i && clock >= next && ticks.length < 40; next += tick) {
        const old = times[i - 1];
        const t = (next - old.clock) / (clock - old.clock);
        ticks.push([old.at[0] + t * (at[0] - old.at[0]), old.at[1] + t * (at[1] - old.at[1])]);
      }
    });
  }; // prettier-ignore

  const draw = () => {
    const rays = space instanceof Cosmos ? [] : Array.from({ length: 2 * RAYS }, (_, i) => {
      const line: Vec2[] = [];
      space.look(m, (Math.PI * (i + 0.5)) / (2 * RAYS), (_r, _angle, at) => line.push(at));
      return line;
    });
    const v = m.end ? 0 : slope(space, m);
    const way: Vec2 | undefined = m.end ? undefined : [v / Math.hypot(v, 1), 1 / Math.hypot(v, 1)];
    chart.show({ at: space.at(m), past, ahead, ticks, way, rays });
  }; // prettier-ignore

  /** Somebody new, or the same somewhere else. */
  const load = () => {
    m = space.load(s.flight);
    begun = s.flight;
    past = [space.at(m)];
    foresee();
  };
  const save = (next: Partial<S> = {}) => {
    own = true;
    store.set({ ...next, flight: space.save(m) });
    own = false;
  };
  /** The traveller, changed by something that is not time. */
  const change = (next: Partial<S> = {}) => {
    save(next);
    foresee();
    draw();
  };

  const onMap = (at: Point) =>
    split.map && at.x > split.map[0] && at.x < split.map[1] && at.y > split.map[2] && at.y < split.map[3]; // prettier-ignore

  return {
    look: { curve: 'light', halo: 0.05 },
    set(state, changed) {
      s = state;
      const next = spaceOf(s);
      const other = next !== space;
      if (other) {
        space = next;
        view.open(space);
        chart.open(space);
      }
      if (other || (changed.has('flight') && !own)) load();
      else if (changed.has('engine')) foresee();
      if (changed.has('show')) stage.invalidate();
      view.set(m, s);
      draw();
      stale = true;
    },
    step(dt) {
      const glides = chart.glide(dt);
      if (held || m.end) return glides;
      const time = dt * paceOf(s, m.clock);
      space.go(m, time, engine());
      view.clock += 1.4 * Math.min(time, 1);
      const at = space.at(m);
      const last = past.at(-1)!;
      if (Math.hypot(at[0] - last[0], at[1] - last[1]) > 0.004) past.push(at);
      if (past.length > 4000) past.splice(1, 1000);
      // What lay ahead has been passed.
      while (ticks.length && ticks[0][1] <= at[1]) ticks.shift();
      while (ahead.length > 1 && ahead[1][1] <= at[1]) ahead.shift();
      if (ahead.length) ahead[0] = at;
      if (rest) rest.time -= space instanceof Cosmos ? 0 : time;
      save();
      return !m.end || glides;
    },
    draw(frame: Frame) {
      const pixel = stage.place(1, 0).x - stage.place(0, 0).x;
      split = panes(frame.half, s.show);
      if (split.map) chart.fit(split.map, pixel);
      view.draw(
        frame,
        split.window ?? [0, 0, 0, 0],
        split.window ? whole(split.window, split.map) : [0, 0, 0, 0],
      );
      if (split.map) chart.draw(frame);
    },
    act: {
      kick() {
        const [, , way] = gazeOf(space, m, s.gaze);
        const h = 1e-3;
        space.go(m, h, () => plus([0, 0, 0], way, KICK / h));
        change({ engine: 'off' });
      },
      circle() {
        space.circle(m);
        change({ engine: 'off' });
      },
      back() {
        store.set({ gaze: [Math.atan2(Math.sin(s.gaze[0] + Math.PI), Math.cos(s.gaze[0] + Math.PI)), s.gaze[1], s.gaze[2]] });
      },
      again() {
        store.set({ flight: [...begun] });
        m = space.load(begun);
        past = [space.at(m)];
        change();
      },
    }, // prettier-ignore
    grab(from) {
      if (!onMap(from)) {
        if (!split.window) return undefined;
        const [yaw, pitch] = s.gaze;
        const k = TURN * s.gaze[2];
        return (near, to = near) =>
          store.set({ gaze: [yaw - (to.x - from.x) * k, pitch - (to.y - from.y) * k, s.gaze[2]] });
      }
      held = true;
      chart.hold();
      const pixel = stage.place(1, 0).x - stage.place(0, 0).x;
      const [x, y] = chart.seen(space.at(m));
      const v = slope(space, m);
      const long = (ARROW * pixel) / Math.hypot(v, 1);
      const begin = structuredClone(m);
      if (!m.end && Math.hypot(from.x - x - v * long, from.y - y - long) < 15 * pixel) {
        // The tip of the arrow: a speed.
        return (to) => {
          const [dx, dy] = [to.x - x, Math.max(to.y - y, 1e-3)];
          const wanted = Math.min(STEEP, Math.max(-STEEP, dx / dy));
          m = structuredClone(begin);
          space.boost(m, rapidity(wanted) - rapidity(v));
          change({ engine: 'off' });
        };
      }
      // The traveller comes to the hand, or as near to it as there is space and time.
      const start = space.at(m);
      return (to) => {
        const goal = chart.spot(to.x, to.y);
        const on = (t: number): Vec2 => [start[0] + t * (goal[0] - start[0]), start[1] + t * (goal[1] - start[1])];
        let found = space.put(goal);
        for (let [low, high, i] = [0, 1, 0]; !found && i < 9; i++) {
          const t = (low + high) / 2;
          if (space.put(on(t))) low = t;
          else high = t;
          if (i === 8) found = space.put(on(low));
        }
        if (!found) return;
        found.n = begin.n;
        m = found;
        past = [space.at(m)];
        change();
        begun = s.flight;
      };
    }, // prettier-ignore
    drop() {
      if (!held) return;
      held = false;
      chart.drop(stage.playing);
      stage.invalidate();
    },
    turn(right, up, factor) {
      const [yaw, pitch, wide] = s.gaze;
      store.set({ gaze: [yaw + right, pitch + up, wide * factor] });
    },
    facts() {
      return facts(s, space, m, rest);
    },
    figure() {
      if (stale && s.show !== 'map')
        sketch = plan(space, m, gazeOf(space, m, s.gaze)[2], s.gaze[2]);
      stale = false;
      return s.show === 'map' ? null : sketch;
    },
    words() {
      const where = space.where(m);
      const end = m.end ? ` The journey ${ENDS[m.end]}.` : '';
      return `${where}: the view from the window of a traveller, and beside it the Penrose diagram of the whole spacetime, with their place in it, the light that reaches them, and all that they can still reach.${end}`;
    },
    dispose() {
      view.dispose();
      chart.dispose();
    },
  };
}

/** The readings of a journey. */
function facts(s: S, space: Space, m: Traveller, rest: { time: number; end: End } | null): Fact[] {
  const list: Fact[] = [{ name: 'You are', value: space.where(m), hint: 'The part of the diagram' }];
  if (space instanceof Cosmos) {
    const { time, eta } = space.moment('time', m.clock);
    const { a } = space.moment('time', m.clock);
    const years = time < 0.01 ? `${Math.round(time * 1e6)} 000` : time < 1 ? `${Math.round(time * 1e3)} million` : `${time.toFixed(1)} billion`; // prettier-ignore
    return [
      ...list,
      { name: 'Years since the beginning', value: years },
      { name: 'Light comes from up to', value: `${(eta * a).toPrecision(3)} billion light years`, hint: 'As far away as those places are at this moment' },
      { name: 'Space was smaller by', value: `${(1 / a).toPrecision(3)} ×`, hint: 'Compared with today' },
    ]; // prettier-ignore
  }
  const unit = ['flat', 'growing', 'walled', 'throat', 'wave'].includes(s.space) ? '' : ' M';
  const number = (x: number) => `${Math.abs(x) < 100 ? x.toFixed(2) : x.toFixed(0)}${unit}`.replace('-', '−');
  const radius = space instanceof Still && !space.plan.throat ? m.r : space instanceof Still ? m.r : space.around(m);
  list.push({ name: 'Radius', value: number(radius), hint: 'From the size of the sphere round the centre on which you are' });
  list.push({ name: 'On your clock', value: number(m.clock), hint: 'Since you began, or were put down' });
  if (m.end) list.push({ name: 'Your journey', value: ENDS[m.end] });
  else if (rest?.end === 'singularity') list.push({ name: 'Left until the end', value: number(Math.max(0, rest.time)), hint: 'On your clock, if you do nothing' });
  if (s.engine === 'hover') {
    const a = space.weight(m);
    list.push({ name: 'The engine pushes with', value: Number.isFinite(a) ? `${a.toPrecision(2)}${unit && ' / M'}` : 'nothing can hold you', hint: 'What you would feel as your weight' });
  }
  if (space instanceof Wave) {
    const seen = !space.hole ? 'no black hole' : space.horizon > space.knot.at ? 'a hole that does not hide it' : 'hidden by a hole';
    list.push({ name: 'The greatest curvature', value: seen, hint: 'Whether light from it reaches the sky' });
  }
  return list;
} // prettier-ignore
