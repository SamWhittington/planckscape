/**
 * The exact quantum amplitude of the universe of universe.ts, for negative cosmological constant and
 * beyond: the partition function of Virasoro topological field theory (Collier, Eberhardt and Zhang
 * 2401.13900, eq. 4.10; before them Andersen and Kashaev),
 *
 *     Z(alpha; b) = sqrt 2 times the integral of S_b(Q/2 + iy + h) S_b(Q/2 + iy - h) dy,
 *
 * h = alpha / (2 pi b), Q = b + 1/b, and S_b the double sine function. b^2 is about 4 G: Newton's constant.
 */
type Complex = [number, number];
const times = ([a, b]: Complex, [c, d]: Complex): Complex => [a * c - b * d, a * d + b * c];
const over = (a: Complex, [c, d]: Complex): Complex => {
  const m = c * c + d * d;
  return times(a, [c / m, -d / m]);
};
const polar = (r: number, f: number): Complex => [r * Math.cos(f), r * Math.sin(f)];

/** Nodes and weights of Gauss and Legendre between -1 and 1. */
function gauss(n: number): { x: number; w: number }[] {
  return Array.from({ length: n }, (_, i) => {
    let x = Math.cos((Math.PI * (i + 0.75)) / (n + 0.5));
    let slope = 1;
    for (let k = 0; k < 8; k++) {
      let [p, q] = [1, 0];
      for (let j = 0; j < n; j++) [p, q] = [((2 * j + 1) * x * p - j * q) / (j + 1), p];
      slope = (n * (x * p - q)) / (x * x - 1);
      x -= p / slope;
    }
    return { x, w: 2 / ((1 - x * x) * slope * slope) };
  });
}
const NODES = gauss(16);

/** The function log S_b in the strip 0 < Re z < Q, by its integral over t. */
function logSine(b: number): (x: number, y: number) => Complex {
  const Q = b + 1 / b;
  // Panels that grow, as far as the slowest part needs.
  const end = 34 / Math.min(b, 1 / b);
  const nodes: { t: number; w: number; den: number }[] = [];
  for (let from = 0, wide = 1.5; from < end; from += wide, wide *= 1.35)
    for (const { x, w } of NODES) {
      const t = from + (wide * (1 + x)) / 2;
      nodes.push({ t, w: (w * wide) / 2, den: 4 * Math.sinh(b * t) * Math.sinh(t / b) });
    }
  const stop = nodes.reduce((s, n) => s + n.w, 0);
  return (x, y) => {
    const [u, v] = [2 * x - Q, 2 * y];
    let [re, im] = [0, 0];
    for (const { t, w, den } of nodes) {
      // sinh((u + iv) t) / (2 sinh bt sinh t/b) - (u + iv) / 2t, all over t.
      const [p, q] = [Math.exp(u * t), Math.exp(-u * t)];
      re += (w * (((p - q) * Math.cos(v * t)) / den - u / (2 * t))) / t;
      im += (w * (((p + q) * Math.sin(v * t)) / den - v / (2 * t))) / t;
    }
    return [u / (2 * stop) - re, v / (2 * stop) - im];
  };
}

/** Z by its integral; good while 2 pi b h stays well inside the strip. */
function direct(alpha: number, b: number, log = logSine(b)): number {
  const h = alpha / (2 * Math.PI * b);
  const margin = (b + 1 / b) / 2 - h;
  const wide = Math.max(5, 26 / (5.6 * margin));
  const tilt = Math.min(0.14, (0.85 * margin) / wide);
  const step = 0.06;
  let sum = 0;
  // The path leans upwards on both sides, smoothly: there the integrand dies away, and equal steps are
  // exact but for terms that vanish exponentially. Its two halves are complex conjugates.
  for (let i = 0; i * step <= wide; i++) {
    const s = i * step;
    const root = Math.sqrt(s * s + 0.25);
    const [x, y] = [(b + 1 / b) / 2 - tilt * root, s];
    const [p, q] = [log(x + h, y), log(x - h, y)];
    const f = times(polar(Math.exp(p[0] + q[0]), p[1] + q[1]), [1, (tilt * s) / root]);
    sum += (i ? 2 : 1) * f[0];
  }
  return Math.SQRT2 * step * sum;
}

/**
 * Z at even steps from alpha = 0 to pi. Beyond the first stretch the recursion takes over that says
 * that Z solves the constraint of quantum gravity, the quantised A-polynomial of the knot
 * (Dimofte, Gukov, Lenells and Zagier 0903.2472): it links places that are 2 pi b^2 apart.
 */
export function amplitude(b: number, steps: number): { alpha: number; Z: number }[] {
  const shift = 2 * Math.PI * b * b;
  const log = logSine(b);
  // A grid on which the shift is a whole number of steps.
  const per = Math.max(1, Math.round((shift / Math.PI) * steps));
  const d = shift / per;
  const list: { alpha: number; Z: number }[] = [];
  for (let i = 0; i * d <= Math.PI + 1e-9; i++) {
    const alpha = i * d;
    const Z =
      i < 2 * per
        ? direct(alpha, b, log)
        : onwards(alpha - 2 * shift, b, list[i - 2 * per].Z, list[i - per].Z);
    list.push({ alpha, Z });
  }
  return list;
}

/** Z(alpha + 4 pi b^2) from Z(alpha) and Z(alpha + 2 pi b^2). */
export function onwards(alpha: number, b: number, Z0: number, Z1: number): number {
  const q = (n: number) => polar(1, 2 * Math.PI * b * b * n);
  const m = (n: number) => polar(1, (alpha * n) / 2);
  const sum = (...terms: [number, Complex, Complex][]): Complex =>
    terms.reduce<Complex>(
      (s, [c, x, y]) => {
        const [re, im] = times(x, y);
        return [s[0] + c * re, s[1] + c * im];
      },
      [0, 0],
    );
  const one: Complex = [1, 0];
  const plus = sum([1, one, one], [1, q(1), m(2)]);
  const four = sum([1, q(1), m(4)], [-1, one, one]);
  const twelve = sum([1, q(3), m(4)], [-1, one, one]);
  const long = sum(
    [1, one, one],
    [-1, q(1), m(2)],
    [-1, q(1), m(4)],
    [-1, q(3), m(4)],
    [-1, q(3), m(6)],
    [1, q(4), m(8)],
  );
  const a0 = over(times(q(1), m(2)), times(plus, four));
  const a1 = over(
    times(sum([1, q(1), m(2)], [-1, one, one]), long),
    times(times(q(0.5), m(2)), times(four, twelve)),
  );
  const a2 = over(times(q(2), m(2)), times(plus, twelve));
  const top = sum([Z0, a0, one], [Z1, a1, one]);
  return -over(top, a2)[0];
}
export { direct as Z };
