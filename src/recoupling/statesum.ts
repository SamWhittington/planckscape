/**
 * The sum over all spins on the films of a foam (Turaev and Viro 1992), in the form of Kauffman and
 * Lins as given by Detcherry, Kalfagianni and Yang, 1701.07818, definitions 2.7 to 2.10. The foam
 * fills a closed space of three dimensions; the sum depends on that space and on nothing else.
 */

/** How the parts of a foam lie next to one another; films, borders and corners have numbers. */
export interface Foam {
  cells: number;
  films: number;
  /** Of each border the three films that meet there. */
  borders: readonly (readonly number[])[];
  /** Of each corner between the cells 0 1 2 3: the films 01 02 03 12 13 23, and the borders without each cell. */
  corners: readonly { films: readonly number[]; borders: readonly number[] }[];
}

/** Colours, twice the spins, and what they contribute at the level r and q = exp(i pi root / r). */
class Weights {
  readonly colours: number[];
  /** Weight of a cell: 1 over the sum of the squares of all quantum dimensions. */
  readonly cell: number;
  private readonly f: number[] = [1];
  private readonly n: (k: number) => number;

  /** With `even` spins are whole: the version for rotations instead of spinors, for odd r. */
  constructor(
    readonly r: number,
    root: number,
    even: boolean,
  ) {
    this.n = (k) => Math.sin((root * Math.PI * k) / r) / Math.sin((root * Math.PI) / r);
    for (let k = 1; k < r; k++) this.f.push(this.f[k - 1] * this.n(k));
    this.colours = Array.from({ length: r - 1 }, (_, i) => i).filter((i) => !even || i % 2 === 0);
    this.cell = ((even ? 4 : 2) / r) * Math.sin((root * Math.PI) / r) ** 2;
  }

  fits(i: number, j: number, k: number): boolean {
    const s = i + j + k;
    return s % 2 === 0 && s <= 2 * this.r - 4 && 2 * Math.max(i, j, k) <= s;
  }
  film(i: number): number {
    return (i % 2 ? -1 : 1) * this.n(i + 1);
  }
  border(i: number, j: number, k: number): number {
    const { f } = this;
    const s = (i + j + k) / 2;
    return ((s % 2 ? -1 : 1) * f[s - k] * f[s - i] * f[s - j] * f[s + 1]) / (f[i] * f[j] * f[k]);
  }
  /** The tetrahedral network with these colours on 01 02 03 12 13 23. */
  corner(a: number, b: number, c: number, d: number, e: number, g: number): number {
    const triads = [
      [a, b, d],
      [a, c, e],
      [b, c, g],
      [d, e, g],
    ];
    if (!triads.every(([x, y, z]) => this.fits(x, y, z))) return 0;
    const { f } = this;
    const T = triads.map(([x, y, z]) => (x + y + z) / 2);
    const Q = [(a + g + b + e) / 2, (a + g + c + d) / 2, (b + e + c + d) / 2];
    let sum = 0;
    for (let z = Math.max(...T); z <= Math.min(...Q, this.r - 2); z++)
      sum +=
        ((z % 2 ? -1 : 1) * f[z + 1]) /
        (T.reduce((p, t) => p * f[z - t], 1) * Q.reduce((p, q) => p * f[q - z], 1));
    const up = T.reduce((p, t) => Q.reduce((x, q) => x * f[q - t], p), 1);
    return (up * sum) / [a, b, c, d, e, g].reduce((p, x) => p * f[x], 1);
  }
}

/** A choice of colours, by their places in the list, on the six films of a corner; and what it gives. */
type Choice = readonly [colours: readonly number[], value: number];

/**
 * What the sum has collected when a front has passed some corners of the foam: a value for each spin
 * network on the front, by a number whose digits are the colours of the films that the front cuts.
 */
interface Front {
  films: number[];
  networks: Map<number, number>;
}
interface Step {
  corner: number;
  before: Front;
  /** By the colours of films already known: what those that are new add to the number, and a value. */
  ways: Map<number, [adds: number, value: number, colours: readonly number[]][]>;
  /** The worth of a colour of each film before the step, in the number of the known ones and in the new number. */
  known: number[];
  kept: number[];
}

/** An order of the corners in which the front stays short: the best that greed finds from any start. */
function path(foam: Foam): number[] {
  const all = foam.corners.map(({ films }) => [...new Set(films)]);
  const often = Array<number>(foam.films).fill(0);
  all.flat().forEach((x) => often[x]++);
  let best = { order: [] as number[], cost: Infinity };
  for (let start = 0; start < all.length; start++) {
    const left = [...often];
    const front = new Set<number>();
    const order: number[] = [];
    let cost = 0;
    const length = (c: number) => {
      const next = new Set([...front, ...all[c]]);
      for (const x of all[c]) if (left[x] === 1) next.delete(x);
      return next.size;
    };
    const rest = new Set(all.keys());
    for (let c = start; ;) {
      cost += 2 ** length(c);
      order.push(c);
      rest.delete(c);
      for (const x of all[c])
        if (--left[x]) front.add(x);
        else front.delete(x);
      if (!rest.size || cost >= best.cost) break;
      c = [...rest].reduce((x, y) => (length(y) < length(x) ? y : x));
    }
    if (cost < best.cost) best = { order, cost };
  }
  return best.order;
}

/** Beyond so many networks on the front the sum is given up, and is NaN. */
const MOST = 400_000;

/** Moves the front through the foam, corner by corner, and keeps each step. */
function sweep(foam: Foam, w: Weights): { value: number; steps: Step[] } {
  const { colours } = w;
  const size = colours.length;
  const choices: Choice[] = [];
  const list = (at: number[]) => {
    if (at.length === 6) {
      const value = w.corner(
        ...(at.map((k) => colours[k]) as [number, number, number, number, number, number]),
      );
      if (value !== 0) choices.push([at, value]);
      return;
    }
    // Films 01 02 12 and then 03 13, 23 share borders: what cannot fit is left out early.
    if (at.length === 4 && !w.fits(colours[at[0]], colours[at[1]], colours[at[3]])) return;
    if (at.length === 5 && !w.fits(colours[at[0]], colours[at[2]], colours[at[4]])) return;
    for (let k = 0; k < size; k++) list([...at, k]);
  };
  list([]);
  const left = Array<number>(foam.films).fill(0);
  for (const { films } of foam.corners) for (const x of new Set(films)) left[x]++;
  const seen = { films: new Set<number>(), borders: new Set<number>() };
  const steps: Step[] = [];
  let front: Front = { films: [], networks: new Map([[0, 1]]) };
  for (const c of path(foam)) {
    const corner = foam.corners[c];
    const films = [...new Set(corner.films)];
    const own = films.filter((x) => !seen.films.has(x) && seen.films.add(x));
    // The borders of a corner in the order in which they are given: each lacks one of its cells.
    const sides = [
      [3, 4, 5],
      [1, 2, 5],
      [0, 2, 4],
      [0, 1, 3],
    ].filter((_, i) => !seen.borders.has(corner.borders[i]) && seen.borders.add(corner.borders[i]));
    for (const x of films) left[x]--;
    const next = [...new Set([...front.films, ...films])].filter((x) => left[x]);
    const worth = (x: number) => (next.includes(x) ? size ** next.indexOf(x) : 0);
    const shared = films.filter((x) => front.films.includes(x));
    const ways: Step['ways'] = new Map();
    for (const [at, corner_] of choices) {
      // A film that the corner meets twice has one colour.
      if (corner.films.some((x, i) => at[i] !== at[corner.films.indexOf(x)])) continue;
      const colour = (x: number) => at[corner.films.indexOf(x)];
      const value = sides.reduce(
        (v, side) => v / w.border(...(side.map((i) => colours[at[i]]) as [number, number, number])),
        own.reduce((v, x) => v * w.film(colours[colour(x)]), corner_),
      );
      const key = shared.reduce((n, x, i) => n + colour(x) * size ** i, 0);
      const adds = own.reduce((n, x) => n + colour(x) * worth(x), 0);
      ways.set(key, [...(ways.get(key) ?? []), [adds, value, at]]);
    }
    const step: Step = {
      corner: c,
      before: front,
      ways,
      known: front.films.map((x) => (shared.includes(x) ? size ** shared.indexOf(x) : 0)),
      kept: front.films.map(worth),
    };
    steps.push(step);
    const networks = new Map<number, number>();
    for (const [network, amount] of front.networks) {
      const [key, base] = digits(network, size, step);
      for (const [adds, value] of ways.get(key) ?? [])
        networks.set(base + adds, (networks.get(base + adds) ?? 0) + amount * value);
    }
    if (networks.size > MOST) return { value: NaN, steps };
    front = { films: next, networks };
  }
  return { value: (front.networks.get(0) ?? 0) * w.cell ** foam.cells, steps };
}

/** The part of a network that a corner knows, as a number, and the part that stays on the front. */
function digits(network: number, size: number, { known, kept }: Step): [number, number] {
  let [key, base] = [0, 0];
  for (let i = 0, n = network; i < known.length; i++) {
    const rest = Math.floor(n / size);
    const k = n - rest * size;
    key += k * known[i];
    base += k * kept[i];
    n = rest;
  }
  return [key, base];
}

/** The sum over all spins, as it is defined. */
export const plainSum = (foam: Foam, r: number, root = 1, even = false): number =>
  sweep(foam, new Weights(r, root, even)).value;

/**
 * The same number, sooner: for odd r it is that for r = 3 times the sum over whole spins only
 * (1701.07818, theorem 2.9).
 */
export const turaevViro = (foam: Foam, r: number, root = 1): number =>
  r % 2 && r > 3
    ? plainSum(foam, 3, root) * plainSum(foam, r, root, true)
    : plainSum(foam, r, root);

/**
 * One choice of spins on all films (as colours 2j), drawn with the probability that the sum gives it.
 * Of the few choices with a negative amplitude none is drawn. `random` gives numbers from 0 to 1.
 */
export function drawSpins(foam: Foam, r: number, random: () => number): number[] {
  const draw = (w: Weights): number[] => {
    const size = w.colours.length;
    const chosen = Array<number>(foam.films).fill(0);
    let network = 0;
    // Backwards: among all ways to the network that the front carries now, one is drawn.
    for (const step of sweep(foam, w).steps.reverse()) {
      const ways: { from: number; odds: number; colours: readonly number[] }[] = [];
      for (const [from, amount] of step.before.networks) {
        const [key, base] = digits(from, size, step);
        for (const [adds, value, colours] of step.ways.get(key) ?? [])
          if (base + adds === network)
            ways.push({ from, odds: Math.max(0, amount * value), colours });
      }
      let left = random() * ways.reduce((x, y) => x + y.odds, 0);
      const way = ways.find((x) => (left -= x.odds) < 0) ?? ways[0];
      foam.corners[step.corner].films.forEach((x, i) => (chosen[x] = way.colours[i]));
      network = way.from;
    }
    return chosen.map((k) => w.colours[k]);
  };
  if (r % 2 === 0 || r === 3) return draw(new Weights(r, 1, false));
  // For odd r a choice is one of whole spins and one for r = 3, which turns some spins j into r/2 - 1 - j.
  const [whole, half] = [draw(new Weights(r, 1, true)), draw(new Weights(3, 1, false))];
  return whole.map((i, k) => (half[k] ? r - 2 - i : i));
}
