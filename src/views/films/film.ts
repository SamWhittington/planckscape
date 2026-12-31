/** The films over one region or two: one cap for each, or one that joins both rims. */
import type { Vec3 } from '../../kernel/types';
import { carry, constantOf, inversive, LEAST, profile, ratioFor, type Pair } from './exact';
import { regionOf, rim, within, type Region, type Rim } from './curve';
import { relax, type Film, type Net } from './relax';

/** Corners round each rim. */
export const FINE = 96;
export const ROUGH = 48;

/** Where a film that ends on the outline stands at the height z: it leaves the table upright, and bends as the rim does. */
const footing = ({ at, normal, curvature }: Rim, z: number): Vec3 => {
  const in_ = (curvature * z * z) / 2;
  return [at[0] - in_ * normal[0], at[1] - in_ * normal[1], z];
};
/** What is missing of the finite part below the first row: the integral of (n_z/z)² there is that of κ². */
function collar(rims: readonly Rim[], places: Float64Array, from: number): number {
  const n = rims.length;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const [p, q] = [3 * (from + i), 3 * (from + ((i + 1) % n))];
    const long = Math.hypot(places[p] - places[q], places[p + 1] - places[q + 1]);
    const [a, b] = [rims[i].curvature ** 2, rims[(i + 1) % n].curvature ** 2];
    sum += (long * (a * places[p + 2] + b * places[q + 2])) / 2;
  }
  return sum;
}
/** Triangles between rows of n corners. */
function strips(rows: number, n: number): number[] {
  const index: number[] = [];
  for (let j = 0; j + 1 < rows; j++)
    for (let i = 0; i < n; i++) {
      const [a, b] = [j * n + i, j * n + ((i + 1) % n)];
      const [c, d] = [a + n, b + n];
      if ((i + j) % 2) index.push(a, b, d, a, d, c);
      else index.push(a, b, c, b, d, c);
    }
  return index;
}

/** A film counts as found when no more than this is left of the first variation. */
const LEFT = 1e-3;

export interface Answer extends Film {
  /** The finite part F of the area, which is (length of the rims)/cutoff − F. */
  F: number;
}

/** Takes the rims of a net to where they belong, in one step or, if the film does not follow, in more; `move` goes a part of the way. */
function follow(net: Net, move: (X: Float64Array, part: number) => void): Film | null {
  for (const steps of [1, 6, 20]) {
    const X = net.places.slice();
    let film: Film | null = null;
    for (let step = 0; step < steps; step++) {
      move(X, 1 / (steps - step));
      film = relax({ ...net, places: X }, step < steps - 1 ? 12 : 60);
      if (!film) break;
      X.set(film.places);
    }
    if (film && film.miss < LEFT) return film;
  }
  return null;
}

/** The film over one region, whose outline is given at n even angles. */
export function cap(
  rims: readonly Rim[],
  middle: readonly [number, number],
  size: number,
): Answer | null {
  const n = rims.length;
  const w = (2 * Math.PI) / n;
  // Rows up a hemisphere, each with as many corners as keep the triangles well shaped; the summit is one.
  const low = Math.asin(0.03);
  const rows = [{ up: low, count: n }];
  for (;;) {
    const { up, count } = rows.at(-1)!;
    const next = up + Math.min(0.95 * w, 0.3 * up);
    if (count <= 6 || next > Math.PI / 2 - 0.5 * w) break;
    rows.push({
      up: next,
      count: (Math.cos(next) * 2 * Math.PI) / count < 0.6 * w ? count / 2 : count,
    });
  }
  const total = rows.reduce((sum, r) => sum + r.count, 1);
  const places = new Float64Array(3 * total);
  /** For each corner the one of the rim below it, and how much it goes along with that. */
  const below = new Int32Array(total);
  const share = new Float64Array(total);
  const fixed = new Uint8Array(total);
  const feet = rims.map((r) => footing(r, size * Math.sin(low)));
  const index: number[] = [];
  let from = 0;
  rows.forEach(({ up, count }, j) => {
    for (let i = 0; i < count; i++) {
      const foot = (i * n) / count;
      const [x, y] = [feet[foot][0] - middle[0], feet[foot][1] - middle[1]];
      const r = (size * Math.cos(up)) / Math.hypot(x, y);
      places.set([middle[0] + r * x, middle[1] + r * y, size * Math.sin(up)], 3 * (from + i));
      below[from + i] = foot;
      share[from + i] = Math.cos(up) / Math.cos(low);
    }
    const next = from + count;
    const after = rows[j + 1]?.count ?? 1;
    for (let i = 0; i < count; i++) {
      const [a, b] = [from + i, from + ((i + 1) % count)];
      if (after === 1) index.push(a, b, next);
      else if (after === count) {
        const [c, d] = [next + i, next + ((i + 1) % count)];
        if ((i + j) % 2) index.push(a, b, d, a, d, c);
        else index.push(a, b, c, b, d, c);
      } else if (i % 2 === 0) {
        const [c, d] = [next + i / 2, next + ((i / 2 + 1) % after)];
        index.push(a, b, c, b, d, c, b, from + ((i + 2) % count), d);
      }
    }
    from = next;
  });
  places.set([middle[0], middle[1], size], 3 * (total - 1));
  fixed.fill(1, 0, n);
  const net = { places, index: Uint32Array.from(index), fixed };
  // A half sphere is at rest: from there its rim goes to the outline.
  const film = follow(net, (X, part) => {
    const by = feet.map(([x, y], i) => [part * (x - X[3 * i]), part * (y - X[3 * i + 1])]);
    for (let c = 0; c < total; c++) {
      X[3 * c] += share[c] * by[below[c]][0];
      X[3 * c + 1] += share[c] * by[below[c]][1];
    }
  });
  return film && { ...film, F: film.finite + collar(rims, film.places, 0) };
}
/** Places round an outline, denser where it bends more: each stands for as much length and turning as the others. */
export function even(region: Region, n: number): Rim[] {
  const fine = 8 * n;
  const angle = (i: number) => (2 * Math.PI * i) / fine;
  const list = Array.from({ length: fine + 1 }, (_, i) => rim(region, angle(i)));
  const long = list
    .slice(1)
    .map(({ at }, i) => Math.hypot(at[0] - list[i].at[0], at[1] - list[i].at[1]));
  const all = long.reduce((a, b) => a + b, 0);
  const sums = [0];
  long.forEach((l, i) => {
    const turn = (Math.abs(list[i].curvature) + Math.abs(list[i + 1].curvature)) / 2;
    sums.push(sums[i] + l / all + (0.7 * l * turn) / (2 * Math.PI));
  });
  let k = 0;
  return Array.from({ length: n }, (_, i) => {
    const goal = (i / n) * sums[fine];
    while (sums[k + 1] <= goal) k++;
    return rim(region, angle(k + (goal - sums[k]) / (sums[k + 1] - sums[k])));
  });
}

/** 0 leaves the corners where the angles are even, 1 where the lengths are; between them the exact film is met best. */
const SPREAD = 0.3;
/** Angles round the origin that `move`, which stretches much where rims are far apart, does not leave too far apart. */
function spread(move: (p: Vec3) => Vec3, radius: number, n: number): number[] {
  const fine = 16 * n;
  const at = Array.from({ length: fine + 1 }, (_, i) => {
    const f = (2 * Math.PI * i) / fine;
    return move([radius * Math.cos(f), radius * Math.sin(f), 0]);
  });
  const sums = [0];
  for (let i = 0; i < fine; i++)
    sums.push(sums[i] + Math.hypot(at[i + 1][0] - at[i][0], at[i + 1][1] - at[i][1]) ** SPREAD);
  let k = 0;
  return Array.from({ length: n }, (_, i) => {
    const goal = (i / n) * sums[fine];
    while (sums[k + 1] <= goal) k++;
    return (2 * Math.PI * (k + (goal - sums[k]) / (sums[k + 1] - sums[k]))) / fine;
  });
}

/** The film that joins the rims of two regions, begun from that of two discs like them; or nothing. */
export function joined(one: Region, other: Region, nested: boolean, n: number): Answer | null {
  const [a, b] = [other.middle[0] - one.middle[0], other.middle[1] - one.middle[1]];
  const far = Math.hypot(a, b);
  const [c, s] = far > 1e-9 ? [a / far, b / far] : [1, 0];
  // Discs near enough to one another to have a film, and not so near as to touch.
  const pair: Pair = { x1: 0, r1: one.mean, x2: far, r2: other.mean };
  const wanted = Math.min((LEAST + 1 / LEAST) / 2 - 0.02, Math.max(1.02, inversive(pair)));
  if (nested) {
    // (r1² + r2² − d²) / (2 r1 r2) as wanted, by the inner one.
    const { r1 } = pair;
    const root = Math.sqrt(Math.max(0, (wanted * r1) ** 2 - r1 * r1 + far * far));
    pair.r2 = wanted * r1 - root;
    if (!(pair.r2 > 0) || far + pair.r2 >= r1) pair.r2 = 0.5 * (r1 - far);
  } else {
    const { r1, r2 } = pair;
    const k = far / Math.sqrt(2 * r1 * r2 * wanted + r1 * r1 + r2 * r2);
    [pair.r1, pair.r2] = [k * r1, k * r2];
  }
  const K = constantOf(Math.max(ratioFor(inversive(pair)), LEAST + 1e-6));
  const rows = 2 * Math.round(n / 5) + 1;
  const lines = profile(K, rows, 0.04);
  const move = carry(pair);
  const angles = spread(move, Math.sqrt(lines[0][0]), n);
  const count = rows * n;
  const places = new Float64Array(3 * count);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < n; i++) {
      const f = angles[i];
      const [rho, z] = lines[j];
      const [x, y, h] = move([rho * Math.cos(f), rho * Math.sin(f), z]);
      places.set(
        [one.middle[0] + c * x - s * y, one.middle[1] + s * x + c * y, h],
        3 * (j * n + i),
      );
    }
  // Which rim is which: the first row lies on the disc that is nearer to it.
  const about = (row: number, { middle }: Region, r: number) => {
    let off = 0;
    for (let i = 0; i < n; i += 4) {
      const p = 3 * (row * n + i);
      off += Math.abs(Math.hypot(places[p] - middle[0], places[p + 1] - middle[1]) - r);
    }
    return off;
  };
  const first = about(0, one, pair.r1) < about(0, other, pair.r2) ? [one, other] : [other, one];
  // The rows follow their rims to the outlines.
  const rims = first.map((region, side) => {
    const row = side ? rows - 1 : 0;
    return Array.from({ length: n }, (_, i): Rim => {
      const p = 3 * (row * n + i);
      return rim(
        region,
        Math.atan2(places[p + 1] - region.middle[1], places[p] - region.middle[0]),
      );
    });
  });
  /** Where the corners of both rims belong. */
  const feet = rims.map((list, side) =>
    list.map((r, i) => footing(r, places[3 * ((side ? rows - 1 : 0) * n + i) + 2])),
  );
  const fixed = new Uint8Array(count);
  fixed.fill(1, 0, n);
  fixed.fill(1, count - n);
  const index = Uint32Array.from(strips(rows, n));
  const film = follow({ places, index, fixed, round: n }, (X, part) => {
    for (let i = 0; i < n; i++) {
      const [a, b] = feet.map((list, side) => {
        const p = 3 * ((side ? rows - 1 : 0) * n + i);
        return [part * (list[i][0] - X[p]), part * (list[i][1] - X[p + 1])];
      });
      for (let j = 0; j < rows; j++) {
        const t = j / (rows - 1);
        const [v, w] = [(1 - t) ** 2 * (1 + 2 * t), t * t * (3 - 2 * t)];
        const p = 3 * (j * n + i);
        X[p] += v * a[0] + w * b[0];
        X[p + 1] += v * a[1] + w * b[1];
      }
    }
  });
  if (!film || pinched(film, rows, n)) return null;
  return {
    ...film,
    F: film.finite + collar(rims[0], film.places, 0) + collar(rims[1], film.places, count - n),
  };
}
/** Whether some row is so short by the height at which it runs that the film has torn there. */
function pinched({ places }: Film, rows: number, n: number): boolean {
  for (let j = 0; j < rows; j++) {
    let long = 0;
    for (let i = 0; i < n; i++) {
      const [p, q] = [3 * (j * n + i), 3 * (j * n + ((i + 1) % n))];
      long +=
        Math.hypot(
          places[p] - places[q],
          places[p + 1] - places[q + 1],
          places[p + 2] - places[q + 2],
        ) / places[p + 2];
    }
    if (long < 0.3) return true;
  }
  return false;
}

/** A film as it is sent to the picture. */
export interface Drawn {
  places: Float32Array;
  normals: Float32Array;
  bend: Float32Array;
  index: Uint32Array;
  F: number;
  /** By how much F may be off. */
  error: number;
  /** The greatest |k|. */
  most: number;
}
export interface Films {
  /** One for each region. */
  apart: Drawn[];
  joined: Drawn | null;
}
const drawn = (film: Answer, rough: Answer | null): Drawn => ({
  places: Float32Array.from(film.places),
  normals: Float32Array.from(film.normals),
  bend: Float32Array.from(film.bend),
  index: film.index,
  // The error falls with the square of the size of the triangles: two nets tell what a perfect one would give.
  F: rough ? film.F + (film.F - rough.F) / 3 : film.F,
  error: Math.max(1e-3 * film.F, rough ? Math.abs(film.F - rough.F) / 3 : 0.02 * film.F),
  most: film.bend.reduce((a, b) => Math.max(a, b), 0),
});
/** Both kinds of film over one region or two; `fine` once they have come to rest. */
export function films(first: readonly number[], second: readonly number[], fine: boolean): Films {
  const regions = (second.length ? [first, second] : [first]).map(regionOf);
  const both = (find: (n: number) => Answer | null): Drawn | null => {
    const film = find(fine ? FINE : ROUGH);
    return film && drawn(film, fine ? find(ROUGH) : null);
  };
  const apart = regions.map((r) => both((n) => cap(even(r, n), r.middle, r.mean)));
  const [one, other] = regions;
  return {
    apart: apart.filter((x) => x !== null),
    joined: other ? both((n) => joined(one, other, within(first, second), n)) : null,
  };
}
