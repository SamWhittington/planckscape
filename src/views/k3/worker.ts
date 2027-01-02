import { serve } from '../../worker/serve';
import { miss, sample, solve, STUDY, type Metric, type Quartic } from './metric';

/** Degree of the forms, and lines that are laid through the quartic. */
export const LEVELS = {
  moving: { k: 4, lines: 450 },
  rest: { k: 6, lines: 1000 },
  best: { k: 8, lines: 1500 },
} as const;
export type Level = keyof typeof LEVELS;

/** The last metric while the hand moves, from which the next one starts; at rest nothing depends on the way there. */
let moving: Metric | undefined;

const work = {
  metric(q: Quartic, level: Level, flat: boolean): Metric {
    const { k, lines } = LEVELS[level];
    const points = sample(q, lines);
    if (!flat) return { ...STUDY, sigma: solve(q, 1, points, STUDY, 0).sigma };
    const metric = solve(q, k, points, level === 'moving' ? moving : undefined);
    if (level !== 'moving') return { ...metric, sigma: miss(q, metric, sample(q, 2 * lines, 2)) };
    moving = metric;
    // What goes over is gone here, and the next fit starts from this one.
    return { ...metric, c: metric.c.slice() };
  },
};
export type Work = typeof work;
serve(work);
