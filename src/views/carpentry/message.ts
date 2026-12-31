import { end } from './kernel';

/** The angle T at which the clock of an end shows t: along the cut, tan T = sqrt(1 - 1/C^2) sinh t. */
export const angleOf = (t: number, C: number): number =>
  Math.atan(Math.sqrt(1 - 1 / C ** 2) * Math.sinh(t));

/** Along this value of T + x runs what is sent to the left from the right end at the time T. */
export const ray = (T: number, C: number): number => T + end(T, C, 0);

/** When it reaches the left end, or nothing if that end is gone before. */
export function arrival(sent: number, C: number, K: number): number | null {
  const c = ray(sent, C);
  // At the left x = -end(T): the ray has not arrived while T + end(T) is less than... its x = c - T is greater.
  const left = (T: number) => c - T + end(T, C, K);
  // The left end lives until K + a quarter turn, where it is infinitely far out.
  const last = K + Math.PI / 2;
  if (left(last - 1e-12) > 0) return null;
  let [a, b] = [sent, last];
  for (let i = 0; i < 80; i++) {
    const m = (a + b) / 2;
    if (left(m) > 0) a = m;
    else b = m;
  }
  return b;
}

/** The latest time before the kick at which a message still comes through: its ray has T + x = K. */
export const latest = (K: number, C = Infinity): number =>
  K > 0 ? -Math.log(Math.tan(K / 2)) - Math.atanh(1 / C) : Infinity;
