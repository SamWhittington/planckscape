/** A table of numbers on whole steps as a sea: the smoothest water through them. */

/**
 * The water between the entries of a table with `wide` columns: the one surface through all of them
 * that has no ripples shorter than two steps. `fine` places to a step, and a margin of one step in
 * which it comes to rest; of each place the height and its slopes, per step.
 */
export function water(
  table: Float64Array,
  wide: number,
  fine: number,
): { data: Float32Array; width: number; height: number } {
  const high = table.length / wide;
  const rows = (n: number) => {
    const size = (n + 1) * fine;
    const m = new Float64Array(size * n);
    for (let i = 0; i < size; i++) {
      const x = (i + 0.5) / fine - 1;
      const past = Math.max(0, -x, x - n + 1);
      const rest = Math.cos((Math.PI / 2) * Math.min(1, past)) ** 2;
      for (let k = 0; k < n; k++) {
        const a = Math.PI * (x - k);
        m[i * n + k] = rest * (Math.abs(a) < 1e-9 ? 1 : Math.sin(a) / a);
      }
    }
    return { m, size };
  };
  const [X, Y] = [rows(wide), rows(high)];
  const half = new Float64Array(high * X.size);
  for (let j = 0; j < high; j++)
    for (let i = 0; i < X.size; i++) {
      let s = 0;
      for (let k = 0; k < wide; k++) s += X.m[i * wide + k] * table[j * wide + k];
      half[j * X.size + i] = s;
    }
  const full = new Float64Array(Y.size * X.size);
  for (let j = 0; j < Y.size; j++)
    for (let k = 0; k < high; k++) {
      const w = Y.m[j * high + k];
      for (let i = 0; i < X.size; i++) full[j * X.size + i] += w * half[k * X.size + i];
    }
  const data = new Float32Array(4 * full.length);
  const at = (i: number, j: number) =>
    i < 0 || j < 0 || i >= X.size || j >= Y.size ? 0 : full[j * X.size + i];
  for (let j = 0; j < Y.size; j++)
    for (let i = 0; i < X.size; i++)
      data.set(
        [
          at(i, j),
          ((at(i + 1, j) - at(i - 1, j)) * fine) / 2,
          ((at(i, j + 1) - at(i, j - 1)) * fine) / 2,
          0,
        ],
        4 * (j * X.size + i),
      );
  return { data, width: X.size, height: Y.size };
}
