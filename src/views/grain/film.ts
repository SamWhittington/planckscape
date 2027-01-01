import { apart, closed, later, solid, type Solid } from './kernel';

/** How long a grain is followed, and the step of the integration. */
export const LONG = 60;
const STEP = 0.025;
/** How far the twin is from the grain at the start. */
export const KICK = 1e-6;
/** Two grains that are this far apart no longer part at their own rate: they have parted. */
const PARTED = 0.03;

/** The same grain with each face turned by next to nothing. */
export function twinOf(s: Solid): Solid {
  const sizes = s.centres.map((_, i) => Math.hypot(...s.areas.slice(3 * i, 3 * i + 3)));
  const nudged = (by: number) => {
    const list = closed(s.areas.map((x, i) => x + by * Math.sin(7.1 * i + 1)), sizes); // prettier-ignore
    return (list && solid(list, s.heights)) ?? s;
  };
  const first = nudged(KICK);
  return nudged(KICK ** 2 / (apart(first.areas, s.areas) || KICK));
}
const edges = (s: Solid) =>
  new Set(s.beside.flatMap((list, i) => list.filter((j) => j > i).map((j) => 64 * i + j)));

/** A grain and its twin as time goes on: a step at a time, and every step is kept, so that one can go back. */
export class Film {
  private readonly own: Solid[];
  private readonly twin: Solid[];
  /** How far apart they are at each step, and how many edges have come and gone by then. */
  readonly gaps: number[];
  readonly flips = [0];
  /** It ends early if the grain becomes too flat to be built. */
  private over = false;

  constructor(start: Solid) {
    this.own = [start];
    this.twin = [twinOf(start)];
    this.gaps = [apart(start.areas, this.twin[0].areas)];
  }

  get start(): Solid {
    return this.own[0];
  }

  /** Goes on towards a time for at most so many ms. Whether it is there. */
  reach(time: number, ms: number): boolean {
    const until = performance.now() + ms;
    const wanted = Math.ceil(time / STEP - 1e-9);
    while (this.own.length <= wanted && !this.over) {
      const last = this.own.length - 1;
      const [a, b] = [later(this.own[last], STEP), later(this.twin[last], STEP)];
      if (!a || !b) this.over = true;
      else {
        const [before, now] = [edges(this.own[last]), edges(a)];
        this.flips.push(this.flips[last] + [...now].filter((e) => !before.has(e)).length);
        this.own.push(a);
        this.twin.push(b);
        this.gaps.push(apart(a.areas, b.areas));
      }
      if (performance.now() > until) break;
    }
    return this.over || this.own.length > wanted;
  }

  /** Both at a time, or at the last moment before it that is known. */
  at(time: number): { own: Solid; twin: Solid; time: number; step: number } {
    const step = Math.min(this.own.length - 1, Math.floor(time / STEP + 1e-9));
    const rest = Math.min(STEP, time - step * STEP);
    const [own, twin] = [this.own[step], this.twin[step]];
    if (rest < 1e-9) return { own, twin, step, time: step * STEP };
    return { own: later(own, rest) ?? own, twin: later(twin, rest) ?? twin, step, time: step * STEP + rest }; // prettier-ignore
  }

  /** The time in which their distance grows by the factor e, as far as they have not parted yet; 0 if it has hardly grown. */
  fold(step: number): number {
    const parted = this.gaps.findIndex((d) => d > PARTED);
    const last = parted < 0 ? step : Math.min(step, parted);
    const grown = this.gaps[last] / this.gaps[0];
    return grown > 20 ? (last * STEP) / Math.log(grown) : 0;
  }
  times = (step: number): number => step * STEP;
}
