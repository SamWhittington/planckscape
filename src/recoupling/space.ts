/** The space of all shapes with four given areas, as a whole: its latitudes and longitudes, and its height. */
import type { Vec2, Vec3, Vec4 } from '../kernel/types';
import type { Four } from './node';
import { along, range } from './shapes';

/** An arc x as the square of its chord, in a sphere of circumference r; and back. */
export const chord = (x: number, r: number): number =>
  r === Infinity ? x * x : ((r / Math.PI) * Math.sin((Math.PI * x) / r)) ** 2;
export const arc = (X: number, r: number): number =>
  r === Infinity
    ? Math.sqrt(X)
    : (r / Math.PI) * Math.asin(Math.min(1, (Math.PI * Math.sqrt(X)) / r));

/** A matrix of two rows, and its product with (x, y). */
export type Square = [number, number, number, number];
export const times = ([a, b, c, d]: Square, x: number, y: number): Vec2 => [
  a * x + b * y,
  c * x + d * y,
];
/** From (P, S) to the floor and back; `middle` is what lies at its origin. */
export interface Plan {
  toFloor: Square;
  toShape: Square;
  middle: Vec2;
}

export class Shapes {
  /** The areas as squared chords, and the curvature that `shapes.ts` asks for. */
  readonly squares: Vec4;
  readonly e: number;
  /** The least and greatest length of A1 + A2. */
  readonly ends: readonly [number, number];

  constructor(
    readonly areas: Four,
    readonly r = Infinity,
  ) {
    this.squares = areas.map((a) => chord(a, r)) as unknown as Vec4;
    this.e = r === Infinity ? 0 : ((2 * Math.PI) / r) ** 2;
    const [low, high] = range(this.squares, this.e);
    // Where A1 and A2 can cancel, the last shape of all is a point of the egg like a cone's.
    this.ends = [Math.max(arc(Math.max(0, low), r), 1e-4), arc(high, r)];
  }

  /** The circle of all shapes with this P: the middle and half the width in S, and the greatest height. */
  circle(P: number): Vec3 {
    const [c, b, a] = along([P, 0], [0, 1], this.squares, this.e);
    const middle = -b / (2 * a);
    const top = Math.max(0, c + (b * middle) / 2);
    return [middle, Math.sqrt(top / -a), Math.sqrt(top)];
  }

  /** The place (P, S, q) of the shape with |A1 + A2| = p, turned by the angle about it. */
  place(p: number, turn: number): Vec3 {
    const P = chord(p, this.r);
    const [middle, half, top] = this.circle(P);
    return [P, middle - half * Math.cos(turn), top * Math.sin(turn)];
  }

  /** The length and the angle that belong to a place. */
  read([P, S, q]: Vec3): [number, number] {
    const [middle, half, top] = this.circle(P);
    return [arc(P, this.r), Math.atan2(q / (top || 1), (middle - S) / (half || 1))];
  }

  /** Places (P, S) of flat tetrahedra, all round the shadow of the surface. */
  shore(n: number): Vec2[] {
    return Array.from({ length: n + 1 }, (_, i): Vec2[] => {
      const P = chord(this.ends[0] + ((this.ends[1] - this.ends[0]) * i) / n, this.r);
      const [middle, half] = this.circle(P);
      return [
        [P, middle - half],
        [P, middle + half],
      ];
    }).flat();
  }

  /**
   * A plan of the shadow in a circle of this radius about the origin. The three ways to pair four
   * faces have equal rights: on the floor their axes are 120 degrees apart.
   */
  plan(radius: number): Plan {
    const [a, b] = [0.3, 0.3 + Math.PI / 3];
    const axes: Square = [Math.cos(a), Math.cos(b), Math.sin(a), Math.sin(b)];
    const shore = this.shore(96).map(([P, S]) => times(axes, P, S));
    // Close to the smallest circle: its middle is drawn towards the farthest place, less and less.
    let [x, y] = shore[0];
    const away = ([u, v]: Vec2) => Math.hypot(u - x, v - y);
    const farthest = () => shore.reduce((p, q) => (away(q) > away(p) ? q : p));
    for (let i = 1; i < 400; i++) {
      const [u, v] = farthest();
      [x, y] = [x + (u - x) / (i + 1), y + (v - y) / (i + 1)];
    }
    const scale = radius / away(farthest());
    const toFloor = axes.map((v) => v * scale) as Square;
    const [p, q, r, t] = toFloor.map(
      (v) => v / (toFloor[0] * toFloor[3] - toFloor[1] * toFloor[2]),
    );
    const toShape: Square = [t, -q, -r, p];
    return { toFloor, toShape, middle: times(toShape, x * scale, y * scale) };
  }

  /** The area of the surface in units of 2 pi: for each P the integral over S is that of an arcsine. */
  get quanta(): number {
    const [low, high] = this.ends;
    const n = 2000;
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const p = low + ((high - low) * (i + 0.5)) / n;
      const [, half, top] = this.circle(p * p);
      sum += (p * half * (high - low)) / top / n / 2;
    }
    return sum;
  }

  /** The greatest height of all. */
  get top(): number {
    let best = 0;
    for (let i = 1; i < 200; i++) {
      const p = this.ends[0] + ((this.ends[1] - this.ends[0]) * i) / 200;
      best = Math.max(best, this.circle(chord(p, this.r))[2]);
    }
    return best;
  }
}
