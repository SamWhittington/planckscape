import { serve } from '../../worker/serve';
import { miss, POOR, sample, solve, type Metric, type Quartic, type Sample } from './metric';
import { geodesic, shaped } from './shape';
import { gradient, mesh, onto } from './surface';

/** Degree of the forms, lines that are laid through the quartic, and cells of the grid. */
export const LEVELS = {
  moving: { k: 4, lines: 450, cells: 56 },
  rest: { k: 6, lines: 1000, cells: 112 },
  best: { k: 8, lines: 1500, cells: 128 },
} as const;
export type Level = keyof typeof LEVELS;
export interface Thread {
  start: readonly number[];
  /** Radians, and in units in which a straight complex line has the area π. */
  aim: number;
  length: number;
}

let last: { key: string; sample: Sample } | null = null;
/** The last metric while the hand moves, from which the next one starts; at rest nothing depends on the way there. */
let moving: Metric | undefined;

export const STUDY: Metric = { k: 1, c: Float64Array.of(1, 1), sigma: 0 };

const work = {
  metric(q: Quartic, level: Level, flat: boolean, thread: Thread) {
    const { k, lines, cells } = LEVELS[level];
    const key = JSON.stringify([q, lines]);
    if (last?.key !== key) last = { key, sample: sample(q, lines) };
    const metric = flat
      ? solve(q, k, last.sample, level === 'moving' ? moving : undefined)
      : solve(q, 1, last.sample, STUDY, 0);
    if (flat && level === 'moving') moving = metric;
    const sigma =
      flat && level !== 'moving' ? miss(q, metric, sample(q, 2 * lines, 2)) : metric.sigma;
    const surface = mesh(q, cells);
    // What goes over is gone here, and the next fit starts from this one.
    return {
      metric: { ...metric, sigma, c: metric.c.slice() },
      ...surface,
      ...shaped(q, metric, surface),
      thread: threadOf(q, metric, thread, surface.places),
    };
  },
  thread: (q: Quartic, metric: Metric, thread: Thread, places: Float64Array) =>
    threadOf(q, metric, thread, places),
};
export type Work = typeof work;
serve(work);

/** The geodesic from the point of the surface that is nearest to where it should start. */
function threadOf(
  q: Quartic,
  metric: Metric,
  { start, aim, length }: Thread,
  places: Float64Array,
) {
  if (!places.length || !(metric.sigma < POOR)) return new Float64Array(0);
  let best = 0;
  let least = Infinity;
  for (let i = 0; i < places.length; i += 3) {
    const d = (places[i] - start[0]) ** 2 + (places[i + 1] - start[1]) ** 2 + (places[i + 2] - start[2]) ** 2; // prettier-ignore
    if (d < least) [best, least] = [i, d];
  }
  const direct = onto(q, start);
  const off = Math.hypot(...direct.map((x, k) => x - start[k]));
  const p = off < 2 * Math.sqrt(least) + 1e-9 ? direct : [...places.subarray(best, best + 3)];
  const n = gradient(q, p[0], p[1], p[2]);
  const side = Math.abs(n[2]) < 0.95 * Math.hypot(...n) ? [-n[1], n[0], 0] : [0, -n[2], n[1]];
  const up = [n[1] * side[2] - n[2] * side[1], n[2] * side[0] - n[0] * side[2], n[0] * side[1] - n[1] * side[0]]; // prettier-ignore
  const [a, b] = [side, up].map((v) => v.map((x) => x / Math.hypot(...v)));
  return geodesic(q, metric, p, a.map((x, k) => Math.cos(aim) * x + Math.sin(aim) * b[k]), length, 0.025); // prettier-ignore
}
