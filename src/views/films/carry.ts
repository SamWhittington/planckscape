/**
 * Films that go along with their rims. While a hand moves a region its outline is where the hand has it, and the film over
 * it is not yet known: until then the last one is taken there, so that it always ends on its rim. Of a disc that is moved or
 * grows this is the film itself; of other outlines it is a good beginning for the search.
 */
import { rim, type Region } from './curve';

type Places = Float32Array | Float64Array;
/** Writes where the points of a film go for these regions, from the number `at` on. */
export type Carry = (to: readonly Region[], out: Places, at?: number) => void;

/** The direction of a place from the middle of a region, and how far out it lies, by the outline there. */
export function seat(
  { middle, radius }: Region,
  x: number,
  y: number,
): [angle: number, share: number] {
  const angle = Math.atan2(y - middle[1], x - middle[0]);
  return [angle, Math.hypot(x - middle[0], y - middle[1]) / radius(angle)[0]];
}

/** A dome: at the rim it goes with the rim, and in the middle with the size of the whole. */
export function dome(places: ArrayLike<number>, which: number, from: Region): Carry {
  const n = places.length / 3;
  const [angle, share] = [new Float64Array(n), new Float64Array(n)];
  for (let i = 0; i < n; i++) [angle[i], share[i]] = seat(from, places[3 * i], places[3 * i + 1]);
  const far = Float64Array.from(angle, (a) => from.radius(a)[0]);
  return (to, out, at = 0) => {
    const { middle, mean, radius } = to[which];
    const k = mean / from.mean;
    for (let i = 0; i < n; i++) {
      const s = share[i];
      const own = k + Math.min(1, s * s) * (radius(angle[i])[0] / far[i] - k);
      const r = s * far[i] * own;
      out[at + 3 * i] = middle[0] + r * Math.cos(angle[i]);
      out[at + 3 * i + 1] = middle[1] + r * Math.sin(angle[i]);
      out[at + 3 * i + 2] = k * places[3 * i + 2];
    }
  };
}

/** Which region the first row of a band ends on, and which the last. */
export function sides(places: ArrayLike<number>, regions: readonly Region[]): [number, number] {
  const off = regions.map((r) => Math.abs(seat(r, places[0], places[1])[1] - 1));
  return off[0] <= off[1] ? [0, 1] : [1, 0];
}
/** A film that joins two rims, as rows of `round` corners: each column turns and grows with its two ends. */
export function band(places: ArrayLike<number>, round: number, from: readonly Region[]): Carry {
  const last = places.length / 3 - round;
  const which = sides(places, from);
  const ends = which.map((region, side) =>
    Array.from({ length: round }, (_, i) => {
      const p = 3 * ((side ? last : 0) + i);
      return seat(from[region], places[p], places[p + 1]);
    }),
  );
  return (to, out, at = 0) => {
    for (let i = 0; i < round; i++) {
      const [p, q] = [3 * i, 3 * (last + i)];
      const [a, b] = ends.map((list, side) => {
        const { middle, radius } = to[which[side]];
        const [angle, share] = list[i];
        const r = share * radius(angle)[0];
        return [middle[0] + r * Math.cos(angle), middle[1] + r * Math.sin(angle)];
      });
      const [x, y] = [places[q] - places[p], places[q + 1] - places[p + 1]];
      const [u, v] = [b[0] - a[0], b[1] - a[1]];
      const long = x * x + y * y;
      const [re, im] = [(u * x + v * y) / long, (v * x - u * y) / long];
      const size = Math.hypot(re, im);
      for (let c = p; c <= q; c += 3 * round) {
        const [e, f] = [places[c] - places[p], places[c + 1] - places[p + 1]];
        out[at + c] = a[0] + re * e - im * f;
        out[at + c + 1] = a[1] + im * e + re * f;
        out[at + c + 2] = size * places[c + 2];
      }
    }
  };
}

/** Normals of triangles, by their size; and across a band from its rows and columns, as the search has them too. */
export function upright(places: Places, index: Uint32Array, round: number, out: Places): void {
  out.fill(0);
  for (let t = 0; t < index.length; t += 3) {
    const [i, j, k] = [3 * index[t], 3 * index[t + 1], 3 * index[t + 2]];
    const ax = places[j] - places[i];
    const ay = places[j + 1] - places[i + 1];
    const az = places[j + 2] - places[i + 2];
    const bx = places[k] - places[i];
    const by = places[k + 1] - places[i + 1];
    const bz = places[k + 2] - places[i + 2];
    const [x, y, z] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
    for (const c of [i, j, k]) {
      out[c] += x;
      out[c + 1] += y;
      out[c + 2] += z;
    }
  }
  const n = places.length / 3;
  if (round)
    for (let c = round; c < n - round; c++) {
      const row = c - (c % round);
      const [a, b] = [3 * (row + ((c + 1) % round)), 3 * (row + ((c + round - 1) % round))];
      const [p, q] = [3 * (c + round), 3 * (c - round)];
      const [ex, ey, ez] = [places[a] - places[b], places[a + 1] - places[b + 1], places[a + 2] - places[b + 2]]; // prettier-ignore
      const [fx, fy, fz] = [places[p] - places[q], places[p + 1] - places[q + 1], places[p + 2] - places[q + 2]]; // prettier-ignore
      out[3 * c] = ey * fz - ez * fy;
      out[3 * c + 1] = ez * fx - ex * fz;
      out[3 * c + 2] = ex * fy - ey * fx;
    }
  for (let c = 0; c < 3 * n; c += 3) {
    const long = Math.hypot(out[c], out[c + 1], out[c + 2]) || 1;
    out[c] /= long;
    out[c + 1] /= long;
    out[c + 2] /= long;
  }
}

/** Outlines at the corners on which a film stands. */
export const feet = (places: ArrayLike<number>, first: number, round: number, region: Region) =>
  Array.from({ length: round }, (_, i) => {
    const p = 3 * (first + i);
    return rim(region, seat(region, places[p], places[p + 1])[0]);
  });
