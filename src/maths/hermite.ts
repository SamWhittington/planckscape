/**
 * The cubic through two points of a path: values p and q, slopes v and u, a step h apart; t runs
 * from 0 to 1.
 */
export function hermite(t: number, h: number, p: number, q: number, v: number, u: number): number {
  const s = 1 - t;
  return s * s * ((1 + 2 * t) * p + t * h * v) + t * t * ((3 - 2 * t) * q - s * h * u);
}

/** The slope of the same cubic. */
export function slope(t: number, h: number, p: number, q: number, v: number, u: number): number {
  return (6 * t * (t - 1) * (p - q)) / h + ((3 * t - 4) * t + 1) * v + t * (3 * t - 2) * u;
}

/** Where the cubic is zero, if p and q have different signs. */
export function zero(h: number, p: number, q: number, v: number, u: number): number {
  let t = p / (p - q);
  for (let i = 0; i < 3; i++) {
    const d = slope(t, h, p, q, v, u);
    if (d !== 0) t = Math.min(1, Math.max(0, t - hermite(t, h, p, q, v, u) / (h * d)));
  }
  return t;
}
