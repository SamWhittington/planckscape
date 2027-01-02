/**
 * A spacetime made of spheres, and how one travels in it. All that a journey needs: where somebody is in the
 * Penrose diagram and in space, how they fall, and where the light comes from that they see. G = c = 1.
 *
 * In the diagram light runs at 45 degrees: X is to the right, T upwards, and U = (T − X)/2 and V = (T + X)/2
 * stay the same on light that goes outwards and inwards.
 */
import type { Vec2, Vec3 } from '../kernel/types';
import { upright, type Motion } from './motion';

export type End = 'singularity' | 'star' | 'far' | 'late';
export interface Traveller extends Motion {
  /** The radius, or what stands for it. */
  r: number;
  /** Proper time since the beginning of the journey. */
  clock: number;
  end?: End;
}

/** Where light came from that arrives from some direction. */
export interface Ray {
  fate: 'unknown' | 'singularity' | 'sky' | 'star' | 'ring';
  /** Of which world it is the sky: 0 is ours. */
  world: number;
  /** The angle that it went round the centre. */
  angle: number;
  /** Its energy, which is its frequency far away, if it arrives with 1; and where it was sent, if that is another. */
  E: number;
  sent?: number;
  /** Light picked up on the way from what falls in. */
  glow?: number;
  /** By how much space has turned it round the axis. */
  twist?: number;
  /** Radii at which it passed the plane of the gas. */
  passes?: number[];
}
/**
 * Told of every place that a ray passes, from the eye back: the radius, the angle, and the place in the diagram; and its
 * energy and its rate dr/dλ there, in the terms of a traveller, where it arrives with the frequency 1.
 */
export type Trail = (radius: number, angle: number, at: Vec2, E: number, p: number) => void;

/** What a part of the diagram is, for its colour: the number of a world, or a region that is none. */
export type Tone = number | 'black' | 'white' | 'ages' | 'star' | 'light';
/** A part of the diagram: for each V the least and the greatest U in it. */
export interface Band {
  tone: Tone;
  rows: readonly Vec3[];
}
export interface Line {
  kind:
    'horizon' | 'edge' | 'infinity' | 'wall' | 'ages' | 'singularity' | 'centre' | 'grid' | 'star';
  points: readonly Vec2[];
}
export interface Word {
  text: string;
  at: Vec2;
  /** It is written only where the part that it names is at least so wide for it. */
  wide?: number;
  /** To which side of the place it stands. */
  side?: Vec2;
}
export interface Drawing {
  bands: Band[];
  lines: Line[];
  words: Word[];
  /** Left, right, bottom and top of it, or of the piece that repeats. */
  box: readonly [number, number, number, number];
  /** It goes on without end, and the picture goes with the traveller. */
  endless: boolean;
}

export const place = (U: number, V: number): Vec2 => [V - U, U + V];
/** Left, right, bottom and top of lines. */
export function frame(lines: readonly Line[]): Drawing['box'] {
  const box: [number, number, number, number] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const { points } of lines)
    for (const [x, y] of points) {
      box[0] = Math.min(box[0], x);
      box[1] = Math.max(box[1], x);
      box[2] = Math.min(box[2], y);
      box[3] = Math.max(box[3], y);
    }
  return box;
}
/** An engine: the acceleration that it gives, as the traveller measures it. */
export type Engine = (m: Traveller) => Vec3;

/** How many numbers hold a traveller: four for the place, two for the speed, and two directions. */
export const NUMBERS = 12;

export abstract class Space<T extends Traveller = Traveller> {
  /** Regions of a name of their own. */
  abstract where(m: T): string;
  abstract at(m: T): Vec2;
  /** Somebody at rest at a place of the diagram, as far as one can be at rest there. */
  abstract put(at: Vec2): T | null;
  /** Lets the time h pass, or less if the journey ends. */
  abstract go(m: T, h: number, engine?: Engine): void;
  /** The light that arrives at the angle psi from the direction outwards. */
  abstract look(m: T, psi: number, trail?: Trail): Ray;
  /** Straight ahead: towards the centre; where nothing marks it, always the same way. */
  ahead(m: T): Vec3 {
    return [-m.n[0], -m.n[1], -m.n[2]];
  }
  /** Changes the speed upwards by a rapidity: it makes the light that goes inwards e^chi times as quick to pass. */
  abstract boost(m: T, chi: number): void;
  /** Puts somebody on a circle, if there is one at their radius; tells whether. */
  circle(_m: T): boolean {
    return false;
  }
  /** What an engine must give to stay at this radius; nothing can where it is infinite. */
  abstract weight(m: T): number;
  /** The radius of the sphere on which somebody is. */
  abstract around(m: T): number;
  abstract draw(): Drawing;
  /** A traveller as numbers, and back: whatever the numbers are, the nearest that can be. */
  abstract save(m: T): number[];
  abstract load(list: readonly number[]): T;

  /** The engine of somebody who stays where they are: it also stops what is left of a movement up or down. */
  hover: Engine = (someone) => {
    const m = someone as T;
    const { E } = upright(m, this.around(m));
    const need = this.weight(m);
    if (!Number.isFinite(need)) return [0, 0, 0];
    const a = Math.sign(E || 1) * Math.min(HARD, Math.max(-HARD, this.heavy(m) * need - 2.5 * m.p));
    return [a * m.n[0], a * m.n[1], a * m.n[2]];
  };
  /** Whether that pull is inwards (1) or outwards (−1). */
  protected heavy(_m: T): number {
    return 1;
  }
}
/** No engine gives more than this. */
const HARD = 40;

/**
 * A circle at the radius s, where s' = ds/dr, in a space with this f and slope df/dr: the square of the speed on it, times
 * its Lorentz factor squared. No body can go round where it is not positive.
 */
export const circling = (f: number, slope: number, s: number, spread: number): number =>
  (0.5 * slope) / ((f * spread) / s - 0.5 * slope);

/** A monotone curve through points (x, y) that runs on to y = 0 and 1 at the ends, smooth in its slope. */
export class Stretch {
  private readonly slopes: number[];
  constructor(private readonly knots: readonly Vec2[]) {
    const d = knots.slice(1).map(([x, y], i) => (y - knots[i][1]) / (x - knots[i][0]));
    const inner = d.slice(1).map((b, i) => (2 * d[i] * b) / (d[i] + b));
    this.slopes = [d[0], ...inner, d[d.length - 1]];
  }
  at(x: number): number {
    const { knots, slopes } = this;
    const last = knots.length - 1;
    const tail = (far: number, slope: number, rest: number) =>
      rest * (1 - (2 / Math.PI) * Math.atan((far * slope * Math.PI) / (2 * rest)));
    if (x <= knots[0][0]) return tail(knots[0][0] - x, slopes[0], knots[0][1]);
    if (x >= knots[last][0]) return 1 - tail(x - knots[last][0], slopes[last], 1 - knots[last][1]);
    const i = knots.findIndex((k) => x < k[0]) - 1;
    const [[x0, y0], [x1, y1]] = [knots[i], knots[i + 1]];
    const h = x1 - x0;
    const t = (x - x0) / h;
    return (
      y0 * (2 * t ** 3 - 3 * t * t + 1) +
      y1 * (3 * t * t - 2 * t ** 3) +
      h * (slopes[i] * t * (1 - t) ** 2 + slopes[i + 1] * t * t * (t - 1))
    );
  }
  back = (y: number): number => inverse((x) => this.at(x), y, -1e5, 1e5);
}

/** Where a function that grows from `low` to `high` has the value y. */
export function inverse(
  f: (x: number) => number,
  y: number,
  low: number,
  high: number,
  steps = 70,
): number {
  for (let i = 0; i < steps; i++) {
    const middle = (low + high) / 2;
    if (f(middle) < y) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}
