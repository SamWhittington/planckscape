/**
 * How fast time goes in the film of a journey. By the clock of who falls a horizon is passed, and a throat or the last
 * of a hole, within one frame, and for long before nothing happens. So the film goes as fast as what one sees allows: no
 * moment of it changes the place in the diagram, the distance or the direction of the centre by more than its share.
 */
import type { Vec2 } from '../kernel/types';
import { dot } from './motion';
import type { Engine, Space, Traveller } from './space';

/** In one second of the film: units of the diagram, the radius as a share of itself, and radians round the centre. */
const MAP = 0.5;
const NEAR = 0.62;
const TURN = 0.65;
/** Distances are told from this far beside the centre: nobody sees much of a passage through a point. */
const BESIDE = 0.16;
/** A way that is caught up slows down over the last of it. */
const SOFT = 0.09;
/** No clock tells shorter times. */
const LEAST = 2e-15;

export class Film<T extends Traveller = Traveller> {
  /** Where in the diagram the traveller is shown. */
  at: Vec2;

  constructor(
    private readonly space: Space<T>,
    m: T,
    /** The scale of the space. */
    private readonly size = 1,
  ) {
    this.at = space.at(m);
  }

  /** Somebody who was put where they are. */
  put(m: T): void {
    this.at = this.space.at(m);
  }

  /** How many seconds of the film belong to what changes from one moment to another, seen from the place shown. */
  private share(a: T, b: T, at: Vec2): number {
    const { space } = this;
    // Of the radius by that of the sphere, which in a throat does not shrink to nothing.
    const near = Math.abs(b.r - a.r) / (space.around(a) + BESIDE * this.size);
    // Whoever goes through the centre finds it behind them, and has not turned.
    const turn = Math.acos(Math.min(1, Math.abs(dot(a.n, b.n))));
    return Math.hypot(away(this.at, at) / MAP, near / NEAR, turn / TURN);
  }

  /**
   * Carries a traveller through dt seconds of the film, at most at the pace `most` in time by their clock for each second,
   * and returns the time that has passed for them. It may be none: the way over a horizon can be long in the diagram and
   * shorter than any time by the clock. Then they are shown on it, along the light that they all but follow.
   */
  go(m: T, dt: number, most: number, engine?: Engine): number {
    const { space } = this;
    if (this.slide(space.at(m), MAP * dt)) return 0;
    let time = most * dt;
    let next = m;
    let at = this.at;
    for (let i = 0; i < 60; i++) {
      next = { ...m };
      // What a traveller consists of is replaced and never changed in itself.
      space.go(next, time, engine);
      at = space.at(next);
      const all = Math.hypot(this.share(m, next, at), time / most);
      if (!(all > 1.02 * dt) || time <= LEAST) break;
      // Near a horizon the place in the diagram changes faster than the time, and never slower.
      time = Math.max(LEAST, time * Math.max(0.05, dt / all));
    }
    const passed = next.clock - m.clock;
    Object.assign(m, next);
    if (!this.slide(at, 1.1 * MAP * dt)) this.at = at;
    return passed;
  }
  /** Goes so far towards a place; tells whether it is still further. */
  private slide(to: Vec2, far: number): boolean {
    const all = away(this.at, to);
    if (all <= far) return false;
    // It comes to its end softly.
    const t = (far * Math.min(1, 0.15 + all / SOFT)) / all;
    this.at = [this.at[0] + t * (to[0] - this.at[0]), this.at[1] + t * (to[1] - this.at[1])];
    return true;
  }
}
const away = (a: Vec2, b: Vec2): number => Math.hypot(b[0] - a[0], b[1] - a[1]);
