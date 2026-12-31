/**
 * The birth of a closed universe as one integral over the lapse N, a complex duration (Feldbrugge, Lehners
 * and Turok 1703.02076): the exponent I = 2 pi^2 i S0 / h of its integrand exp(I) / sqrt(N), with
 *
 *     S0 = N^3 / 4 + N (3 - 3 q / 2) - 3 q^2 / (4 N),
 *
 * for a universe that begins with no size and has the size q = a^2 at the end, in units in which the radius of
 * de Sitter space is 1 (Lambda = 3) and 8 pi G = 1.
 */
import type { Vec2 } from '../../kernel/types';

/** I at N = x + iy. */
export function exponent(x: number, y: number, q: number, h: number): Vec2 {
  const r = x * x + y * y;
  const c = 3 - 1.5 * q;
  const d = (0.75 * q * q) / r;
  const re = (x * x * x - 3 * x * y * y) / 4 + c * x - d * x;
  const im = (3 * x * x * y - y * y * y) / 4 + c * y + d * y;
  const f = (2 * Math.PI * Math.PI) / h;
  return [-f * im, f * re];
}

/** dI / dN. */
export function slope(x: number, y: number, q: number, h: number): Vec2 {
  const r = x * x + y * y;
  const d = (0.75 * q * q) / (r * r);
  const re = (3 * (x * x - y * y)) / 4 + (3 - 1.5 * q) + d * (x * x - y * y);
  const im = 1.5 * x * y - 2 * d * x * y;
  const f = (2 * Math.PI * Math.PI) / h;
  return [-f * im, f * re];
}

/** Height of the landscape: it rises with the size of the integrand, ever more slowly, so that all of it is seen. */
export function height(re: number): number {
  const x = re / 2.2;
  return 0.42 * Math.sign(x) * Math.log(Math.abs(x) + Math.sqrt(x * x + 1));
}
export function steep(re: number): number {
  const x = re / 2.2;
  return 0.42 / (2.2 * Math.sqrt(x * x + 1));
}
