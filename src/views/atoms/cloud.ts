/**
 * Atoms of spacetime in 1 + 1 dimensions, in the light coordinates u = t + x and v = t - x, with one atom
 * in each unit of area du dv on average: a lattice, and a cloud thrown at random (Poisson). A boost
 * stretches u and shrinks v. The cloud is made cell by cell from the numbers of the cell, so that atoms
 * which leave the picture are the same when they come back.
 */
export type Atom = readonly [u: number, v: number];

/** A number between 0 and 1 for each cell and each question about it. */
function chance(i: number, j: number, k: number): number {
  let h = Math.imul(i, 0x9e3779b1) ^ Math.imul(j, 0x85ebca77) ^ Math.imul(k + 1, 0xc2b2ae3d);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32;
}

/** The atoms of the cloud in a box of light coordinates. */
export function cloud(u0: number, u1: number, v0: number, v1: number): Atom[] {
  const out: Atom[] = [];
  for (let i = Math.floor(u0); i < u1; i++)
    for (let j = Math.floor(v0); j < v1; j++) {
      // How many: Poisson's law with the mean 1.
      const x = chance(i, j, 0);
      let [n, p, sum] = [0, Math.exp(-1), Math.exp(-1)];
      while (x > sum && n < 12) sum += p /= ++n;
      for (let k = 0; k < n; k++) {
        const [u, v] = [i + chance(i, j, 2 * k + 1), j + chance(i, j, 2 * k + 2)];
        if (u >= u0 && u < u1 && v >= v0 && v < v1) out.push([u, v]);
      }
    }
  return out;
}

/** Another throw of the same cloud: a part of it that lies far away. */
export const thrown =
  (seed: number): Set =>
  (u0, u1, v0, v1) => {
    const far = 5000 * (seed - 1);
    return cloud(u0 + far, u1 + far, v0, v1).map(([u, v]) => [u - far, v]);
  };

/** Distance of neighbours in the lattice, at which it is as dense as the cloud. */
const A = Math.SQRT1_2;
/** The atoms of the lattice, whose rows are at rest, in a box of light coordinates. */
export function lattice(u0: number, u1: number, v0: number, v1: number): Atom[] {
  const out: Atom[] = [];
  // t = (u + v) / 2 and x = (u - v) / 2 are whole multiples of A.
  for (let n = Math.ceil((u0 + v0) / (2 * A)); n * A <= (u1 + v1) / 2; n++) {
    const t = n * A;
    const from = Math.max(u0 - t, t - v1);
    const to = Math.min(u1 - t, t - v0);
    for (let m = Math.ceil(from / A); m * A < to; m++)
      if (m * A >= from) out.push([t + m * A, t - m * A]);
  }
  return out;
}

export type Set = typeof cloud;

/** What an observer sees who flies along with this rapidity, in a diamond of this size round the middle. */
export function seen(atoms: Set, rapidity: number, size: number): Atom[] {
  const f = Math.exp(rapidity);
  return atoms(-size / f, size / f, -size * f, size * f).map(([u, v]) => [u * f, v / f]);
}

/** The share of diamonds of this area, upright for the moving observer, that hold no atom at all. */
export function empty(atoms: Set, rapidity: number, area: number, tries = 3000): number {
  const f = Math.exp(rapidity);
  const [a, b] = [Math.sqrt(area) / f, Math.sqrt(area) * f];
  let none = 0;
  for (let i = 0; i < tries; i++) {
    const [u, v] = [((i * 0.7548776662466927) % 1) * 97, ((i * 0.5698402909980532) % 1) * 89];
    if (!atoms(u, u + a, v, v + b).length) none++;
  }
  return none / tries;
}

/** Whether one is before another, so that something at most as fast as light could go from it to there. */
export const before = (p: Atom, q: Atom): boolean =>
  p[0] <= q[0] + 1e-9 && p[1] <= q[1] + 1e-9 && p[0] + p[1] < q[0] + q[1] - 1e-9;
/** Those with which an atom is linked: before or after it, with nothing in between. */
export function links(p: Atom, all: readonly Atom[]): Atom[] {
  const out: Atom[] = [];
  for (const [less, more] of [
    [(q: Atom) => before(p, q), (q: Atom, r: Atom) => before(r, q)],
    [(q: Atom) => before(q, p), (q: Atom, r: Atom) => before(q, r)],
  ] as const) {
    const side = all.filter(less);
    for (const q of side) if (!side.some((r) => r !== q && more(q, r))) out.push(q);
  }
  return out;
}
