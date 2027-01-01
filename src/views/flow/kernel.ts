import type { Int, Vec3 } from '../../kernel/types';

/**
 * How the two couplings of Einstein's theory in four dimensions change with the scale k: g = G k² and l = Λ/k², with
 * Litim's optimised cutoff, after Codello, Percacci and Rahmede 0805.2909. Their cutoffs of type Ia, Ib, II and III
 * are the kinds 0 to 3. In
 *   d/dt (2Λ/16πG) = k⁴/16π (A₁ + A₂ η + A₃ dl/dt),   −d/dt (1/16πG) = k²/16π (B₁ + B₂ η + B₃ dl/dt)
 * these are the three numbers A, and then B, in four dimensions. Matter adds to the first of each.
 */
export function first(l: number, kind: Int): Vec3 {
  if (kind === 3) {
    const y = 1 + 2 * l;
    const a = (5 * y * y) / Math.PI;
    return [a * y - 4 / Math.PI, (a * y) / 6, a];
  }
  const x = Math.max(1 - 2 * l, 1e-3);
  return [(1 + 8 * l) / (Math.PI * x), 5 / (6 * Math.PI * x), 0];
}
export function second(l: number, kind: Int): Vec3 {
  const x = Math.max(1 - 2 * l, 1e-3);
  if (kind === 0)
    return [
      -(11 - 18 * l + 28 * l * l) / (3 * Math.PI * x * x),
      -(1 + 10 * l) / (12 * Math.PI * x * x),
      0,
    ];
  if (kind === 1)
    return [
      -(105 - 212 * l + 200 * l * l) / (24 * Math.PI * x * x),
      -(29 - 9 * l) / (72 * Math.PI * x * x),
      0,
    ];
  if (kind === 2) return [-(23 - 20 * l) / (3 * Math.PI * x), -13 / (12 * Math.PI * x), 0];
  const y = 1 + 2 * l;
  return [
    -(10 + 13 * y * y) / (3 * Math.PI),
    (-13 * y * y) / (12 * Math.PI),
    (-13 * y) / (3 * Math.PI),
  ];
}

/**
 * The flow (dL/dt, dG/dt) with t = ln k, times a third number, which vanishes where the flow breaks down and is
 * positive on this side of it. L and G are l and g in units of `unit`: with a unit as small as 10⁻⁶⁰ they still are
 * numbers of ordinary size, and the rest is nought, as it should be. `bosons` and `fields` are what matter adds.
 */
export function flow(L: number, G: number, unit: number, kind: Int, bosons: number, fields: number): Vec3 {
  const l = unit * L;
  const g = unit * G;
  const A = first(l, kind);
  const B = second(l, kind);
  const a = A[0] + bosons;
  const b = B[0] + fields;
  const pair = A[1] * B[2] - A[2] * B[1];
  const whole = 2 + (2 * B[1] - A[2] - 2 * B[2] * l) * g + pair * g * g;
  const more = a + 2 * (b - A[2]) * l - 4 * B[2] * l * l + (a * B[1] - A[1] * b + 2 * pair * l) * g;
  const less = 2 * (b - 2 * B[2] * l) + (a * B[2] - A[2] * b) * g;
  return [-2 * L * whole + more * G, 2 * G * whole + less * g * G, whole];
} // prettier-ignore
