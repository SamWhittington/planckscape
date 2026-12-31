import { move, rotation, times } from '../../maths/lorentz';
import { serve } from '../../worker/serve';
import { hits } from './circles';
import { all, busiest, network, tile, turnedTo } from './smith';
import { gammaOf, sew, walk, type TreeMap, type Walk } from './walk';

/** Steps of the walk. The grid on which it is watched makes the map coarse or fine, with four steps for each square. */
const STEPS = 2 ** 18;
/** Edges, evenly in time, by whose places two tilings of a sphere are compared. */
const MARKS = 1024;

let known = '';
let path: Walk;
let maps: Map<number, TreeMap>;
/** Where the marks lie on a coarse map with other poles. */
let reference: Float64Array;

const marks = (places: Float64Array) =>
  Float64Array.from(
    { length: 3 * MARKS },
    (_, i) =>
      places[3 * Math.floor(((Math.floor(i / 3) + 0.5) / MARKS) * (places.length / 3)) + (i % 3)],
  );

/** The sphere of this walk, watched on a grid of so many lines squared, with the poles at two times. */
function sphere(matter: number, seed: number, size: number, poles: readonly number[]) {
  const key = `${matter} ${seed}`;
  if (key !== known) {
    path = walk(gammaOf(matter), STEPS, seed);
    maps = new Map();
    const map = mapOf(4096);
    const first = tile(map, [busiest(map, 0.05), busiest(map, 0.5)]);
    const places = all(first);
    reference = marks(move(times(upright, first.map), places, places));
    known = key;
  }
  const map = mapOf(size);
  const low = busiest(map, poles[0]);
  let high = busiest(map, poles[1]);
  if (high === low) high = low ? 0 : 1;
  const tiling = tile(map, [low, high]);
  const places = all(tiling);
  // The mean fixes a conformal map up to a rotation.
  move(tiling.map, places, places);
  const turn = turnedTo(marks(places), reference);
  move(turn, places, places);
  // What the page keeps must be copied: what is sent is gone here.
  const { left, right, down, ...rest } = map;
  const copies = structuredClone({ ...rest, left, right, down });
  return {
    ...copies,
    ...tiling,
    ...ways(map, low),
    /** Squares of some width: an edge through which no current flows has none. */
    shown: tiling.sizes.reduce((n, x) => n + Number(x > 1e-9), 0),
    map: times(turn, tiling.map),
    places,
    outlines: [path.L, path.R].map((p) =>
      Float64Array.from({ length: 257 }, (_, i) => p[(i * STEPS) / 256]),
    ),
  };
}
export type Sphere = ReturnType<typeof sphere>;

function mapOf(size: number): TreeMap {
  let m = maps.get(size);
  if (!m) maps.set(size, (m = sew(path, size, STEPS / (4 * size))));
  return m;
}
/** Upside down. */
const upright = rotation([1, 0, 0, 0]);

/** Steps along the edges from each vertex to this one, and the first edge of one of the shortest ways. */
function ways(map: TreeMap, source: number) {
  const { n, start, to, edge } = network(map);
  const [distance, nearer, queue] = [0, 1, 2].map(() => new Int32Array(n).fill(-1));
  distance[source] = 0;
  queue[0] = source;
  for (let i = 0, last = 1; i < last; i++)
    for (let k = start[queue[i]]; k < start[queue[i] + 1]; k++) {
      const v = to[k];
      if (distance[v] >= 0) continue;
      distance[v] = distance[queue[i]] + 1;
      nearer[v] = edge[k];
      queue[last++] = v;
    }
  return { distance, nearer };
}

const work = { sphere, hits };
export type Work = typeof work;
serve(work);
