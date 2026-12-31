/**
 * Rays of light around a black hole in anti-de Sitter space (radius 1), from edge to edge: by integrals
 * over the way, without any wave. With x = 1/r and b the angular momentum over the energy,
 *     dphi = dx / sqrt(1/b^2 - h),   dt = dphi / (b h),   h = 1 + x^2 - mu x^3,
 * and the closest place is a root of the cubic under the square root, which is divided out.
 */
const weight = (hole: number) => hole * (1 + hole * hole);

/** b of the photon sphere, r = 3 mu / 2: rays below it fall in. */
export const critical = (hole: number): number => 1 / Math.sqrt(1 + 4 / (27 * weight(hole) ** 2));

/** Places and weights of Gauss's rule on [0, 1]. */
const GAUSS = Array.from({ length: 40 }, (_, i) => {
  const n = 40;
  let x = Math.cos((Math.PI * (i + 0.75)) / (n + 0.5));
  let slope = 1;
  for (let k = 0; k < 8; k++) {
    let [p, q] = [1, x];
    for (let j = 2; j <= n; j++) [p, q] = [q, ((2 * j - 1) * x * q - (j - 1) * p) / j];
    slope = (n * (p - x * q)) / (1 - x * x);
    x -= q / slope;
  }
  return [(1 + x) / 2, 1 / ((1 - x * x) * slope * slope)];
});

/** One crossing from edge to edge. */
export interface Crossing {
  b: number;
  /** The angle that it goes round, and the time it takes. */
  angle: number;
  time: number;
  /** Its way from the closest place outwards: x, angle and time; `share` runs from 0 to 1. */
  at(share: number): [x: number, angle: number, time: number];
}

/** The ray whose closest place is x = (2 - e) / (3 mu): e = 0 is the photon sphere, 2 the edge. */
export function crossing(e: number, hole: number): Crossing {
  const mu = weight(hole);
  const near = (2 - e) / (3 * mu);
  const b = 1 / Math.sqrt(1 + near ** 2 * (1 - mu * near));
  // x = near (1 - u^2) and u = c sinh v: smooth up to the photon sphere, where the ways are endless.
  const c = Math.sqrt(e);
  const at = (share: number): [number, number, number] => {
    const V = Math.asinh(1 / c) * share;
    let [angle, time] = [0, 0];
    for (const [y, w] of GAUSS) {
      const u2 = e * Math.sinh(V * y) ** 2;
      const x = near * (1 - u2);
      const rest = e + u2 * (1 - e) - mu * near * u2 * u2;
      const d = (2 * V * w * c * Math.cosh(V * y)) / Math.sqrt(rest);
      angle += d;
      time += d / (b * (1 + x * x * (1 - mu * x)));
    }
    return [near * (1 - e * Math.sinh(V) ** 2), angle, time];
  };
  const [, angle, time] = at(1);
  return { b, angle: 2 * angle, time: 2 * time, at };
}

/** The ray that goes round by this angle, which is more than half a turn. */
export function reaching(angle: number, hole: number): Crossing {
  let [low, high] = [-60, Math.log(2)];
  for (let i = 0; i < 60; i++) {
    const middle = (low + high) / 2;
    if (crossing(Math.exp(middle), hole).angle > angle) low = middle;
    else high = middle;
  }
  return crossing(Math.exp((low + high) / 2), hole);
}

/** Light from a flash that comes to the lens. */
export interface Arrival extends Crossing {
  /** When, after how many crossings with a mirror's bounce between them, and on which side of the hole. */
  when: number;
  crossings: number;
  side: 1 | -1;
}

/**
 * What arrives before `end` at the angle `away` from the flash, in the order of time: rays through the
 * space, and those that run along its edge. Without a hole all rays meet opposite the flash, and only
 * the edge leads anywhere else.
 */
export function arrivals(away: number, hole: number, end: number): Arrival[] {
  const found: Arrival[] = [];
  for (const side of [1, -1] as const)
    for (
      let round = side * away + (side < 0 ? 2 * Math.PI : 0);
      round < 14 * Math.PI;
      round += 2 * Math.PI
    ) {
      const at = (share: number): [number, number, number] => [
        0,
        (share * round) / 2,
        (share * round) / 2,
      ];
      if (round < end)
        found.push({ b: 1, angle: round, time: round, at, when: round, crossings: 1, side });
      for (let n = 1; hole > 0 && n * Math.PI < Math.min(end, round / 1.0005); n++) {
        const ray = reaching(round / n, hole);
        if (n * ray.time < end) found.push({ ...ray, when: n * ray.time, crossings: n, side });
      }
    }
  return found.sort((p, q) => p.when - q.when);
}
