/** Random numbers that come back the same for the same seed. */
export interface Chance {
  /** Between 0 and 1, both excluded. */
  uniform(): number;
  normal(): number;
  /** Of the gamma distribution with this shape, at least 1/2 (Marsaglia and Tsang 2000). */
  gamma(shape: number): number;
  /** Goes on with another stream of the same seed. */
  turn(stream: number): void;
}

/** Another stream for every pair of numbers: mulberry32, started from a hash of both. */
export function chance(seed: number, stream = 0): Chance {
  let a = 0;
  let spare = NaN;
  const turn = (stream: number) => {
    a = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(stream + 0x6d2b79f5, 0xc2b2ae35);
    a = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d);
    a ^= a >>> 13;
    spare = NaN;
  };
  turn(stream);
  const uniform = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) + 0.5) / 4294967296;
  };
  const normal = () => {
    if (spare === spare) {
      const x = spare;
      spare = NaN;
      return x;
    }
    const r = Math.sqrt(-2 * Math.log(uniform()));
    const f = 2 * Math.PI * uniform();
    spare = r * Math.sin(f);
    return r * Math.cos(f);
  };
  const gamma = (shape: number): number => {
    if (shape < 1) return gamma(shape + 1) * uniform() ** (1 / shape);
    const d = shape - 1 / 3;
    for (;;) {
      const x = normal();
      const v = (1 + x / Math.sqrt(9 * d)) ** 3;
      if (v > 0 && Math.log(uniform()) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v;
    }
  };
  return { uniform, normal, gamma, turn };
}
