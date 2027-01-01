import { follow } from '../../maths/ode';

/**
 * A field on a space that flows into a black hole, in the frame that falls with it (Corley and Jacobson hep-th/9601073):
 * (∂t + ∂x v)(∂t + v ∂x) φ = −F² φ. Space has a grain of size 1, and F says how waves run there. `slow`: as on a
 * lattice, F² = 4 sin²(k/2), with x continuous. `fast`: F² = k² + k⁴/12 (Corley hep-th/9710075).
 */
export type Grain = 'slow' | 'fast';
export const F = (k: number, grain: Grain): number =>
  grain === 'slow' ? 2 * Math.abs(Math.sin(k / 2)) : Math.abs(k) * Math.sqrt(1 + (k * k) / 12);
/** How fast waves run through space itself: dF/dk. */
const speed = (k: number, grain: Grain): number =>
  grain === 'slow'
    ? Math.sign(Math.sin(k / 2)) * Math.cos(k / 2)
    : (Math.sign(k) * (1 + (k * k) / 6)) / Math.sqrt(1 + (k * k) / 12);

/** The velocity of space: −1, that of light, at the horizon x = 0, −1/2 far outside and −3/2 far inside. */
export const velocity = (x: number, kappa: number): number =>
  0.5 * Math.sign(x) * Math.sqrt(Math.tanh((2 * kappa * x) ** 2)) - 1;
function pull(x: number, kappa: number): number {
  const y = Math.abs(2 * kappa * x);
  return y < 1e-6 ? kappa : (kappa * y) / (Math.cosh(y * y) ** 2 * Math.sqrt(Math.tanh(y * y)));
}
export const temperature = (kappa: number): number => kappa / (2 * Math.PI);
/** Hawking's law: how many particles there are at an energy, in units of the temperature. */
export const law = (q: number): number => 1 / Math.expm1(q);

/** The wave number of a particle of this energy, far outside. */
export function outgoing(omega: number, grain: Grain): number {
  let [low, high] = [0, 2 * omega + 0.5];
  for (let i = 0; i < 80; i++) {
    const k = (low + high) / 2;
    if (F(k, grain) - k / 2 < omega) low = k;
    else high = k;
  }
  return (low + high) / 2;
}

export interface Packet {
  grain: Grain;
  /** The gravity at the horizon, in units of the inverse grain. */
  kappa: number;
  /** The energy of the particle over the temperature of the hole. */
  q: number;
}
/** The width of the packet in k, over k itself. */
const WIDTH = 0.24;
export function shape({ grain, kappa, q }: Packet) {
  const k = outgoing(q * temperature(kappa), grain);
  const width = WIDTH * k;
  // Where its middle is at the time 0: all of it has left the hole by then.
  const at = 4.6 / width + 4 / kappa;
  return { k, width, at };
}

/** The path of a point of the packet, back in time from a place outside: dx/dt = F′ + v, dk/dt = −v′ k. */
export function ray({ grain, kappa }: Packet, x: number, k: number, times: readonly number[]): [number, number][] {
  const out: [number, number][] = [];
  let state = [x, k];
  let t = 0;
  for (const next of times) {
    if (next !== t)
      state = follow((_, [x, k]) => [speed(k, grain) + velocity(x, kappa), -pull(x, kappa) * k], t, state, next, { tolerance: 1e-11, step: 0.1 });
    out.push([state[0], state[1]]);
    t = next;
  }
  return out;
} // prettier-ignore
/** That of light where space has no grain: it never leaves the horizon. */
export function light(kappa: number, x: number, times: readonly number[]): number[] {
  let [at, t] = [Math.log(x), 0];
  return times.map((next) => {
    if (next !== t)
      [at] = follow((_, [l]) => [(1 + velocity(Math.exp(l), kappa)) / Math.exp(l)], t, [at], next, { tolerance: 1e-10, step: 0.1 }); // prettier-ignore
    t = next;
    return Math.exp(at);
  });
}
