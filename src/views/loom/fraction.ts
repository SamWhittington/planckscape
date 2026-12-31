/** Fractions of whole numbers of any size, in lowest terms, the lower one positive. */
export type Fraction = readonly [top: bigint, bottom: bigint];

const size = (x: bigint) => (x < 0n ? -x : x);
export function fraction(top: bigint, bottom = 1n): Fraction {
  let [a, b] = [size(top), size(bottom)];
  while (b) [a, b] = [b, a % b];
  const sign = bottom < 0n ? -1n : 1n;
  return [(sign * top) / a, (sign * bottom) / a];
}
export const plus = ([a, b]: Fraction, [c, d]: Fraction): Fraction =>
  fraction(a * d + b * c, b * d);
export const times = ([a, b]: Fraction, [c, d]: Fraction): Fraction => fraction(a * c, b * d);
export const over = (x: Fraction, [c, d]: Fraction): Fraction => times(x, [d, c]);
