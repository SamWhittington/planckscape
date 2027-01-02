/**
 * A ball of dust without pressure that falls from rest at infinity (Oppenheimer and Snyder 1939), with the mass 1. Inside,
 * space is flat and shrinks as a whole. In y = √(R/2), where R is the radius of its surface, all is closed: the surface
 * passes at v = −4 (y³/3 − y²/2 + y − ln(1 + y)), and light needs one unit of y from the surface to the centre.
 */
import type { Vec2, Vec3, Vec4 } from '../kernel/types';
import { Falling, type Faller } from './falling';
import { inverse, place, type Drawing } from './space';

/** The time v at which the surface passes. */
export const passing = (y: number): number => -4 * (y ** 3 / 3 - (y * y) / 2 + y - Math.log1p(y));
/** The tortoise coordinate. */
const tortoise = (r: number) => r + 2 * Math.log(Math.max(Math.abs(r / 2 - 1), 1e-300));

export class Star extends Falling {
  constructor() {
    super({
      mass: () => 1,
      gain: () => 0,
      turns: [],
      last: 260,
      knots: () => [[-30, 0.1], [passing(2), 0.25], [0, 0.4], [12, 0.53], [45, 0.72], [100, 0.86]],
    }); // prettier-ignore
  }
  /** The last light that escapes leaves the centre when the surface has y = 2. */
  protected override prepare(): void {
    this.hides = true;
    this.horizon = passing(2);
  }
  protected override get flat(): boolean {
    return false;
  }
  /** The radius of the surface. */
  override surface(v: number): number {
    return v >= 0 ? 0 : 2 * inverse((y) => -passing(y), -v, 0, 60) ** 2;
  }
  protected override inside = (v: number, r: number): boolean =>
    v < passing(Math.sqrt(Math.max(r, 0) / 2));

  /** Light that goes out keeps v − 2r*; so it left the surface at some y, and the centre one unit before. */
  protected override labels(v: number, r: number): Vec2 {
    const u = v - 2 * tortoise(r);
    const left = (y: number) => passing(y) - 2 * tortoise(2 * y * y);
    const outside = r > 2;
    const y = outside
      ? inverse((y) => -left(y), -u, 1 + 1e-14, 60, 60)
      : inverse(left, u, 0, 1 - 1e-14, 60);
    return [this.stretch.at(passing(y + 1)), this.stretch.at(v)];
  }

  /** The surface between two places of a ray, and the frequency there for dust that falls with it. */
  protected override meets(from: Vec4, to: Vec4): { share: number; E: number } | null {
    if (!this.inside(to[1], to[0])) return null;
    let [low, high] = [0, 1];
    const on = (i: 0 | 1 | 2 | 3, t: number) => from[i] + t * (to[i] - from[i]);
    for (let n = 0; n < 24; n++) {
      const t = (low + high) / 2;
      if (this.inside(on(1, t), on(0, t))) high = t;
      else low = t;
    }
    const fall = Math.sqrt(2 / on(0, high));
    return { share: low, E: to[3] / (1 + fall) + to[2] * fall };
  }

  override where = (m: Faller): string => (m.r < 2 ? 'Black hole' : 'Outside the star');

  override draw(): Drawing {
    const drawing = super.draw();
    const times = Array.from({ length: 141 }, (_, i) => 0.02 + 40 * (1 - i / 140) ** 3);
    const surface = times.map((y): Vec2 => this.labels(passing(y), 2 * y * y * (1 + 1e-9)));
    const V = this.stretch.at(passing(2.6));
    return {
      ...drawing,
      bands: [...drawing.bands, { tone: 'star', rows: surface.map(([U, V]): Vec3 => [V, U, V]) }],
      lines: [...drawing.lines, { kind: 'star', points: surface.map(([U, V]) => place(U, V)) }],
      words: [
        ...drawing.words.filter((w) => w.text !== 'Outside'),
        { text: 'The star', at: place(V, V), side: [1, 0] },
        { text: 'Outside the star', at: place(0.2, 0.68) },
      ],
    };
  }
}
