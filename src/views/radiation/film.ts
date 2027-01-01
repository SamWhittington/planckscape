import { F, law, shape, temperature, type Packet } from './kernel';
import { modeOf, type Mode } from './modes';

/** The fast Fourier transform of a complex list whose length is a power of two, in place, with exp(−ikx). */
export function fourier(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2;
    for (let j = 0; j < half; j++) {
      const [c, s] = [Math.cos((Math.PI * j) / half), -Math.sin((Math.PI * j) / half)];
      for (let i = j; i < n; i += size) {
        const a = re[i + half] * c - im[i + half] * s;
        const b = re[i + half] * s + im[i + half] * c;
        re[i + half] = re[i] - a;
        im[i + half] = im[i] - b;
        re[i] += a;
        im[i] += b;
      }
    }
  }
}

export interface Film {
  /** Rows of time, from the first to the last, each of so many places. */
  rows: number;
  columns: number;
  /**
   * For each place the height of the wave, and how much of its norm with positive and with negative frequency lies there,
   * by the width of the picture. The whole norm is 1. The fourth is the height without the waves that are too short for
   * the cells of the sheet.
   */
  data: Float32Array;
  /** The places go like asinh(x / near), from `left` to `right`. */
  left: number;
  right: number;
  near: number;
  /** Time 0 is when the packet has left and is at `at`. */
  begin: number;
  end: number;
  /** How many particles the packet holds, and how many by Hawking's law. */
  created: number;
  expected: number;
}
/** Where a place is drawn: from 0 at the left to 1 at the right. */
export const across = ({ left, right, near }: Pick<Film, 'left' | 'right' | 'near'>, x: number): number =>
  (Math.asinh(x / near) - Math.asinh(left / near)) / (Math.asinh(right / near) - Math.asinh(left / near)); // prettier-ignore

const CELLS = 4;
/** So many places are transformed at once, and so far beyond what was solved the two frequencies are told apart. */
const SIZE = 4096;
const BEYOND = 24;
/** So many standard deviations of the packet are kept. */
const WIDE = 4.2;

/**
 * χ± = (√F f ± i π/√F)/2, the parts of positive and of negative frequency in the falling frame, as their squares are
 * the two parts of the norm: near the horizon, where the wave is not a sum of plane waves.
 */
function parts(mode: Mode, packet: Packet): { from: number; list: Float64Array[] } {
  const many = mode.f[0].length;
  const first = (SIZE - many) >> 1;
  const begin = mode.from - first / CELLS;
  const [A, B, C, D] = Array.from({ length: 4 }, () => new Float64Array(SIZE));
  for (let i = 0; i < SIZE; i++) {
    const at = i - first;
    if (at >= 0 && at < many)
      [A[i], B[i], C[i], D[i]] = [mode.f[0][at], mode.f[1][at], mode.pi[0][at], mode.pi[1][at]]; // prettier-ignore
    else {
      const x = begin + i / CELLS;
      // The plane waves fade out towards the ends of the grid.
      const far = Math.min(i, SIZE - 1 - i) / (0.36 * SIZE);
      const fade = far < 1 ? Math.sin((Math.PI / 2) * far) ** 2 : 1;
      for (const w of mode.waves) {
        if (w.side > 0 !== at >= many) continue;
        const [c, s] = [fade * Math.cos(w.k * x), fade * Math.sin(w.k * x)];
        const [re, im] = [w.re * c - w.im * s, w.re * s + w.im * c];
        const own = w.sign * F(w.k, packet.grain);
        A[i] += re;
        B[i] += im;
        C[i] += own * im;
        D[i] -= own * re;
      }
    }
  }
  fourier(A, B);
  fourier(C, D);
  for (let i = 0; i < SIZE; i++) {
    const k = (2 * Math.PI * CELLS * (i < SIZE / 2 ? i : i - SIZE)) / SIZE;
    const w = Math.sqrt(F(k, packet.grain));
    const u = w > 1e-3 ? 1 / w : 0;
    const [p, q, l, m] = [w * A[i], w * B[i], -u * D[i], u * C[i]];
    // Of the complex conjugate, so that the same transform leads back.
    [A[i], B[i], C[i], D[i]] = [(p + l) / 2, -(q + m) / 2, (p - l) / 2, -(q - m) / 2];
  }
  fourier(A, B);
  fourier(C, D);
  const list = [A, B, C, D].map((part, i) => part.map((y) => ((i % 2 ? -1 : 1) * y) / SIZE));
  return { from: begin, list };
}

/** The sheet is drawn with so many cells from left to right; a wave that is shorter than a few of them is only light on it. */
export const CELLS_ACROSS = 640;
/** The length of the shortest waves. */
const SHORT = 1.65;

/** What the picture shows: so far from the horizon, in units of 1/κ, and the time in which the packet is there. */
export const SEEN = 24;
export function frameOf(packet: Packet, seen = SEEN) {
  const { kappa, grain } = packet;
  const { width, at } = shape(packet);
  const far = seen / kappa;
  const inner = 1.8 / kappa + 8;
  const turns = -2 * at - 2 / kappa;
  const long = 4.6 / width;
  return {
    left: grain === 'slow' ? -inner : -far,
    right: grain === 'slow' ? far : 0.7 * far,
    begin: turns - long - far / 0.82,
    end: turns + long + 2 * far,
  };
}

/** The packet that leaves, and what it was before, as a sum of waves of one energy each. */
export function filmOf(
  packet: Packet,
  rows = 300,
  columns = 2200,
  seen = SEEN,
  contrast = 0.85,
): Film {
  const { grain, kappa } = packet;
  const { k: k0, width, at } = shape(packet);
  const { left, right, begin, end } = frameOf(packet, seen);
  const T = temperature(kappa);
  const [low, high] = [Math.max(0.02 * k0, k0 - WIDE * width), k0 + WIDE * width];
  // A sum of so many waves comes back after a while: not before the film is over.
  const span = seen / kappa + 0.85 * (end - begin) + 6 / width;
  const many = Math.ceil(((high - low) * span) / (2 * Math.PI));
  const list = Array.from({ length: many }, (_, j) => {
    const k = low + ((high - low) * (j + 0.5)) / many;
    const weight = Math.exp(-(((k - k0) / width) ** 2) / 2);
    return { k, weight, omega: F(k, grain) - k / 2 };
  });
  const near = 1.44 / kappa;
  const [a, b] = [Math.asinh(left / near), Math.asinh(right / near)];
  const place = (c: number) => near * Math.sinh(a + ((b - a) * c) / columns);

  let [norm, made, expected] = [0, 0, 0];
  // For each energy and column: positive frequency (all near the horizon, far away the long waves), the short waves of
  // positive frequency far away, and negative frequency; each by its real and imaginary part.
  const waves = list.map(({ k, weight, omega }) => {
    const mode = modeOf(grain, kappa, omega, CELLS);
    const { from, list: near_ } = parts(mode, packet);
    const edge = -mode.from + BEYOND;
    const out = Array.from({ length: 6 }, () => new Float64Array(columns));
    const [cos, sin] = [weight * Math.cos(k * at), -weight * Math.sin(k * at)];
    const put = (part: number, c: number, re: number, im: number) => {
      out[part][c] += re * cos - im * sin;
      out[part + 1][c] += re * sin + im * cos;
    };
    for (let c = 0; c < columns; c++) {
      const x = place(c + 0.5);
      const wide = place(c + 1) - place(c);
      const stretch = Math.sqrt(wide);
      if (Math.abs(x) < edge) {
        const p = (x - from) * CELLS;
        const i = Math.floor(p);
        const u = p - i;
        // A cubic through four places.
        const w = [(-u * (u - 1) * (u - 2)) / 6, ((u + 1) * (u - 1) * (u - 2)) / 2, (-(u + 1) * u * (u - 2)) / 2, ((u + 1) * u * (u - 1)) / 6]; // prettier-ignore
        const [P, Q, R, S] = near_.map((l) => w.reduce((s, y, j) => s + y * l[i - 1 + j], 0));
        put(0, c, P * stretch, Q * stretch);
        put(4, c, R * stretch, S * stretch);
        continue;
      }
      mode.waves.forEach((w, i) => {
        if (w.side > 0 !== x > 0) return;
        const size = stretch * Math.sqrt(F(w.k, grain));
        const [co, si] = [size * Math.cos(w.k * x), size * Math.sin(w.k * x)];
        put(i < 2 ? 0 : 2 * i - 2, c, w.re * co - w.im * si, w.re * si + w.im * co);
      });
    }
    const strength = F(k, grain) * weight ** 2;
    norm += strength;
    // What comes in for one that leaves, by the norm that passes.
    made += (strength * Math.abs(mode.waves[3].flux)) / mode.waves[0].flux;
    expected += strength * law(omega / T);
    return { omega, out };
  });

  const data = new Float32Array(4 * rows * columns);
  const sums = Array.from({ length: 6 }, () => new Float64Array(columns));
  /* How much of a wave that is shorter than a column is still to be seen in it. */
  const clear = Float64Array.from({ length: columns }, (_, c) => {
    const y = (1.9 * (place(c + 1) - place(c))) ** 2;
    return Math.exp(-y / 2);
  });
  const held = clear.map((c, i) => {
    const cells = (SHORT * CELLS_ACROSS) / ((place(i + 1) - place(i)) * columns);
    const x = Math.min(1, Math.max(0, (cells - 2.6) / 1.6));
    // Near the horizon the waves are not told apart, and all of them are kept.
    return Math.abs(place(i + 0.5)) < 1.8 / kappa + 8 + BEYOND ? 1 : c * x * x * (3 - 2 * x);
  });
  for (let row = 0; row < rows; row++) {
    const t = begin + ((end - begin) * row) / (rows - 1);
    for (const sum of sums) sum.fill(0);
    for (const { omega, out } of waves) {
      const [c, s] = [Math.cos(omega * t), -Math.sin(omega * t)];
      for (let part = 0; part < 6; part += 2) {
        const [R, I, sr, si] = [out[part], out[part + 1], sums[part], sums[part + 1]];
        for (let i = 0; i < columns; i++) {
          sr[i] += R[i] * c - I[i] * s;
          si[i] += R[i] * s + I[i] * c;
        }
      }
    }
    const [P, Q, R, S, M, N] = sums;
    for (let i = 0; i < columns; i++) {
      const j = 4 * (row * columns + i);
      const c = clear[i];
      const [u, w] = [P[i] + c * R[i], Q[i] + c * S[i]];
      const plus = P[i] ** 2 + Q[i] ** 2 + R[i] ** 2 + S[i] ** 2 + 2 * c * (P[i] * R[i] + Q[i] * S[i]); // prettier-ignore
      const minus = M[i] ** 2 + N[i] ** 2;
      data[j] = u + c * M[i];
      data[j + 3] = P[i] + held[i] * (R[i] + M[i]);
      // Brighter where the wave stands high or deep, as far as it can still be told; the mean is the norm.
      data[j + 1] = plus + contrast * (u * u - w * w);
      data[j + 2] = minus + contrast * c * c * (M[i] ** 2 - N[i] ** 2);
    }
  }
  // By the transform of the packet, its norm is 2π over the step in k times this sum.
  const whole = (2 * Math.PI * norm * many) / (high - low);
  for (let i = 0; i < data.length; i += 4) {
    data[i] *= Math.sqrt(columns / whole);
    data[i + 3] *= Math.sqrt(columns / whole);
    data[i + 1] *= columns / whole;
    data[i + 2] *= columns / whole;
  }
  return { rows, columns, data, left, right, near, begin, end, created: made / norm, expected: expected / norm }; // prettier-ignore
}
