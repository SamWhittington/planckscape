import { serve } from '../../worker/serve';
import { between, dice, mean, Thrower, type Chord, type Heat } from './chords';

/** Points at which the lengths are told, and throws of which the mean is taken. */
export const PLACES = 48;
const MANY = 150;
let last: { key: string; thrower: Thrower; exact: number[] } | null = null;

const work = {
  /** One throw, with the exact mean of the length. */
  throw(heat: Heat, seed: number): { chords: Chord[]; exact: number[] } {
    const key = `${heat.lambda} ${heat.beta}`;
    if (last?.key !== key) last = { key, thrower: new Thrower(heat), exact: mean(heat, PLACES) };
    return { chords: last.thrower.throw(dice(seed)), exact: last.exact };
  },
  /** The mean length between two places over many throws, and its error. */
  many(heat: Heat, seed: number, from: number, to: number): { mean: number; error: number } {
    work.throw(heat, seed);
    const chance = dice(seed + 77);
    let [a, b] = [0, 0];
    for (let i = 0; i < MANY; i++) {
      const x = heat.lambda * between(last!.thrower.throw(chance), from, to);
      a += x;
      b += x * x;
    }
    a /= MANY;
    return { mean: a, error: Math.sqrt(Math.max(0, b / MANY - a * a) / MANY) };
  },
};
export type Work = typeof work;
serve(work);
