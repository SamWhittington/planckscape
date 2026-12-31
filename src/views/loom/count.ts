/**
 * Numbers of surfaces that are sewn from pairs of pants. A theory gives a number to each pair of pants
 * whose three cuffs carry labels, and a weight to each label on a seam; one sums over the labels of all
 * seams. All in whole numbers and fractions.
 */
import { fraction, over, plus, times, type Fraction } from './fraction';

/** For each cuff, three to a pair of pants, the cuff that it is sewn to, or −1. */
export type Joins = readonly number[];

export interface Theory {
  labels: number;
  pants(a: number, b: number, c: number): bigint;
  seam(a: number): bigint;
  /** What the label is when it is seen from the other side. */
  other(a: number): number;
  /** The weight of a label on an open end. */
  end(a: number): bigint;
}

/** The sum over all labels, pants by pants: only the cuffs that are still to be sewn are kept. */
export function contract(theory: Theory, joins: Joins): bigint {
  const labels = Array.from({ length: theory.labels }, (_, a) => a);
  let open: number[] = [];
  let sums = new Map<string, bigint>([['', 1n]]);
  for (let p = 0; p < joins.length; p += 3) {
    const cuffs = [p, p + 1, p + 2];
    const still = [...open, ...cuffs].filter((c) => joins[c] >= p + 3);
    const next = new Map<string, bigint>();
    for (const [key, sum] of sums) {
      const before = new Map(open.map((c, i) => [c, Number(key.split(',')[i])]));
      const fill = (i: number, known: Map<number, number>, weight: bigint): void => {
        if (!weight) return;
        if (i === 3) {
          const [a, b, c] = cuffs.map((x) => known.get(x)!);
          const w = weight * theory.pants(a, b, c);
          const to = still.map((x) => known.get(x)).join(',');
          if (w) next.set(to, (next.get(to) ?? 0n) + w);
          return;
        }
        const partner = known.get(joins[cuffs[i]]);
        if (partner !== undefined)
          return fill(
            i + 1,
            new Map(known).set(cuffs[i], theory.other(partner)),
            weight * theory.seam(partner),
          );
        for (const a of labels)
          fill(
            i + 1,
            new Map(known).set(cuffs[i], a),
            joins[cuffs[i]] < 0 ? weight * theory.end(a) : weight,
          );
      };
      fill(0, before, sum);
    }
    open = still;
    sums = next;
  }
  return [...sums.values()].reduce((a, b) => a + b, 0n);
}

/** Verlinde's rule for SU(2) at the level k; the label is twice the spin, and all ends carry `spin`. */
export const blocks = (k: number, spin: number): Theory => ({
  labels: k + 1,
  pants: (a, b, c) =>
    (a + b + c) % 2 === 0 && a + b + c <= 2 * k && 2 * Math.max(a, b, c) <= a + b + c ? 1n : 0n,
  seam: () => 1n,
  other: (a) => a,
  end: (a) => (a === spin ? 1n : 0n),
});
/** The same from genus and ends alone: a sum over the squares of the S-matrix. */
export function verlinde(k: number, spin: number, genus: number, ends: number): number {
  const S = (i: number, j: number) =>
    Math.sqrt(2 / (k + 2)) * Math.sin((Math.PI * (i + 1) * (j + 1)) / (k + 2));
  let sum = 0;
  for (let j = 0; j <= k; j++) sum += S(0, j) ** (2 - 2 * genus - ends) * S(spin, j) ** ends;
  return sum;
}

/** Finite groups by permutations that generate them, and the dimensions of their representations. */
export const GROUPS = {
  S3: { name: 'S₃', by: ['102', '120'], dimensions: [1, 1, 2] },
  D4: { name: 'D₄', by: ['1230', '2103'], dimensions: [1, 1, 1, 1, 2] },
  Q8: { name: 'Q₈', by: ['12305674', '47652103'], dimensions: [1, 1, 1, 1, 2] },
  A4: { name: 'A₄', by: ['1203', '1032'], dimensions: [1, 1, 1, 3] },
  S4: { name: 'S₄', by: ['1230', '1023'], dimensions: [1, 1, 2, 3, 3] },
  A5: { name: 'A₅', by: ['12340', '12034'], dimensions: [1, 3, 3, 4, 5] },
};
export type Group = keyof typeof GROUPS;

/** A cuff carries the class of the holonomy round it. */
export interface Classes extends Theory {
  order: number;
}
const made = new Map<Group, Classes>();
export function classes(name: Group): Classes {
  const known = made.get(name);
  if (known) return known;
  const { by } = GROUPS[name];
  const after = (p: string, q: string) => [...p].map((x) => q[Number(x)]).join('');
  const list = [[...by[0]].map((_, i) => i).join('')];
  for (const p of list) for (const q of by) if (!list.includes(after(p, q))) list.push(after(p, q));
  const back = new Map(list.map((p) => [p, list.find((q) => after(p, q) === list[0])!]));
  const kind = new Map<string, number>();
  const sizes: number[] = [];
  for (const p of list) {
    if (kind.has(p)) continue;
    const all = new Set(list.map((h) => after(after(back.get(h)!, p), h)));
    for (const q of all) kind.set(q, sizes.length);
    sizes.push(all.size);
  }
  // How many x, y, z of three classes have the product 1.
  const n = sizes.length;
  const triples = new Float64Array(n ** 3);
  for (const x of list)
    for (const y of list)
      triples[(kind.get(x)! * n + kind.get(y)!) * n + kind.get(back.get(after(x, y))!)!]++;
  const order = list.length;
  const theory: Classes = {
    order,
    labels: n,
    // The ways to join three circles with these holonomies to one point.
    pants: (a, b, c) =>
      BigInt(
        Math.round((triples[(a * n + b) * n + c] / (sizes[a] * sizes[b] * sizes[c])) * order ** 2),
      ),
    seam: (a) => BigInt(sizes[a]),
    other: (a) => kind.get(back.get(list.find((p) => kind.get(p) === a)!)!)!,
    end: (a) => BigInt(sizes[a]),
  };
  made.set(name, theory);
  return theory;
}
/** Homomorphisms from the fundamental group of a connected surface, counted over its seams. */
export function homomorphisms(name: Group, joins: Joins): bigint {
  const theory = classes(name);
  const ends = joins.filter((j) => j < 0).length;
  const seams = (joins.length - ends) / 2;
  return (
    (contract(theory, joins) * BigInt(theory.order)) / BigInt(theory.order) ** BigInt(seams + ends)
  );
}
/** The same from the genus alone, by Frobenius; a surface with ends has a free group. Closed ones have genus 2 or more. */
export function frobenius(name: Group, genus: number, ends: number): bigint {
  const order = BigInt(classes(name).order);
  if (ends) return order ** BigInt(2 * genus + ends - 1);
  return GROUPS[name].dimensions.reduce(
    (sum, d) => sum + (order / BigInt(d)) ** BigInt(2 * genus - 2) * order,
    0n,
  );
}

/** ζ(2n)/π²ⁿ (1 − 2¹⁻²ⁿ), the numbers of Mirzakhani's recursion. */
const zeta: Fraction[] = [fraction(-1n, 2n), fraction(1n, 6n)];
function weight(n: number): Fraction {
  for (let m = zeta.length; m <= n; m++) {
    let sum = fraction(0n);
    for (let k = 1; k < m; k++) sum = plus(sum, times(zeta[k], zeta[m - k]));
    zeta.push(times(sum, fraction(2n, BigInt(2 * m + 1))));
  }
  return times(zeta[n], fraction(2n ** BigInt(2 * n) - 2n, 2n ** BigInt(2 * n)));
}
const known = new Map<string, Fraction>();
/**
 * Coefficients of Weil-Petersson volumes: V(2x) = Σ [d] π^(2(3g − 3 + n − |d|)) Π xᵢ^(2dᵢ)/(2dᵢ + 1)!, by
 * Mirzakhani's recursion in the form of 1012.2167, section 3.
 */
function coefficient(g: number, d: readonly number[]): Fraction {
  const n = d.length;
  const left = 3 * g - 3 + n - d.reduce((a, b) => a + b, 0);
  if (g < 0 || n < 1 || 2 * g - 2 + n <= 0 || left < 0 || d.some((x) => x < 0)) return fraction(0n);
  if (g === 0 && n === 3) return fraction(1n);
  // A torus with one end can always be turned over, so each counts for a half.
  if (g === 1 && n === 1) return d[0] ? fraction(1n, 2n) : fraction(1n, 12n);
  const sorted = [...d].sort((a, b) => b - a);
  const key = `${g}:${sorted}`;
  const old = known.get(key);
  if (old) return old;
  const [first, ...rest] = sorted;
  let sum = fraction(0n);
  const add = (l: number, factor: number, x: Fraction) => {
    if (x[0]) sum = plus(sum, times(times(weight(l), fraction(BigInt(factor))), x));
  };
  for (let l = 0; l <= left; l++) {
    rest.forEach((dj, j) =>
      add(
        l,
        8 * (2 * dj + 1),
        coefficient(g, [first + dj + l - 1, ...rest.filter((_, i) => i !== j)]),
      ),
    );
    for (let a = 0; a <= l + first - 2; a++) {
      const b = l + first - 2 - a;
      add(l, 16, coefficient(g - 1, [a, b, ...rest]));
      for (let part = 0; part < 2 ** rest.length; part++) {
        const [one, two] = [1, 0].map((bit) => rest.filter((_, i) => ((part >> i) & 1) === bit));
        for (let h = 0; h <= g; h++) {
          // A piece without a hyperbolic shape does not count, and then the other is the whole again.
          if (2 * (g - h) - 1 + two.length <= 0) continue;
          const x = coefficient(h, [a, ...one]);
          if (x[0]) add(l, 16, times(x, coefficient(g - h, [b, ...two])));
        }
      }
    }
  }
  known.set(key, sum);
  return sum;
}
/** The volume of all hyperbolic shapes of a surface whose ends are cusps: this times π to the power 2(3g − 3 + n). */
export function cusped(g: number, n: number): Fraction {
  if (n) return coefficient(g, Array<number>(n).fill(0));
  // The dilaton equation: V(g, 0) is the slope of V(g, 1) at the length 2πi.
  let sum = fraction(0n);
  let factorial = 1n;
  for (let d = 0; d <= 3 * g - 2; d++) {
    factorial *= d ? BigInt(2 * d * (2 * d + 1)) : 1n;
    if (d) {
      const c = over(coefficient(g, [d]), fraction(factorial * 4n ** BigInt(d)));
      sum = plus(sum, times(c, fraction(BigInt(2 * d) * (-4n) ** BigInt(d - 1))));
    }
  }
  return over(sum, fraction(BigInt(2 * g - 2)));
}
/** The volume where the ends have these lengths. */
export function volume(g: number, lengths: readonly number[]): number {
  const most = 3 * g - 3 + lengths.length;
  const value = ([p, q]: Fraction) => Number(p) / Number(q);
  if (!lengths.length) return value(cusped(g, 0)) * Math.PI ** (2 * most);
  let sum = 0;
  const go = (d: number[], product: number, left: number): void => {
    const x = lengths[d.length];
    if (x === undefined) {
      sum += value(coefficient(g, d)) * product * Math.PI ** (2 * left);
      return;
    }
    for (let k = 0, term = 1; k <= left; k++) {
      go([...d, k], product * term, left - k);
      term *= (x / 2) ** 2 / ((2 * k + 2) * (2 * k + 3));
    }
  };
  go([], 1, most);
  return sum;
}

/** Baby universes: with q = exp(2S₀) all surfaces that end on one set of circles weigh this together. */
export const universe = (q: number): Fraction => fraction(BigInt(q * q), BigInt(q - 1));
/** The sum over all surfaces with n ends, by the sets into which they join the ends. */
export function surfaces(q: number, n: number): Fraction {
  // Row n of Stirling's numbers: ways to sort n ends into k sets.
  let row = [1n];
  for (let i = 1; i <= n; i++)
    row = Array.from({ length: i + 1 }, (_, k) => BigInt(k) * (row[k] ?? 0n) + (row[k - 1] ?? 0n));
  let power = fraction(1n);
  return row.reduce((sum, s) => {
    const next = plus(sum, times(fraction(s), power));
    power = times(power, universe(q));
    return next;
  }, fraction(0n));
}
/** The mean of dⁿ where the dimension d is drawn after Poisson with the mean λ. */
export function poisson(lambda: number, n: number): number {
  let sum = 0;
  for (let d = 0, p = Math.exp(-lambda); d < 40 + 6 * lambda; p *= lambda / ++d) sum += p * d ** n;
  return sum;
}
