import { temperature, velocity, type Grain } from './kernel';

/**
 * One energy at a time. A wave exp(−iωt) f(x) obeys (−iω + ∂v)(−iω + v∂) f + F² f = 0. Far from the horizon space flows
 * evenly and f is a sum of plane waves. At late times only the wave that leaves may be there: so far outside it has the
 * strength 1, and of the others only those occur that run towards the horizon. Their strengths, and f near the
 * horizon, are the least squares of these linear equations on a grid; the plane waves are exact ones of the same grid.
 */
export interface Wave {
  k: number;
  /** Real and imaginary part of its strength. */
  re: number;
  im: number;
  /** The sign of its frequency in the falling frame, and so of its norm. */
  sign: 1 | -1;
  /** How fast it goes, and the norm that passes in a unit of time. */
  velocity: number;
  flux: number;
  /** Outside (1) or inside (−1). */
  side: 1 | -1;
}
export interface Mode {
  omega: number;
  /** f and its rate of change π in the falling frame, at the places `from` + i/`cells`. */
  from: number;
  f: [Float64Array, Float64Array];
  pi: [Float64Array, Float64Array];
  /** The one that leaves comes first. */
  waves: Wave[];
}

/** Derivatives of eighth order, and the fourth of sixth, on a grid of step 1. */
const ONE = [4 / 5, -1 / 5, 4 / 105, -1 / 280];
const TWO = [-205 / 72, 8 / 5, -1 / 5, 8 / 315, -1 / 560];
const FOUR = [91 / 8, -122 / 15, 169 / 60, -2 / 5, 7 / 240];
/** An equation reaches so many places to both sides. */
const W = 8;

/** The weights of F² at the distance 0, 1, 2 … on a grid. */
const stiffness = (grain: Grain, cells: number): number[] => {
  const list = new Array<number>(W + 1).fill(0);
  if (grain === 'slow') {
    list[0] = 2;
    list[cells] -= 1;
  } else TWO.forEach((c, i) => (list[i] = -c * cells ** 2 + (FOUR[i] * cells ** 4) / 12));
  return list;
};

/** The strengths and the field for one energy. */
export function modeOf(grain: Grain, kappa: number, omega: number, cells = 6): Mode {
  const stiff = stiffness(grain, cells);
  const a = ONE.map((c) => c * cells);
  // What a plane wave makes of the derivative and of F² on this grid.
  const D = (k: number) => a.reduce((s, c, j) => s + 2 * c * Math.sin(((j + 1) * k) / cells), 0);
  const own = (k: number) => Math.sqrt(Math.max(0, stiff.reduce((s, c, j) => s + (j ? 2 * c * Math.cos((j * k) / cells) : c), 0))); // prettier-ignore
  const wave = (near: number, v: number, sign: 1 | -1, side: 1 | -1): Wave => {
    const miss = (k: number) => omega - v * D(k) - sign * own(k);
    let k = near;
    for (let i = 0; i < 40; i++) {
      const h = 1e-6 * Math.max(1e-3, Math.abs(k));
      k -= miss(k) / ((miss(k + h) - miss(k - h)) / (2 * h));
    }
    const h = 1e-5 * Math.abs(k);
    const velocity = (sign * (own(k + h) - own(k - h)) + v * (D(k + h) - D(k - h))) / (2 * h);
    return { k, re: 0, im: 0, sign, velocity, flux: 0, side };
  };
  const short = grain === 'slow' ? -0.5 : -1.5;
  const [p, m] = grain === 'slow' ? [3.74, -3.84] : [3.92, -3.83];
  const waves = [
    wave(2 * omega, -0.5, 1, 1),
    wave(-omega / 1.5, -0.5, 1, 1),
    wave(p + (grain === 'slow' ? -1.2 : 1.2) * omega, short, 1, grain === 'slow' ? 1 : -1),
    wave(m - (grain === 'slow' ? 1.2 : -1.2) * omega, short, -1, grain === 'slow' ? 1 : -1),
  ];
  const reach = 1.8 / kappa + 8;
  const n = 2 * Math.ceil(reach * cells) + 1;
  const from = -Math.ceil(reach * cells) / cells;
  const x = (i: number) => from + i / cells;
  const v = (i: number) => velocity(x(i), kappa);

  /* Each row: what stands before f at the places from i − W to i + W. */
  const rows = n + 2 * W;
  const wide = 4 * W + 1;
  const others = waves.length - 1;
  const [Br, Bi] = [new Float64Array(rows * wide), new Float64Array(rows * wide)];
  const [Er, Ei] = [new Float64Array(rows * (others + 1)), new Float64Array(rows * (others + 1))];
  for (let row = 0; row < rows; row++) {
    const i = row - W;
    const [re, im] = [new Float64Array(2 * W + 1), new Float64Array(2 * W + 1)];
    // −iω π + (vπ)′ + F² f, with π = −iω f + v f′.
    const add = (at: number, cr: number, ci: number) => {
      const [j, u] = [at - i + W, v(at)];
      re[j] += ci * omega;
      im[j] -= cr * omega;
      a.forEach((c, q) => {
        if (j + q + 1 <= 2 * W) [re[j + q + 1], im[j + q + 1]] = [re[j + q + 1] + cr * u * c, im[j + q + 1] + ci * u * c]; // prettier-ignore
        if (j - q - 1 >= 0) [re[j - q - 1], im[j - q - 1]] = [re[j - q - 1] - cr * u * c, im[j - q - 1] - ci * u * c]; // prettier-ignore
      });
    };
    add(i, 0, -omega);
    a.forEach((c, q) => {
      add(i + q + 1, c * v(i + q + 1), 0);
      add(i - q - 1, -c * v(i - q - 1), 0);
    });
    stiff.forEach((c, q) => {
      re[W + q] += c;
      if (q) re[W - q] += c;
    });
    for (let j = 0; j <= 2 * W; j++) {
      const at = i + j - W;
      if (at >= 0 && at < n) {
        // Column `at` stands in the rows from `at` to `at` + 2W.
        Br[row * wide + at - row + 2 * W] = re[j];
        Bi[row * wide + at - row + 2 * W] = im[j];
      } else
        waves.forEach((w, q) => {
          if (w.side > 0 !== at >= n) return;
          const [c, s] = [Math.cos(w.k * x(at)), Math.sin(w.k * x(at))];
          Er[row * (others + 1) + q] += re[j] * c - im[j] * s;
          Ei[row * (others + 1) + q] += re[j] * s + im[j] * c;
        });
    }
  }

  /* Householder's reflections, column by column: first those of the band, then the strengths of the waves. */
  const E = others + 1;
  const reflect = (rowsOf: number, count: number, get: (r: number) => [Float64Array, Float64Array, number], rest: (apply: (at: (r: number) => [Float64Array, Float64Array, number]) => void) => void) => {
    const [vr, vi] = [new Float64Array(count), new Float64Array(count)];
    let norm = 0;
    for (let r = 0; r < count; r++) {
      const [R, I, at] = get(rowsOf + r);
      [vr[r], vi[r]] = [R[at], I[at]];
      norm += vr[r] ** 2 + vi[r] ** 2;
    }
    norm = Math.sqrt(norm);
    const first = Math.hypot(vr[0], vi[0]);
    const [cr, ci] = first ? [vr[0] / first, vi[0] / first] : [1, 0];
    vr[0] += cr * norm;
    vi[0] += ci * norm;
    const scale = norm ? 1 / (norm * (norm + first)) : 0;
    const apply = (at: (r: number) => [Float64Array, Float64Array, number]) => {
      let [sr, si] = [0, 0];
      const places = Array.from({ length: count }, (_, r) => at(rowsOf + r));
      for (let r = 0; r < count; r++) {
        const [R, I, p] = places[r];
        sr += vr[r] * R[p] + vi[r] * I[p];
        si += vr[r] * I[p] - vi[r] * R[p];
      }
      sr *= scale;
      si *= scale;
      for (let r = 0; r < count; r++) {
        const [R, I, p] = places[r];
        R[p] -= sr * vr[r] - si * vi[r];
        I[p] -= sr * vi[r] + si * vr[r];
      }
    };
    apply(get);
    rest(apply);
  }; // prettier-ignore
  const band = (col: number) => (r: number): [Float64Array, Float64Array, number] => [Br, Bi, r * wide + col - r + 2 * W]; // prettier-ignore
  const edge = (q: number) => (r: number): [Float64Array, Float64Array, number] => [Er, Ei, r * E + q]; // prettier-ignore
  for (let c = 0; c < n; c++)
    reflect(c, 2 * W + 1, band(c), (apply) => {
      for (let d = c + 1; d <= Math.min(n - 1, c + 2 * W); d++) apply(band(d));
      for (let q = 0; q < E; q++) apply(edge(q));
    });
  for (let q = 1; q < E; q++)
    reflect(n + q - 1, rows - n - q + 1, edge(q), (apply) => {
      for (let d = 0; d < E; d++) if (d > q || d === 0) apply(edge(d));
    });
  // Backwards: −(the wave that leaves) on the right.
  const quotient = (ar: number, ai: number, br: number, bi: number) => {
    const d = br * br + bi * bi;
    return [(ar * br + ai * bi) / d, (ai * br - ar * bi) / d];
  };
  waves[0].re = 1;
  for (let q = others; q > 0; q--) {
    const r = (n + q - 1) * E;
    let [sr, si] = [-Er[r], -Ei[r]];
    for (let d = q + 1; d < E; d++) {
      sr -= Er[r + d] * waves[d].re - Ei[r + d] * waves[d].im;
      si -= Er[r + d] * waves[d].im + Ei[r + d] * waves[d].re;
    }
    [waves[q].re, waves[q].im] = quotient(sr, si, Er[r + q], Ei[r + q]);
  }
  const [fr, fi] = [new Float64Array(n), new Float64Array(n)];
  for (let c = n - 1; c >= 0; c--) {
    let [sr, si] = [0, 0];
    waves.forEach((w, q) => {
      sr -= Er[c * E + q] * w.re - Ei[c * E + q] * w.im;
      si -= Er[c * E + q] * w.im + Ei[c * E + q] * w.re;
    });
    for (let d = c + 1; d <= Math.min(n - 1, c + 2 * W); d++) {
      const p = c * wide + d - c + 2 * W;
      sr -= Br[p] * fr[d] - Bi[p] * fi[d];
      si -= Br[p] * fi[d] + Bi[p] * fr[d];
    }
    [fr[c], fi[c]] = quotient(sr, si, Br[c * wide + 2 * W], Bi[c * wide + 2 * W]);
  }
  for (const w of waves) w.flux = own(w.k) * (w.re ** 2 + w.im ** 2) * w.velocity;
  const [pr, pi] = [new Float64Array(n), new Float64Array(n)];
  const value = (i: number): [number, number] => {
    if (i >= 0 && i < n) return [fr[i], fi[i]];
    return waves.reduce<[number, number]>(([s, t], w) => {
      if (w.side > 0 !== i >= n) return [s, t];
      const [c, d] = [Math.cos(w.k * x(i)), Math.sin(w.k * x(i))];
      return [s + w.re * c - w.im * d, t + w.re * d + w.im * c];
    }, [0, 0]); // prettier-ignore
  };
  for (let i = 0; i < n; i++) {
    let [sr, si] = [0, 0];
    a.forEach((c, q) => {
      const [u, w] = [value(i + q + 1), value(i - q - 1)];
      sr += c * (u[0] - w[0]);
      si += c * (u[1] - w[1]);
    });
    [pr[i], pi[i]] = [omega * fi[i] + v(i) * sr, -omega * fr[i] + v(i) * si];
  }
  return { omega, from, f: [fr, fi], pi: [pr, pi], waves };
}

/** How many particles of this energy (over the temperature) the hole makes: the norm of the wave of negative frequency. */
export function created(grain: Grain, kappa: number, q: number, cells = 6): number {
  const { waves } = modeOf(grain, kappa, q * temperature(kappa), cells);
  return Math.abs(waves[3].flux) / waves[0].flux;
}
/** What the norm of the waves that come in misses of that of the one that leaves: nothing, but for errors. */
export function missing(grain: Grain, kappa: number, q: number, cells = 6): number {
  const { waves } = modeOf(grain, kappa, q * temperature(kappa), cells);
  return (
    waves.reduce((s, w, i) => s + (i ? w.sign * Math.abs(w.flux) : -w.flux), 0) / waves[0].flux
  );
}
