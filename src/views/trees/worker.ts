import { move, rotation, times } from '../../maths/lorentz';
import { serve } from '../../worker/serve';
import { hits } from './circles';
import { busiest, gridOf, marks, tile } from './smith';
import { gammaOf, sew, walk, type TreeMap, type Walk } from './walk';

/** Steps of the walk. The grid on which it is watched makes the map coarse or fine, with four steps for each square. */
const STEPS = 2 ** 18;
let known = '';
let path: Walk;
let maps: Map<number, TreeMap>;
/** Where the marks lie on a coarse map with other poles. */
let reference: Float64Array<ArrayBuffer>;

/** The sphere of this walk, watched on a grid of so many lines squared, with its network taken apart. */
function sphere(matter: number, seed: number, size: number) {
  const key = `${matter} ${seed}`;
  if (key !== known) {
    path = walk(gammaOf(matter), STEPS, seed);
    maps = new Map();
    const map = mapOf(4096);
    const first = tile(map, [busiest(map, 0.05), busiest(map, 0.5)]);
    reference = marks(move(times(upright, first.map), first.places, first.places));
    known = key;
  }
  const map = mapOf(size);
  // What is sent is gone here.
  return structuredClone({
    ...map,
    grid: gridOf(map),
    reference,
    outlines: [path.L, path.R].map((p) =>
      Float64Array.from({ length: 257 }, (_, i) => p[(i * STEPS) / 256]),
    ),
  });
}
export type Sphere = ReturnType<typeof sphere>;

function mapOf(size: number): TreeMap {
  let m = maps.get(size);
  if (!m) maps.set(size, (m = sew(path, size, STEPS / (4 * size))));
  return m;
}
/** Upside down. */
const upright = rotation([1, 0, 0, 0]);

const work = { sphere, hits };
export type Work = typeof work;
serve(work);
