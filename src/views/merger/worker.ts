import { serve } from '../../worker/serve';
import { horizonAt, radius, raysOf, type Cut, type Hole, type Rays } from './charged';
import { endsOf, frontAt, type Ends, type Front, type Setting } from './wall';

/** How often the sphere of rays is divided: while the holes move, and once they rest. */
const TIMES = { rough: 3, fine: 5 };

/** Of the last few configurations, so that going back to one is quick. */
const rays = new Map<string, Rays>();
const KEPT = 4;
let ends: { key: string; value: Ends } | null = null;

const work = {
  /**
   * The horizon of charged holes at the time s before the end, its area as a share of the last. Light is followed
   * back to `from`, the earliest moment that will be asked for.
   */
  charged(holes: Hole[], h: number, s: number, from: number, how: 'rough' | 'fine'): Cut {
    const key = JSON.stringify([holes, h, from, how]);
    const known = rays.get(key) ?? raysOf(holes, h, from, TIMES[how]);
    rays.delete(key);
    rays.set(key, known);
    if (rays.size > KEPT) rays.delete(rays.keys().next().value!);
    const cut = horizonAt(known, holes, h, s);
    return {
      ...cut,
      area:
        cut.area /
        radius(
          holes.reduce((m, q) => m + q[3], 0),
          h,
        ) **
          2,
    };
  },
  /** The horizon of a small spinning hole and a flat one at the time t. */
  wall(at: Setting, t: number): Front {
    const key = JSON.stringify(at);
    if (ends?.key !== key) ends = { key, value: endsOf(at) };
    return frontAt(at, ends.value, t);
  },
};
export type Work = typeof work;
serve(work);
