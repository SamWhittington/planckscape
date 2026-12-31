/** A foam as tables of numbers, in which rays can walk from bubble to bubble: see walk.glsl. */
import type { Built, Seed } from './foam';
import { shown, value, type Light, type Quadric, type Universe } from './universe';
import type { Vec3 } from '../kernel/types';

/** Numbers for each bubble and for each of its sides, four to a texel. */
export const BUBBLE = 20;
export const SIDE = 12;
/** Where a place is put that the picture has no place for. */
const AWAY: Vec3 = [1e5, 1e5, 1e5];

export interface Laid {
  /** Of every bubble of the picture its nearness, and where its middle is. */
  near: Quadric[];
  middles: Vec3[];
}

/**
 * Lays out all bubbles of the picture after a part of the flight. `colours` are those of the films, and
 * `scale` tells how long a piece of the universe at a place of the picture is drawn there.
 */
export function lay(
  universe: Universe,
  seeds: readonly Seed[],
  built: Built,
  flight: number,
  colours: readonly number[],
  scale: (x: Vec3) => number,
  bubbles: Float32Array,
  sides: Float32Array,
): Laid {
  const n = universe.copies;
  const moved = seeds.map((x) => ({ at: universe.fly(x.at, flight), size: x.size }));
  const all = moved.flatMap(({ at, size }) =>
    Array.from({ length: n }, (_, g) => ({ x: universe.copy(g, at), size })),
  );
  const near = all.map(({ x, size }) => universe.nearness(x, size));
  const middles = all.map(({ x }) => {
    const at = shown(universe.show(x));
    return Math.hypot(...at) < 1e3 ? at : AWAY;
  });
  // The motion that brings a copy back to where it was first, as three rows of a matrix.
  const axes = Array.from({ length: universe.dimensions }, (_, k) =>
    Array.from({ length: universe.dimensions }, (_, m) => Number(m === k)),
  );
  const back = Array.from({ length: n }, (_, g) => {
    const columns = axes.map((x) => universe.fly(universe.copy(universe.inverse(g), x), -flight));
    return [0, 1, 2].flatMap((row) => [0, 1, 2, 3].map((k) => columns[k]?.[row] ?? 0));
  });
  // A film has a front: the side from which it is met first.
  const seen = new Set<number>();
  const list = built.sides.map((own) =>
    own.map(({ to, film, middle }) => {
      const front = !seen.has(film) && Boolean(seen.add(film));
      return { to, film, front, at: universe.fly(middle, flight) };
    }),
  );
  let i = 0;
  all.forEach((_, c) => {
    const [cell, g] = [Math.floor(c / n), c % n];
    const lamp = middles[c] === AWAY ? 1e-6 : scale(middles[c]);
    bubbles.set([i, list[cell].length, 0, 0, ...middles[c], lamp, ...back[g]], BUBBLE * c);
    for (const { to, film, front, at } of list[cell]) {
      // In S² × S¹ the last copies that are shown have neighbours that are not.
      const h = universe.times(g, to.g);
      const other = h < n ? to.s * n + h : -1;
      const next =
        near[other] ?? universe.nearness(universe.copy(h, moved[to.s].at), moved[to.s].size);
      const [a, x, y, z, b] = near[c].map((v, m) => v - next[m]);
      const m = shown(universe.show(universe.copy(g, at)));
      const size = scale(m) * (front ? 1 : -1);
      sides.set([x, y, z, a, b, other, film, colours[film] ?? 0, ...m, size], SIDE * i++);
    }
  });
  return { near, middles };
}

/** The bubble that holds a place. */
export const holding = (near: readonly Quadric[], y: Light): number => {
  const deep = near.map((q) => value(q, y));
  return deep.indexOf(Math.max(...deep));
};
