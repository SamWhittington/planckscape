/**
 * Lanterns: small lights that hang in space and are let go one after another, for in an empty sky nothing tells how one
 * moves. Each is a line in the diagram, made here; lanterns.ts finds where it is seen.
 */
import { Axis } from '../../causal/axis';
import { Cosmos } from '../../causal/cosmos';
import { Falling } from '../../causal/falling';
import { Star } from '../../causal/star';
import type { Space, Traveller } from '../../causal/space';
import { Still, type Tile, type Walker } from '../../causal/still';
import type { Vec2, Vec3 } from '../../kernel/types';
import { chance } from '../../maths/random';

/** Lanterns in each part of space where one can hang. */
const MANY = 30;
/** A line has at most so many places, each at most so far from the last in the diagram. */
const LONG = 400;
const STEP = 0.03;

/** So many numbers tell of a place on a line. */
export const WIDE = 5;
/** The direction from the centre in which a lantern hangs and falls, and its line, place by place: T, X, its energy, its rate and its own time. */
export interface Lantern {
  id: number;
  n: Vec3;
  line: Float64Array;
}

let count = 0;
const away = ([a, b]: Vec2, [c, d]: Vec2) => Math.hypot(a - c, b - d);
const anywhere = (random: () => number): Vec3 => {
  const [z, turn] = [2 * random() - 1, 2 * Math.PI * random()];
  const s = Math.sqrt(1 - z * z);
  return [s * Math.cos(turn), s * Math.sin(turn), z];
};

/** The line of somebody from now on, held by an engine until their clock shows `held`, and then let go. */
function fall<T extends Traveller>(space: Space<T>, m: T, held: number, size: number, since = 0): number[] {
  let at = space.at(m);
  const line = [at[1], at[0], m.E, m.p, since];
  for (let h = 0.1 * size, n = 0; n < 4 * LONG && line.length < WIDE * LONG && !m.end && Math.abs(m.E) < 40; n++) {
    const hangs = m.clock < held;
    const next = { ...m };
    space.go(next, hangs ? Math.min(h, held - m.clock + 1e-9) : h, hangs ? space.hover : undefined);
    const now = space.at(next);
    if (away(at, now) > STEP && h > 1e-14 * size) {
      h /= 2.5;
      continue;
    }
    if (away(at, now) < STEP / 3) h = Math.min(1.6 * h, 3 * size);
    [m, at] = [next, now];
    if (!m.end && at[1] > line[line.length - WIDE]) line.push(at[1], at[0], m.E, m.p, since + m.clock);
  }
  return line;
} // prettier-ignore

/** The flow of a space that grows, in which some go that are lit here and there, always as many in a room of the same size. */
function* flow(space: Still): Generator<Lantern> {
  const rate = Math.sqrt(space.plan.growth);
  const random = chance(11).uniform;
  for (let i = 0; i < 50 * MANY; i++) {
    // Where they are lit, from whoever goes with the flow at a third of the way to the horizon.
    const lit = (-3.2 + 9 * random()) / rate;
    const d = (0.75 * Math.sqrt(random())) / rate;
    const way = anywhere(random);
    const grown = Math.exp(-rate * lit);
    const x: Vec3 = [0.3 / rate + way[0] * d * grown, way[1] * d * grown, way[2] * d * grown];
    const far = Math.hypot(...x);
    const line: number[] = [];
    for (let k = 0; k < 31; k++) {
      const t = lit + (0.11 * k) / rate;
      const early = Math.exp(-rate * t) / rate;
      const r = far / early / rate;
      const u = -Math.log(rate * (early + far)) / rate;
      if (Math.abs(r * rate - 1) < 1e-3) continue;
      const F = space.F(r);
      const m = r * rate < 1 ? space.load([0, 0, r, u + F, 1, rate * r, 1, 0, 0, 0, 0, 0]) : space.load([0, 1, r, -F - u, 1, rate * r, 1, 0, 0, 0, 0, 0]);
      const [X, T] = space.at(m);
      if (!line.length || T > line[line.length - WIDE]) line.push(T, X, m.E, m.p, t);
    }
    yield { id: count++, n: [x[0] / far, x[1] / far, x[2] / far], line: new Float64Array(line) };
  }
} // prettier-ignore

/** Those of one part of a space that does not change, one after another. */
function* hang(space: Still, { a, b, j }: Tile): Generator<Lantern> {
  const { size, inner, outer, reach, law } = space.plan;
  const [low, high] = space.limits(j);
  const open = high > 1e3 * size;
  const through = low < -1e3 * size;
  // They hang neither too close to a horizon nor too far to be seen; through a throat on both sides of it.
  const least = through ? -12 * size : low ? 1.25 * low : (inner === 'centre' ? 0.5 : open ? 0.9 : 0.3 * high);
  const most = open ? Math.min(reach / 4, 13 * size) : Math.max(1.3 * low, 0.85 * high);
  // Without a centre that pulls all are let go at the same moment: then one sees how they keep together.
  const rests = outer === 'flat' && !law[0];
  const once = !law[0];
  const random = chance(1000 * (a + 50) + b).uniform;
  for (let i = space.horizons.length && law[0] ? MANY : 4 * MANY; i > 0; i--) {
    const share = random();
    const r = through || once ? least + (most - least) * share : least * (most / least) ** share;
    const n = anywhere(random);
    const free = rests ? Infinity : once ? 0 : (random() - 0.35) * 70 * size;
    const line: number[] = [];
    // Who hangs has the energy √f, and so much of their own time for each unit of time.
    const held = (t: number) => space.load([a, b, r, t, 1, 0, ...n, 0, 0, 0]);
    // As long as it hangs its line is known.
    for (let k = -60; k <= 60; k++) {
      const t = 1.2 * size * Math.sinh(k / 9);
      if (t >= free) break;
      const m = held(t);
      const [X, T] = space.at(m);
      if (!line.length || T > line[line.length - WIDE]) line.push(T, X, m.E, m.p, Math.abs(m.E) * t);
    }
    if (free < Infinity) line.push(...fall<Walker>(space, held(free), 0, size, Math.abs(held(free).E) * free));
    yield { id: count++, n, line: new Float64Array(line) };
  }
} // prettier-ignore

/** Those round something that falls in: they hang there before it comes. Every third is never let go. */
function* wait(space: Space): Generator<Lantern> {
  const random = chance(5).uniform;
  // A star leaves them room only where it has been.
  const wide = space instanceof Star ? 26 : 13;
  for (let i = 0; i < 4 * MANY; i++) {
    const n = anywhere(random);
    const line: number[] = [];
    if (!(space instanceof Falling)) {
      const begin = space.load([0, 0, 0.1, 4 + 12 * random(), 1, 0, ...n, 0, 0, 0]);
      yield { id: count++, n, line: new Float64Array(fall(space, begin, i % 3 ? random() * 14 : Infinity, 1)) };
      continue;
    }
    const r = 2.6 + wide * random();
    const free = i % 3 ? random() * 90 : Infinity;
    let [own, before] = [0, -400];
    const held = (v: number) => space.load([0, 0, r, v, 0, 0, ...n, 0, 0, 0]);
    for (let v = -400; v < Math.min(free, 150); v += 1.5 + Math.max(0, -40 - v) / 4) {
      const m = held(v);
      if (Math.abs(m.r - r) > 1e-9 || space.weight(m) === Infinity) continue;
      const [X, T] = space.at(m);
      if (!line.length || T > line[line.length - WIDE]) line.push(T, X, m.E, m.p, (own += Math.abs(m.E) * (v - before)));
      before = v;
    }
    if (free < 150) line.push(...fall(space, held(free), 0, 1, own + Math.abs(held(free).E) * (free - before)));
    yield { id: count++, n, line: new Float64Array(line) };
  }
} // prettier-ignore

/** While something moves no frame gives more time than this to lanterns that are still to be made (ms). */
const ROOM = 3;

export class Swarm {
  /** The lanterns of each part of a space, and what makes those that are missing. */
  private readonly parts = new Map<string, { made: Lantern[]; more: Generator<Lantern> | null }>();

  constructor(private readonly space: Space) {}

  /** The parts from which light may come, and then those to which one may soon go. */
  private *around(m: Traveller): Generator<[key: string, soon: boolean, make: () => Generator<Lantern>]> {
    const { space } = this;
    // The diagram of a rotating hole is that of its axis alone, and in our universe there are galaxies.
    if (space instanceof Axis || space instanceof Cosmos) return;
    if (!(space instanceof Still)) return yield ['', false, () => wait(space)];
    if (space.plan.inner === 'centre' && space.plan.outer === 'ages') return yield ['', false, () => flow(space)];
    const { a, b } = m as Walker;
    for (const [i, k] of [[0, 0], [1, 0], [0, 1], [1, 1], [2, 0], [0, 2], [2, 1], [1, 2], [2, 2], [-1, 0], [0, -1], [-1, -1]]) {
      const t = space.tile(a - i, b - k);
      // One can hang where r is a place.
      if (t && t.kind !== 'B' && t.kind !== 'W') yield [`${t.a},${t.b}`, i < 0 || k < 0, () => hang(space, t)];
    }
  } // prettier-ignore

  /** The lanterns whose light may reach somebody, and whether these are all: with `now` they are made at once. */
  near(m: Traveller, now: boolean): { lanterns: Lantern[]; whole: boolean } {
    const lanterns: Lantern[] = [];
    const end = performance.now() + (now ? Infinity : ROOM);
    let whole = true;
    for (const [key, soon, make] of this.around(m)) {
      if (now && soon) break;
      const part = this.parts.get(key) ?? { made: [], more: make() };
      this.parts.set(key, part);
      while (part.more && performance.now() < end) {
        const next = part.more.next();
        if (next.done) part.more = null;
        else part.made.push(next.value);
      }
      if (soon) continue;
      if (part.more) whole = false;
      lanterns.push(...part.made);
    }
    return { lanterns, whole };
  }
}
