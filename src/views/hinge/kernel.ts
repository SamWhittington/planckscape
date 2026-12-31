/**
 * 4-simplices glued round one triangle, in the quantum theory of flat SU(2) connections in four dimensions
 * (BF theory). Their amplitude is a sum over the spin b of the hidden triangle, whose terms are found here
 * exactly. All other triangles have the whole spin j, and the boundary is a coherent state of n 4-simplices
 * that stand round the triangle with a gap, the deficit angle.
 *
 * One 4-simplex is a ring of five 6j symbols (Barrett, Fairbairn and Hellmann 0912.4907), cut open at the
 * two tetrahedra that it shares with its neighbours; so round the hinge there is a trace of n equal matrices.
 */

/** How the boundary looks: everything follows from the angle at the hinge inside one 4-simplex. */
export function shape(n: number, deficit: number) {
  const angle = (2 * Math.PI - deficit) / n;
  const s = Math.sin(angle / 2) ** 2;
  /** The square of the hinge's edges, where the edges to the outer corners are 1 and all outer areas equal. */
  const edge2 = (4 * s) / (1 + (4 * s) / 3);
  const r = 2 - edge2;
  return {
    angle,
    edge2,
    /** The area of the hinge in units of the others. */
    area: Math.sqrt((0.75 * edge2) / (1 - edge2 / 4)),
    /** The shape of an outer tetrahedron: a complex cross-ratio of the normals to its faces. */
    z: [1 - r * r, r * Math.sqrt(4 - r * r)] as const,
  };
}

const FACT = [1];
for (let i = 1; i < 171; i++) FACT.push(FACT[i - 1] * i);
const triangle = (a: number, b: number, c: number) =>
  Math.sqrt((FACT[a + b - c] * FACT[a - b + c] * FACT[b + c - a]) / FACT[a + b + c + 1]);

/** Wigner's 6j symbol of whole spins {a b c; d e f}, by Racah's sum: good to 10 digits up to spins of 40. */
export function sixj(a: number, b: number, c: number, d: number, e: number, f: number): number {
  const low = [a + b + c, a + e + f, d + b + f, d + e + c];
  const high = [a + b + d + e, b + c + e + f, a + c + d + f];
  const [from, to] = [Math.max(...low), Math.min(...high)];
  const fits = (x: number, y: number, z: number) => z >= Math.abs(x - y) && z <= x + y;
  if (!fits(a, b, c) || !fits(a, e, f) || !fits(d, b, f) || !fits(d, e, c)) return 0;
  let term =
    triangle(a, b, c) * triangle(a, e, f) * triangle(d, b, f) * triangle(d, e, c) * FACT[from + 1];
  for (const x of low) term /= FACT[from - x];
  for (const x of high) term /= FACT[x - from];
  let sum = 0;
  for (let t = from; t <= to; t++) {
    sum += t % 2 ? -term : term;
    term *=
      ((t + 2) * (high[0] - t) * (high[1] - t) * (high[2] - t)) /
      ((t + 1 - low[0]) * (t + 1 - low[1]) * (t + 1 - low[2]) * (t + 1 - low[3]));
  }
  return sum;
}

/** A complex matrix, row by row. */
interface Matrix {
  re: Float64Array;
  im: Float64Array;
}
const matrix = (d: number): Matrix => ({
  re: new Float64Array(d * d),
  im: new Float64Array(d * d),
});
function times(a: Matrix, b: Matrix, d: number): Matrix {
  const c = matrix(d);
  for (let i = 0; i < d; i++)
    for (let k = 0; k < d; k++) {
      const [x, y] = [a.re[i * d + k], a.im[i * d + k]];
      if (x === 0 && y === 0) continue;
      for (let m = 0; m < d; m++) {
        const [u, v] = [b.re[k * d + m], b.im[k * d + m]];
        c.re[i * d + m] += x * u - y * v;
        c.im[i * d + m] += x * v + y * u;
      }
    }
  return c;
}

/** The 6j symbols {i b x; k j j} for all i and k up to 2j, for the spin j: [b][x]. */
const tables = (j: number): Float64Array[][] =>
  Array.from({ length: 3 * j + 1 }, (_, b) =>
    Array.from({ length: 3 * j + 1 }, (_, x) => {
      const d = 2 * j + 1;
      return Float64Array.from({ length: d * d }, (_, at) =>
        sixj(Math.floor(at / d), b, x, at % d, j, j),
      );
    }),
  );
let known: { j: number; six: Float64Array[][] } | undefined;

/**
 * The coherent state of an outer tetrahedron with four spins j, in the basis of the spin i to which two of
 * them couple: the Legendre function P_i at the shape z, times (2i + 1) (2j)!^2 / ((2j - i)! (2j + i + 1)!).
 */
export function tetrahedron(j: number, [x, y]: readonly [number, number]): [number, number][] {
  const out: [number, number][] = [];
  let [p, q, u, v] = [0, 0, 1, 0];
  let weight = 1 / (2 * j + 1);
  for (let i = 0; i <= 2 * j; i++) {
    out.push([(2 * i + 1) * weight * u, (2 * i + 1) * weight * v]);
    const [a, b] = [(2 * i + 1) / (i + 1), i / (i + 1)];
    [p, q, u, v] = [u, v, a * (x * u - y * v) - b * p, a * (x * v + y * u) - b * q];
    weight *= (2 * j - i) / (2 * j + i + 2);
  }
  return out;
}

/** The matrices of one 4-simplex between its two inner tetrahedra, one for each spin b of the hinge. */
export function simplex(j: number, z: readonly [number, number]): Matrix[] {
  if (known?.j !== j) known = { j, six: tables(j) };
  const { six } = known;
  const d = 2 * j + 1;
  const near = tetrahedron(j, z);
  const far = tetrahedron(j, [-z[0], z[1]]);
  // Round the outside of the ring: three 6j symbols and two tetrahedra.
  const rounds = six[j].map((s) => {
    const a = matrix(d);
    const f = { re: s, im: new Float64Array(d * d) };
    for (let i = 0; i < d; i++)
      for (let k = 0; k < d; k++) {
        a.re[i * d + k] = s[i * d + k] * near[k][0];
        a.im[i * d + k] = s[i * d + k] * near[k][1];
      }
    return times(times(a, a, d), f, d);
  });
  return six.map((row, b) => {
    const m = matrix(d);
    const [lo, hi] = [Math.abs(b - j), Math.min(2 * j, b + j)];
    row.forEach((s, x) => {
      const r = rounds[x];
      for (let i = lo; i <= hi; i++)
        for (let k = i; k <= hi; k++) {
          let [u, v] = [0, 0];
          for (let e = 0; e < d; e++) {
            const w = s[e * d + i] * s[e * d + k];
            u += w * far[e][0];
            v += w * far[e][1];
          }
          const [p, q] = [r.re[i * d + k], r.im[i * d + k]];
          m.re[i * d + k] += (2 * x + 1) * (u * p - v * q);
          m.im[i * d + k] += (2 * x + 1) * (u * q + v * p);
        }
    });
    for (let i = lo; i <= hi; i++)
      for (let k = i; k <= hi; k++) {
        const [u, v] = [m.re[i * d + k], m.im[i * d + k]];
        // The weight with which tetrahedra are glued.
        const glue = (l: number) => (l % 2 ? -1 : 1) * (2 * l + 1);
        [m.re[i * d + k], m.im[i * d + k]] = [u * glue(k), v * glue(k)];
        [m.re[k * d + i], m.im[k * d + i]] = [u * glue(i), v * glue(i)];
      }
    return m;
  });
}

export interface Sum {
  /** The terms, one for each spin b of the hinge from 0 on; the sizes of all add up to 1. They are real. */
  terms: number[];
  /** What is left when all are added. */
  sum: number;
}

const signs = new Map<string, number>();

/**
 * The sum over the spin of the hinge. All terms have one phase, which belongs to the boundary state and can
 * be chosen: here so that the terms are real, and that what is left over is positive where space is flat.
 */
export function around(n: number, j: number, deficit: number, sign = signOf(n, j)): Sum {
  const { z, edge2 } = shape(n, deficit);
  const d = 2 * j + 1;
  const phase = -2 * j * n * Math.asin(1 - edge2 / 2);
  const [c, s] = [Math.cos(phase), Math.sin(phase)];
  const all = simplex(j, z).map((m, b) => {
    let power = m;
    for (let k = 1; k < n; k++) power = times(power, m, d);
    let [re, im] = [0, 0];
    for (let i = 0; i < d; i++) {
      re += power.re[i * d + i];
      im += power.im[i * d + i];
    }
    return (2 * b + 1) * (re * c - im * s);
  });
  const size = sign * all.reduce((x, a) => x + Math.abs(a), 0);
  return { terms: all.map((a) => a / size), sum: all.reduce((x, a) => x + a, 0) / size };
}
function signOf(n: number, j: number): number {
  const key = `${n} ${j}`;
  const sign = signs.get(key) ?? Math.sign(around(n, j, 0, 1).sum);
  signs.set(key, sign);
  return sign;
}

/** The size of the amplitude of one 4-simplex with ten equal spins and the shape of the regular one. */
export function regular(j: number): number {
  const z = [0, Math.sqrt(3)] as const;
  const inner = tetrahedron(j, z);
  const d = 2 * j + 1;
  let [re, im] = [0, 0];
  const m = simplex(j, z)[j];
  for (let i = 0; i < d; i++)
    for (let k = 0; k < d; k++) {
      const [u, v] = [m.re[i * d + k], m.im[i * d + k]];
      const [a, b] = [inner[i], inner[k].map((x) => (x * (k % 2 ? -1 : 1)) / (2 * k + 1))];
      const [p, q] = [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
      re += u * p - v * q;
      im += u * q + v * p;
    }
  return (2 / 3) ** (10 * j) * Math.hypot(re, im);
}

/**
 * The amplitude for a fixed holonomy, that is, if a frame carried once round the hinge comes back turned by
 * this angle. The spins b are its Fourier components, so the sum over them asks for no turn at all.
 */
export const turned = (terms: readonly number[], angle: number): number =>
  terms.reduce((x, a, b) => {
    const s = (2 * b + 1) * Math.sin(angle / 2);
    return x + (Math.abs(s) < 1e-9 ? a : (a * Math.sin((b + 0.5) * angle)) / s);
  }, 0);
