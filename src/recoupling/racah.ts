/** 6j symbols in whole numbers, where every digit is right: the measure for all faster ways. */
const factorials = [1n];
const factorial = (n: number): bigint => {
  for (let i = factorials.length; i <= n; i++) factorials.push(factorials[i - 1] * BigInt(i));
  return factorials[n];
};

/** A quotient of whole numbers of any length as a floating-point number. */
function quotient(p: bigint, q: bigint): number {
  const shift = q.toString(2).length - p.toString(2).length + 64;
  const x = shift > 0 ? (p << BigInt(shift)) / q : p / (q << BigInt(-shift));
  // In two steps, or the power of two could leave the range before the product does.
  return Number(x) * 2 ** -Math.trunc(shift / 2) * 2 ** -(shift - Math.trunc(shift / 2));
}

/** The 6j symbol {a b c; d e f} by Racah's sum; 0 where the spins do not fit. */
export function racah(a: number, b: number, c: number, d: number, e: number, f: number): number {
  const triads = [
    [a, b, c],
    [a, e, f],
    [d, b, f],
    [d, e, c],
  ];
  const fits = ([x, y, z]: number[]) =>
    Number.isInteger(x + y + z) && Math.abs(x - y) <= z && z <= x + y;
  if (!triads.every(fits)) return 0;
  const T = triads.map(([x, y, z]) => x + y + z);
  const Q = [a + b + d + e, b + c + e + f, c + a + f + d];
  const product = (list: number[]) => list.reduce((s, n) => s * factorial(n), 1n);
  // The terms over the common denominator of all.
  const [low, high] = [Math.max(...T), Math.min(...Q)];
  const below = [...T.map((t) => high - t), ...Q.map((q) => q - low)];
  const common = product(below);
  let sum = 0n;
  for (let t = low; t <= high; t++) {
    const term =
      factorial(t + 1) * (common / product([...T.map((x) => t - x), ...Q.map((q) => q - t)]));
    sum += t % 2 ? -term : term;
  }
  const up = product(triads.flatMap(([x, y, z]) => [x + y - z, y + z - x, z + x - y]));
  const down = product(T.map((t) => t + 1));
  const value = Math.sqrt(quotient(sum * sum * up, common * common * down));
  return sum < 0n ? -value : value;
}
