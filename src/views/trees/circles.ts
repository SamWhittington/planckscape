/** How many cells a circle meets, on spheres of more and more cells: the relation of Knizhnik, Polyakov and Zamolodchikov. */
import { chance } from '../../maths/random';
import { move } from '../../maths/lorentz';
import { busiest, tile } from './smith';
import { gammaOf, sew, walk } from './walk';

/** The grids on which the same walks are watched. */
export const GRIDS = [512, 2048, 8192];
const CIRCLES = 48;
/** Steps of the walk for each square of the grid: the same for all grids, so that only their size tells. */
const FINE = 8;

/** Edges of a map, and how many of them a circle meets. */
export type Count = readonly [edges: number, met: number];

/**
 * For the round number `round`: how often the curve crosses a great circle, as a mean over many circles on one sphere,
 * for each grid. The edges have their mean in the middle of the ball, so no direction and no place is preferred.
 */
export function hits(matter: number, round: number): Count[] {
  const most = GRIDS.at(-1)!;
  const path = walk(gammaOf(matter), FINE * most, 7919 + round);
  const die = chance(104729, round);
  const circles = Array.from({ length: CIRCLES }, () => [die.normal(), die.normal(), die.normal()]);
  return GRIDS.map((size) => {
    const map = sew(path, size, most / size);
    const [low, high] = [busiest(map, 0.25), busiest(map, 0.75)];
    const tiling = tile(map, [low, high === low ? 0 : high]);
    const m = move(tiling.map, tiling.places, tiling.places);
    let met = 0;
    for (const [x, y, z] of circles) {
      let last = false;
      for (let i = 0; i < map.edges; i++) {
        const side = x * m[3 * i] + y * m[3 * i + 1] + z * m[3 * i + 2] > 0;
        if (i && side !== last) met++;
        last = side;
      }
    }
    return [map.edges, met / CIRCLES];
  });
}

/** 1 − Δ for a line: γ²Δ²/4 + (1 − γ²/4)Δ = 1/2 (Duplantier and Sheffield, 0808.1560). */
export function foretold(matter: number): number {
  const a = gammaOf(matter) ** 2 / 4;
  return 1 - (a - 1 + Math.sqrt((1 - a) ** 2 + 2 * a)) / (2 * a);
}

/** Means over the rounds, for each grid. */
export const means = (rounds: readonly (readonly Count[])[]): Count[] =>
  GRIDS.map((_, k) => {
    const mean = (i: 0 | 1) => rounds.reduce((s, r) => s + r[k][i], 0) / rounds.length;
    return [mean(0), mean(1)];
  });

/**
 * The exponent between the two finest grids. Its error is that of the mean over the rounds, and with it what the
 * exponent still changes from one pair of grids to the next.
 */
export function exponent(rounds: readonly (readonly Count[])[]): { value: number; error: number } {
  const n = rounds.length;
  const mean = means(rounds);
  const span = (k: number) => Math.log(mean[k + 1][0] / mean[k][0]);
  const slope = (k: number) => Math.log(mean[k + 1][1] / mean[k][1]) / span(k);
  const last = GRIDS.length - 2;
  // The error of the ratio of two means on the same spheres (the delta method).
  const off = rounds.map((r) => r[last + 1][1] / mean[last + 1][1] - r[last][1] / mean[last][1]);
  const spread =
    Math.sqrt(off.reduce((s, x) => s + x * x, 0) / (n * Math.max(1, n - 1))) / span(last);
  return { value: slope(last), error: Math.hypot(spread, slope(last) - slope(last - 1)) };
}
