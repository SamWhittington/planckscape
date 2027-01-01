import { BufferAttribute, BufferGeometry } from 'three';

/** A grid of m by n cells: for each corner its place as `cell`, between −1 and 1 both ways. */
export function grid(m: number, n: number): BufferGeometry {
  const cell = new Float32Array(2 * (m + 1) * (n + 1));
  const index = new Uint32Array(6 * m * n);
  for (let j = 0; j <= n; j++)
    for (let i = 0; i <= m; i++)
      cell.set([(2 * i) / m - 1, (2 * j) / n - 1], 2 * (j * (m + 1) + i));
  for (let j = 0, k = 0; j < n; j++)
    for (let i = 0; i < m; i++, k += 6) {
      const a = j * (m + 1) + i;
      index.set([a, a + 1, a + m + 2, a, a + m + 2, a + m + 1], k);
    }
  return new BufferGeometry()
    .setAttribute('cell', new BufferAttribute(cell, 2))
    .setIndex(new BufferAttribute(index, 1));
}
