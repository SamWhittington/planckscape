/** One step of Dormand and Prince: the new state and the size of its error. */
const A = [
  [1 / 5],
  [3 / 40, 9 / 40],
  [44 / 45, -56 / 15, 32 / 9],
  [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729],
  [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656],
  [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84],
];
const C = [1 / 5, 3 / 10, 4 / 5, 8 / 9, 1, 1];
const E = [71 / 57600, 0, -71 / 16695, 71 / 1920, -17253 / 339200, 22 / 525, -1 / 40];

/**
 * Follows y' = f(t, y) from t to `end` in 64 bits, with steps that keep the error of each below
 * `tolerance`. After every step `each` is told; it ends the journey by returning true.
 */
export function follow(
  f: (t: number, y: readonly number[]) => number[],
  t: number,
  y: number[],
  end: number,
  {
    tolerance = 1e-10,
    step = (end - t) / 100,
    most = Math.abs(end - t),
  }: { tolerance?: number; step?: number; most?: number },
  each: (t: number, y: readonly number[], slope: readonly number[]) => boolean | void = () => {},
): number[] {
  const forward = Math.sign(end - t);
  let h = forward * Math.min(Math.abs(step), most);
  let k = [f(t, y)];
  for (let n = 0; n < 1e6 && forward * (end - t) > 1e-14 * Math.abs(end); n++) {
    if (forward * (t + h - end) > 0) h = end - t;
    k = [k[0]];
    let z = y;
    A.forEach((row, i) => {
      z = y.map((x, j) => x + h * row.reduce((s, a, m) => s + a * k[m][j], 0));
      k.push(f(t + C[i] * h, z));
    });
    let worst = 0;
    y.forEach((x, j) => {
      const e = h * E.reduce((s, a, m) => s + a * k[m][j], 0);
      worst = Math.max(worst, Math.abs(e) / (1 + Math.max(Math.abs(x), Math.abs(z[j]))));
    });
    const scale = 0.9 * (tolerance / Math.max(worst, 1e-30)) ** 0.2;
    if (worst <= tolerance) {
      t += h;
      y = z;
      k = [k[6]];
      if (each(t, y, k[0])) return y;
    }
    h *= Math.min(5, Math.max(0.2, scale));
    h = forward * Math.min(Math.abs(h), most);
  }
  return y;
}
