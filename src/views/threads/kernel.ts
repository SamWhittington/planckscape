/** The threads of the silk: lines on which e^(−i phase) √P(z) dz is real. */
import { table, type Int, type Vec3 } from '../../kernel/types';
import { root } from '../../maths/complex';

/** The zeros of P, whose first coefficient is one: x and y of each. */
export const zeros = table(6);

/**
 * The direction of the thread through a point, of length one and with either sign, and |P|^½ there. `cos`
 * and `sin` are those of the phase, and `count` is the degree of P.
 */
export function thread(x: number, y: number, c: number, s: number, count: Int): Vec3 {
  let p = 1;
  let q = 0;
  for (let i = 0; i < count; i++) {
    const u = x - zeros[i][0];
    const v = y - zeros[i][1];
    const t = p * u - q * v;
    q = p * v + q * u;
    p = t;
  }
  const [a, b] = root([p, q]);
  const m = Math.max(Math.hypot(a, b), 1e-18);
  return [(c * a + s * b) / m, (s * a - c * b) / m, m];
}
