/** Airy's functions Ai and Bi for real numbers, to nearly all digits. */
const AI = 0.3550280538878172;
const DAI = -0.2588194037928068;

/** Follows y'' = z y from 0 by Taylor's series in steps, from the value and the slope there. */
function follow(z: number, value: number, slope: number): number {
  const n = Math.max(1, Math.ceil(Math.abs(z) / 0.5));
  const h = z / n;
  let [y, d] = [value, slope];
  for (let i = 0; i < n; i++) {
    const at = i * h;
    // c(k + 2) (k + 2) (k + 1) = at c(k) + c(k - 1), for the series in the distance from `at`.
    const c = [y, d, (at * y) / 2];
    for (let k = 1; k < 26; k++) c.push((at * c[k] + c[k - 1]) / ((k + 2) * (k + 1)));
    let [s, t] = [0, 0];
    for (let k = c.length - 1; k >= 0; k--) s = s * h + c[k];
    for (let k = c.length - 1; k > 0; k--) t = t * h + k * c[k];
    [y, d] = [s, t];
  }
  return y;
}

export function airy(z: number): { Ai: number; Bi: number } {
  const Bi = follow(z, Math.sqrt(3) * AI, -Math.sqrt(3) * DAI);
  if (z < 1) return { Ai: follow(z, AI, DAI), Bi };
  // For greater z, where Ai dies away, by the integral of a Bessel function: equal steps are exact but for
  // terms that vanish exponentially.
  const x = (2 / 3) * z ** 1.5;
  let sum = 0.5;
  for (let t = 0.05; t < 9; t += 0.05) {
    const f = Math.exp(-x * (Math.cosh(t) - 1));
    if (f < 1e-18) break;
    sum += f * Math.cosh(t / 3);
  }
  return { Ai: (Math.sqrt(z / 3) / Math.PI) * 0.05 * sum * Math.exp(-x), Bi };
}
