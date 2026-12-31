import { serve } from '../../worker/serve';
import { closedBetween, type Space } from './kernel';

const work = {
  /** All that close, as far as this search sees: from above the holes down to below them. */
  closed(space: Space) {
    if (space.kind === 'falling')
      return [
        // The horizon itself, and what lies deep within.
        ...closedBetween(space, 1.98, 2.02, 3, 1),
        ...closedBetween(space, 0.37, 1.2, 160, 1),
      ];
    const top = Math.max(...space.holes.map((h) => h.z + h.m));
    const low = Math.min(...space.holes.map((h) => h.z - h.m));
    return closedBetween(space, low - 0.1, top + 0.1, 120, 2);
  },
};
export type Work = typeof work;
serve(work);
