import { end } from './kernel';

/** The clock of an end far out, and the angle T: tan(T / 2) = tanh(t / 2). */
export const angleOf = (t: number): number => 2 * Math.atan(Math.tanh(t / 2));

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

/** The latest time before the kick at which a message still comes through, for ends far out. */
export const latest = (K: number): number => (K > 0 ? -Math.log(Math.tan(K / 2)) : Infinity);
