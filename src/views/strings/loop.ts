/**
 * A closed string of Nambu and Goto in flat space (c = 1): X(t, s) = (a(s - t) + b(s + t)) / 2 with
 * |a'| = |b'| = 1, so its whole motion is two closed curves on a sphere, drawn here as -a' and b': the
 * directions in which its waves run. Where they cross, a point of the string moves with the speed of
 * light, a cusp. The length is L = 2 pi, and the motion repeats after L / 2.
 *
 * In between the samples a' and b' are constant: the string is a fine polygon, whose motion is exact.
 */
export type Place = [number, number, number];
export const LENGTH = 2 * Math.PI;
/** Samples of each curve. */
export const COUNT = 512;

const dot = (p: Place, q: Place) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
const cross = (p: Place, q: Place): Place => [
  p[1] * q[2] - p[2] * q[1],
  p[2] * q[0] - p[0] * q[2],
  p[0] * q[1] - p[1] * q[0],
];
const unit = (p: Place): Place => {
  const m = Math.hypot(...p) || 1;
  return [p[0] / m, p[1] / m, p[2] / m];
};
const mix = (p: Place, q: Place, u: number): Place =>
  [0, 1, 2].map((k) => p[k] + u * (q[k] - p[k])) as Place;
const wrap = <T>(list: readonly T[], i: number): T =>
  list[((i % list.length) + list.length) % list.length];

export const onSphere = (lon: number, lat: number): Place => [
  Math.cos(lat) * Math.cos(lon),
  Math.cos(lat) * Math.sin(lon),
  Math.sin(lat),
];

/** A smooth closed curve on the sphere through these places (longitude and latitude by turns). */
export function curve(knots: readonly number[], n = COUNT): Place[] {
  const p = Array.from({ length: knots.length / 2 }, (_, i) =>
    onSphere(knots[2 * i], knots[2 * i + 1]),
  );
  const list = Array.from({ length: n }, (_, i) => {
    const x = (i * p.length) / n;
    const k = Math.floor(x);
    const u = x - k;
    const [a, b, c, d] = [-1, 0, 1, 2].map((j) => wrap(p, k + j));
    // Catmull and Rom's cubic.
    return unit(
      [0, 1, 2].map(
        (j) =>
          b[j] +
          (u / 2) *
            (c[j] -
              a[j] +
              u * (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j] + u * (3 * (b[j] - c[j]) + d[j] - a[j]))),
      ) as Place,
    );
  });
  return even(
    list,
    list.map((q, i) => Math.acos(Math.min(1, dot(q, wrap(list, i + 1))))),
  );
}

/** The same curve at n places between which there is always the same share of the weights. */
function even(p: readonly Place[], weights: readonly number[]): Place[] {
  const all = weights.reduce((s, w) => s + w, 0);
  const out: Place[] = [];
  let [k, before] = [0, 0];
  for (let i = 0; i < p.length; i++) {
    const goal = (i / p.length) * all;
    while (before + weights[k] <= goal && k < p.length - 1) before += weights[k++];
    out.push(unit(mix(p[k], wrap(p, k + 1), (goal - before) / (weights[k] || 1))));
  }
  return out;
}

/**
 * A closed string needs curves whose mean is zero. Any curve has it for one observer, who flies along
 * with its waves: to them the sphere is changed by the aberration of starlight. This finds that observer.
 */
export function balance(curve: readonly Place[]): Place[] {
  let p = [...curve];
  for (let turn = 0; turn < 40; turn++) {
    const V = [0, 1, 2].map((k) => p.reduce((s, q) => s + q[k], 0) / p.length) as Place;
    const v2 = dot(V, V);
    if (v2 < 1e-28) break;
    const g = 1 / Math.sqrt(1 - v2);
    const D = p.map((q) => g * (1 - dot(V, q)));
    const seen = p.map((q, i) => {
      const c = ((g - 1) * dot(V, q)) / v2 - g;
      return unit([0, 1, 2].map((k) => (q[k] + c * V[k]) / D[i]) as Place);
    });
    p = even(
      seen,
      seen.map((_, i) => (D[i] + wrap(D, i + 1)) / 2),
    );
  }
  return p;
}

/** What a curve of directions adds up to: the places from which each piece starts, and the last of all. */
function sum(p: readonly Place[], sign: number): Place[] {
  const h = (sign * LENGTH) / p.length;
  const out: Place[] = [[0, 0, 0]];
  for (const q of p) out.push([0, 1, 2].map((k) => out.at(-1)![k] + h * q[k]) as Place);
  // The middle of the string rests at the origin.
  const mean = [0, 1, 2].map(
    (k) => out.slice(0, -1).reduce((s, q, i) => s + (q[k] + out[i + 1][k]) / 2, 0) / p.length,
  );
  return out.map((q) => [q[0] - mean[0], q[1] - mean[1], q[2] - mean[2]]);
}

export interface Cusp {
  t: number;
  s: number;
  /** The direction in which it cracks. */
  n: Place;
}
export interface Loop {
  /** -a' and b'. */
  curves: readonly [Place[], Place[]];
  a: Place[];
  b: Place[];
  cusps: Cusp[];
  /** Angular momentum by the most that a string of this mass can have. */
  spin: number;
}

export function loopOf(first: readonly number[], second: readonly number[]): Loop {
  const curves = [balance(curve(first)), balance(curve(second))] as const;
  const [a, b] = [sum(curves[0], -1), sum(curves[1], 1)];
  // J is the sum of those of the two waves: that of a alone is the area that a sweeps, by a quarter.
  const swept = (p: Place[]) => {
    const J: Place = [0, 0, 0];
    for (let i = 0; i + 1 < p.length; i++) cross(p[i], p[i + 1]).forEach((x, k) => (J[k] += x));
    return J;
  };
  const [Ja, Jb] = [swept(a), swept(b)];
  const J = Math.hypot(...[0, 1, 2].map((k) => (Jb[k] - Ja[k]) / 4));
  return { curves, a, b, cusps: cuspsOf(curves), spin: (J * 4 * Math.PI) / LENGTH ** 2 };
}

const at = (p: readonly Place[], u: number): Place => {
  const n = p.length - 1;
  const x = ((((u / LENGTH) % 1) + 1) % 1) * n;
  const i = Math.min(n - 1, Math.floor(x));
  return mix(p[i], p[i + 1], x - i);
};
/** Where the string is. */
export function place({ a, b }: Loop, t: number, s: number): Place {
  const [p, q] = [at(a, s - t), at(b, s + t)];
  return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
}
/** Its speed, by the speed of light. */
export function speed({ curves: [p, q] }: Loop, t: number, s: number): number {
  const pick = (c: readonly Place[], u: number) =>
    c[Math.floor(((((u / LENGTH) % 1) + 1) % 1) * c.length)];
  const [m, n] = [pick(p, s - t), pick(q, s + t)];
  return Math.hypot(m[0] + n[0], m[1] + n[1], m[2] + n[2]) / 2;
}

/** The crossings of the two curves, between 0 and half a length in time. */
export function cuspsOf([p, q]: readonly [readonly Place[], readonly Place[]]): Cusp[] {
  const n = p.length;
  const out: Cusp[] = [];
  const planes = [p, q].map((c) => c.map((x, i) => cross(x, wrap(c, i + 1))));
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      // Two arcs cross if the ends of each lie on both sides of the plane of the other, and not behind.
      if (dot(p[i], q[j]) < 0.9) continue;
      const [e, f] = [dot(planes[0][i], q[j]), dot(planes[0][i], wrap(q, j + 1))];
      if (e * f > 0 || e === f) continue;
      const [g, h] = [dot(planes[1][j], p[i]), dot(planes[1][j], wrap(p, i + 1))];
      if (g * h > 0 || g === h) continue;
      const [u, v] = [(i + g / (g - h)) * (LENGTH / n), (j + e / (e - f)) * (LENGTH / n)];
      const half = LENGTH / 2;
      const t = ((((v - u) / 2) % half) + half) % half;
      out.push({
        t,
        s: (((v - t) % LENGTH) + LENGTH) % LENGTH,
        n: unit(mix(p[i], wrap(p, i + 1), g / (g - h))),
      });
    }
  return out.sort((x, y) => x.t - y.t);
}
