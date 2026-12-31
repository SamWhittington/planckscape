/**
 * Double-scaled SYK: the partition function at the inverse temperature beta is a sum over all ways to join
 * points on a circle by chords, each crossing weighing q = exp(-lambda) (Berkooz, Isachenkov, Narovlansky and
 * Torrents 1811.02584; conventions of 2208.07032). Between two points the number of chords times lambda is a
 * length. This throws diagrams exactly, without any Markov chain, and knows their exact mean.
 */
export interface Heat {
  /** -ln q. */
  lambda: number;
  /** Inverse temperature by the strength of the coupling, beta J. */
  beta: number;
}
/** Two places on the circle, as shares of a whole turn. */
export type Chord = readonly [number, number];

/** Square roots of [n]_q = (1 - q^n) / (1 - q). */
function roots(lambda: number, n: number): Float64Array {
  return Float64Array.from({ length: n + 1 }, (_, k) =>
    Math.sqrt(Math.expm1(-lambda * k) / Math.expm1(-lambda)),
  );
}

/** Speed v of the classical solution: beta J = pi v / cos(pi v / 2). */
export function classical(beta: number): number {
  let [a, b] = [0, 1];
  for (let i = 0; i < 60; i++) {
    const v = (a + b) / 2;
    if ((Math.PI * v) / Math.cos((Math.PI * v) / 2) < beta) a = v;
    else b = v;
  }
  return a;
}
/** The length between two points a share t of the circle apart, for lambda to 0. */
export const curved = (v: number, t: number): number =>
  2 * Math.log(Math.cos(Math.PI * v * (0.5 - t)) / Math.cos((Math.PI * v) / 2));

/** The exact mean of the length, for points 0, 1 / n, 2 / n ... of the circle apart. */
export function mean({ lambda, beta }: Heat, n: number): number[] {
  const size = Math.ceil((12 + 2 * Math.log(1 + beta)) / lambda + 40);
  const b = roots(lambda, size + 1);
  // exp(s T) on the state without chords, step by step; all numbers are positive, and only ratios count.
  const s = beta / Math.sqrt(lambda) / n;
  const steps = Math.max(1, Math.ceil((2 * s) / Math.sqrt(-Math.expm1(-lambda))));
  let state = new Float64Array(size + 2);
  state[0] = 1;
  const all = [state];
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < steps; k++) {
      let term = state.slice();
      const sum = state.slice();
      for (let j = 1; j < 24; j++) {
        const next = new Float64Array(size + 2);
        const f = s / steps / j;
        for (let m = 0; m <= size; m++)
          next[m] = f * ((m ? b[m] * term[m - 1] : 0) + b[m + 1] * term[m + 1]);
        term = next;
        let most = 0;
        for (let m = 0; m <= size; m++) {
          sum[m] += term[m];
          most = Math.max(most, term[m]);
        }
        if (most < 1e-17 * sum[0]) break;
      }
      const top = sum.reduce((x, y) => Math.max(x, y), 0);
      state = sum.map((x) => x / top);
    }
    all.push(state);
  }
  return all.map((x, i) => {
    const y = all[n - i];
    let [up, down] = [0, 0];
    for (let m = 0; m <= size; m++) {
      up += m * x[m] * y[m];
      down += x[m] * y[m];
    }
    return (lambda * up) / down;
  });
}

/** Throws diagrams for one temperature: each a list of chords. */
export class Thrower {
  /** The probabilities, added up, of 0, 1, 2 ... chords. */
  private readonly law: Float64Array;
  private readonly table: Float32Array[];
  private readonly b: Float64Array;
  private readonly q: number;

  constructor(heat: Heat) {
    const { lambda, beta } = heat;
    this.q = Math.exp(-lambda);
    const v = classical(beta);
    const middle = ((2 * beta) / lambda) * Math.sin((Math.PI * v) / 2);
    const most = 2 * Math.ceil((middle + 9 * Math.sqrt(middle) + 24) / 2);
    const high = Math.min(most, Math.ceil((12 + 2 * Math.log(1 + beta)) / lambda + 40));
    this.b = roots(lambda, high + 4);
    const b = this.b;
    // R[m][n]: how much more weight there is, with m steps to go, at the height n + 2 than at n.
    this.table = [new Float32Array(high + 3)];
    for (let m = 1; m <= most; m++) {
      const [old, now] = [this.table[m - 1], new Float32Array(high + 3)];
      for (let n = m & 1; n <= Math.min(high, m - 2); n += 2)
        now[n] = (b[n + 3] * old[n + 1] + b[n + 2]) / (b[n + 1] + (n ? b[n] / old[n - 1] : 0));
      this.table.push(now);
    }
    // ln of (beta^2 / lambda)^k m_2k / (2k)!, from the ratios.
    const logs = [0];
    for (let k = 1; 2 * k <= most; k++) {
      const ratio = b[1] * (b[2] * this.table[2 * k - 2][0] + b[1]);
      logs.push(logs[k - 1] + Math.log((ratio * beta * beta) / lambda / ((2 * k - 1) * (2 * k))));
    }
    const top = Math.max(...logs);
    let sum = 0;
    this.law = Float64Array.from(logs, (x) => (sum += Math.exp(x - top)));
  }

  throw(chance: () => number): Chord[] {
    const goal = chance() * this.law.at(-1)!;
    let k = this.law.findIndex((x) => x > goal);
    if (k < 0) k = this.law.length - 1;
    const times = Float64Array.from({ length: 2 * k }, chance).sort();
    const open: number[] = [];
    const out: Chord[] = [];
    for (let i = 0; i < 2 * k; i++) {
      const [left, n] = [2 * k - i - 1, open.length];
      const up =
        n === 0 ? 1 : left <= n ? (left < n + 1 ? 0 : 1) : this.b[n + 1] * this.table[left][n - 1];
      const down = n === 0 ? 0 : this.b[n];
      if (n === 0 || (left > n && chance() * (up + down) < up)) {
        open.push(times[i]);
        continue;
      }
      // Of the open chords the one that is j-th from the last is closed with the weight q^j: it crosses j.
      const x = chance() * -Math.expm1(n * Math.log(this.q));
      const j = Math.min(n - 1, Math.floor(Math.log1p(-x) / Math.log(this.q)));
      out.push([open[n - 1 - j], times[i]]);
      open.splice(n - 1 - j, 1);
    }
    return out;
  }
}

/** How many chords separate two places on the circle. */
export function between(chords: readonly Chord[], from: number, to: number): number {
  const [a, b] = from < to ? [from, to] : [to, from];
  let n = 0;
  for (const [x, y] of chords) if ((x > a && x < b) !== (y > a && y < b)) n++;
  return n;
}
/** How many pairs of chords cross. */
export function crossings(chords: readonly Chord[]): number {
  let n = 0;
  for (let i = 0; i < chords.length; i++) n += between(chords, ...chords[i]);
  return n / 2;
}

/** Numbers between 0 and 1, the same for the same seed. */
export function dice(seed: number): () => number {
  let s = (Math.imul(seed, 0x9e3779b1) ^ 0x2545f491) | 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 2 ** 32;
  };
}
