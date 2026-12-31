/**
 * Whole numbers from the reciprocal of Igusa's cusp form Φ₁₀, exact at any size: the product formula of
 * Gritsenko and Nikulin (Dabholkar, Murthy and Zagier, 1208.4074, eq. 5.13), through the elliptic genera
 * of the symmetric products of K3.
 */

/** A series with few terms: exponents and coefficients, the first of them 0 and 1. */
type Sparse = readonly (readonly [at: number, factor: bigint])[];
const times = (a: readonly bigint[], s: Sparse) =>
  a.map((_, i) => s.reduce((sum, [k, f]) => (k <= i ? sum + f * a[i - k] : sum), 0n));
const over = (a: readonly bigint[], s: Sparse) =>
  a.reduce<bigint[]>((out, x, i) => {
    for (const [k, f] of s) if (k > 0 && k <= i) x -= f * out[i - k];
    return [...out, x];
  }, []);
const sparse = (most: number, at: (n: number) => number, factor: bigint): Sparse =>
  Array.from({ length: Math.ceil(Math.sqrt(most)) + 1 }, (_, n) => [at(n), n ? factor : 1n]);

/**
 * The elliptic genus of K3, 2φ₀,₁ = Σ c(4n − l²) qⁿ yˡ: the coefficients c(D), at the place D + 1. In
 * x = q^¼ they are those of 2A³/(xB⁴) + 8/A with A = Σ x^(s²) over all s and B = Σ x^(n(n+1)) over n ≥ 0:
 * this is the definition by theta functions, after their addition formulas.
 */
export function genus(most: number): bigint[] {
  const A = sparse(most + 2, (s) => s * s, 2n);
  const B = sparse(most + 2, (n) => n * (n + 1), 1n);
  const only = (first: bigint) => Array.from({ length: most + 2 }, (_, i) => (i ? 0n : first));
  const pole = [B, B, B, B].reduce(over, [A, A, A].reduce(times, only(2n)));
  const rest = over(only(8n), A);
  return pole.map((x, i) => (i ? x + rest[i - 1] : x));
}

/** η³ⁱ⁻²⁷ for i = 1 … 8, one after another: η³ = Σ (−1)ⁿ (2n + 1) q^(n(n+1)/2) has few terms. */
const ETA: bigint[][] = Array.from({ length: 8 }, () => []);
/** The coefficient of q^f in η⁻²⁴: the states of a half-BPS hole with Q²/2 = f. */
export function half(f: number): bigint {
  for (let k = ETA[7].length; k <= f + 1; k++)
    ETA.reduce(
      (x, power) => {
        for (let n = 1, at = 1; at <= k; n++, at += n)
          x += BigInt(n % 2 ? 2 * n + 1 : -2 * n - 1) * power[k - at];
        return (power[k] = x);
      },
      k ? 0n : 1n,
    );
  return ETA[7][f + 1] ?? 0n;
}

/** Elliptic genera of the symmetric products of K3, up to this power M and up to q^most. */
class Symmetric {
  private readonly c: bigint[];
  private readonly tables: bigint[][] = [[1n]];
  readonly power: number;
  readonly most: number;
  constructor(power: number, most: number) {
    this.power = power;
    this.most = most;
    this.c = genus(4 * power * most);
    for (let M = 1; M <= power; M++) this.tables.push(this.next(M));
  }

  /**
   * The coefficient of q^N y^R: for a Jacobi form of index M it depends on 4MN − R² and on ±R modulo 2M
   * only, so that R from 0 to M is all that is kept.
   */
  at(M: number, N: number, R: number): bigint {
    if (M === 0) return N === 0 && R === 0 ? 1n : 0n;
    const r = Math.abs(R - 2 * M * Math.round(R / (2 * M)));
    const k = N - (R * R - r * r) / (4 * M);
    return k < 0 ? 0n : this.tables[M][k * (M + 1) + r];
  }

  /** The product formula, derived by p: M F(M) = Σ G(K) F(M − K), with the Hecke images G of c. */
  private next(M: number): bigint[] {
    const images: (readonly [K: number, a: number, b: number, g: bigint])[] = [];
    for (let K = 1; K <= M; K++)
      for (let a = 0; a <= this.most; a++) {
        const reach = Math.floor(Math.sqrt(4 * K * a + K * K));
        for (let b = -reach; b <= reach; b++) {
          let g = 0n;
          for (let j = 1; j <= K; j++)
            if (K % j === 0 && a % j === 0 && b % j === 0)
              g += BigInt(K / j) * (this.c[(4 * K * a - b * b) / (j * j) + 1] ?? 0n);
          if (g) images.push([K, a, b, g]);
        }
      }
    return Array.from({ length: (this.most + 1) * (M + 1) }, (_, i) => {
      const [N, R] = [Math.floor(i / (M + 1)), i % (M + 1)];
      let sum = 0n;
      for (const [K, a, b, g] of images) if (a <= N) sum += g * this.at(M - K, N - a, R - b);
      return sum / BigInt(M);
    });
  }
}
let symmetric = new Symmetric(1, 1);

/** ∏ (1 − q^s)⁻²⁰ (1 − q^s y)⁻² (1 − q^s/y)⁻²: at q^k the coefficients of y^(−k) … y^k. */
function centre(most: number): bigint[][] {
  const rows = Array.from({ length: most + 1 }, (_, k) =>
    Array.from({ length: 2 * k + 1 }, () => (k ? 0n : 1n)),
  );
  const powers = [0, 1, -1].flatMap((side) => Array<number>(side ? 2 : 20).fill(side));
  for (let s = 1; s <= most; s++)
    for (const side of powers)
      for (let k = s; k <= most; k++)
        rows[k].forEach((_, i) => (rows[k][i] += rows[k - s][i - s - side] ?? 0n));
  return rows;
}

/**
 * (−1)^(l+1) times the coefficient of qⁿ pᵐ yˡ in 1/Φ₁₀, which is expanded in q, p and then in 1/y:
 * q p/Φ₁₀ is y⁻¹(1 − y⁻¹)⁻² times `centre` times the generating function of the symmetric products.
 */
export function coefficient(n: number, m: number, l: number): bigint {
  const [M, most] = n < m ? [n + 1, m + 1] : [m + 1, n + 1];
  if (M < 0) return 0n;
  if (M > symmetric.power || most > symmetric.most)
    symmetric = new Symmetric(Math.max(M, symmetric.power), Math.max(most, symmetric.most));
  let sum = 0n;
  centre(most).forEach((row, k) => {
    const reach = Math.floor(Math.sqrt(4 * M * (most - k) + M * M));
    for (let b = -reach; b <= reach; b++) {
      const f = symmetric.at(M, most - k, b);
      if (f) row.forEach((e, i) => (sum += f * e * BigInt(Math.max(0, i - k + b - l))));
    }
  });
  return l % 2 ? sum : -sum;
}
