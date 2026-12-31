/**
 * Random orders of two dimensions under the action of Benincasa and Dowker, smeared as Surya does it
 * (1110.6244): N atoms, each with a place in two lists, u and v; one is before another if it is so in both.
 * An order S-heavy is rarer by exp(-beta S), with beta the continuation of 1/h to imaginary values.
 */
export const ATOMS = 48;
const EPS = 0.5;
/** Where the orders freeze: 1.66 / (N eps^2), measured in 1706.06432. */
export const FREEZE = 1.66 / (ATOMS * EPS * EPS);

/** The weight of an interval with n atoms inside. */
export const weight = (n: number, e = EPS): number =>
  (1 - e) ** n * (1 - (2 * e * n) / (1 - e) + (e * e * n * (n - 1)) / (2 * (1 - e) ** 2));

export class Order {
  readonly u: Int32Array;
  readonly v: Int32Array;
  action: number;
  moves = 0;
  private seed: number;
  private readonly at: Int32Array;
  private readonly list: Int32Array;
  private readonly f: Float64Array;

  constructor(
    seed: number,
    readonly beta: number,
    readonly n = ATOMS,
    private readonly eps = EPS,
  ) {
    this.seed = (Math.imul(seed, 0x9e3779b1) ^ 0x5bd1e995) | 1;
    [this.at, this.list] = [new Int32Array(n), new Int32Array(n)];
    this.f = Float64Array.from({ length: n + 1 }, (_, k) => weight(k, eps));
    this.u = Int32Array.from({ length: n }, (_, i) => i);
    this.v = this.u.slice();
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(this.chance() * (i + 1));
      [this.v[i], this.v[j]] = [this.v[j], this.v[i]];
    }
    this.action = this.sum();
  }

  /** So many attempts to exchange two atoms in one of the lists (Metropolis). */
  move(times: number): void {
    const { n } = this;
    for (let k = 0; k < times; k++) {
      const list = this.chance() < 0.5 ? this.u : this.v;
      const i = Math.floor(this.chance() * n);
      let j = Math.floor(this.chance() * (n - 1));
      if (j >= i) j++;
      [list[i], list[j]] = [list[j], list[i]];
      const next = this.sum();
      const d = next - this.action;
      if (d <= 0 || this.chance() < Math.exp(-this.beta * d)) this.action = next;
      else [list[i], list[j]] = [list[j], list[i]];
    }
    this.moves += times;
  }

  /** For each atom, by its place in u, how many are in the longest chain that ends with it. */
  layers(): Int32Array {
    const { n, u, v } = this;
    const at = new Int32Array(n);
    const out = new Int32Array(n);
    for (let i = 0; i < n; i++) at[u[i]] = i;
    for (let i = 0; i < n; i++) {
      let most = 0;
      for (let j = 0; j < i; j++) if (v[at[j]] < v[at[i]]) most = Math.max(most, out[at[j]]);
      out[at[i]] = most + 1;
    }
    return out;
  }

  /** The share of pairs of which one is before the other. */
  related(): number {
    let r = 0;
    for (let i = 0; i < this.n; i++)
      for (let j = 0; j < this.n; j++) if (this.u[i] < this.u[j] && this.v[i] < this.v[j]) r++;
    return (2 * r) / (this.n * (this.n - 1));
  }

  /** The action: for each interval its weight by the atoms inside, all counted in one sweep. */
  private sum(): number {
    const { n, u, v, at, list, f, eps } = this;
    for (let i = 0; i < n; i++) at[u[i]] = v[i];
    let s = 0;
    for (let i = 0; i < n; i++) {
      let m = 0;
      const a = at[i];
      for (let j = i + 1; j < n; j++) {
        const b = at[j];
        if (b < a) continue;
        let k = m++;
        while (k > 0 && list[k - 1] > b) list[k] = list[--k];
        list[k] = b;
        s += f[k];
      }
    }
    return 4 * eps * (n - 2 * eps * s);
  }

  private chance(): number {
    let s = this.seed;
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    this.seed = s;
    return (s >>> 0) / 2 ** 32;
  }
}
