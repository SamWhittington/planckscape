import { drawSpins, turaevViro, type Foam } from '../../recoupling/statesum';
import { serve } from '../../worker/serve';

/** Even numbers from 0 to 1 that differ altogether from one seed to the next (mulberry32). */
const chance = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let x = Math.imul(seed ^ (seed >>> 15), seed | 1);
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  return ((x ^ (x >>> 14)) >>> 0) / 2 ** 32;
};

/** The sum over all spins, and one choice of them: which one, `draw` decides. */
export const solve = (
  foam: Foam,
  r: number,
  draw: number,
): { total: number; colours: number[] } => {
  const total = turaevViro(foam, r);
  return { total, colours: Number.isNaN(total) ? [] : drawSpins(foam, r, chance(draw)) };
};
serve({ solve });
