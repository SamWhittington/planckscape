import { serve } from '../../worker/serve';
import { History, SLICES } from './history';
import { pack } from './skin';
import type { Universe } from './universe';

/** For each triangle of a slice its three corners on the unit sphere, and the curvature at each of them. */
export const ROW = 12;

/** The skin of one bead, ready to be drawn. */
function skin(u: Universe, slice: number): Float32Array {
  const names = new Map<number, number>();
  const list: number[] = [];
  const { bases, corner, time, degree } = u;
  for (let i = 0; i < bases.size; i++) {
    const k = 4 * bases.list[i];
    if (time[corner[k]] !== slice) continue;
    for (const v of corner.subarray(k, k + 3)) {
      if (!names.has(v)) names.set(v, names.size);
      list.push(names.get(v)!);
    }
  }
  const { triangles, circles } = pack(Int32Array.from(list), names.size);
  const bend = [...names.keys()].map((v) => 1 - degree[v] / 6);
  const out = new Float32Array(4 * triangles.length);
  triangles.forEach((v, i) => {
    const [t, k] = [Math.floor(i / 3), i % 3];
    const s = 1 / Math.hypot(1, circles[4 * v + 3]);
    for (let j = 0; j < 3; j++) out[ROW * t + 3 * k + j] = s * circles[4 * v + j];
    out[ROW * t + 9 + k] = bend[v];
  });
  return out;
}

let last: History | undefined;
const work = {
  /** Goes on towards an age for so many milliseconds, and tells the state it is in then, with some skins: those asked for, or all once it is there. */
  live(volume: number, k0: number, seed: number, age: number, ms: number, some: number[] | null) {
    if (last?.volume !== volume || last.seed !== seed) last = new History(volume, k0, seed);
    last.turn(k0);
    const there = last.reach(age, performance.now() + ms);
    const u = last.universe;
    const ties = new Int32Array(SLICES);
    for (const t of u.cells.list.subarray(0, u.cells.size))
      if (u.kind[t] === 1) ties[u.time[u.corner[4 * t]]]++;
    const skins = some ?? (there ? [...ties.keys()] : []);
    return {
      there,
      area: u.area.slice(),
      ties,
      cells: u.cells.size,
      mean: last.mean(),
      skins: skins.map((slice) => ({ slice, skin: skin(u, slice) })),
    };
  },
};
export type Work = typeof work;
export type Moment = ReturnType<typeof work.live>;
serve(work);
