/** Points spread evenly over a sphere, and the triangles between them, counterclockwise from outside. */
export interface Icosphere {
  points: number[][];
  triangles: Uint32Array;
}

const G = (1 + Math.sqrt(5)) / 2;
const unit = (v: readonly number[]) => v.map((x) => x / Math.hypot(...v));

/** An icosahedron, divided so many times; the points of a coarser one come first. */
export function icosphere(times: number): Icosphere {
  // prettier-ignore
  const points = [
    [-1, G, 0], [1, G, 0], [-1, -G, 0], [1, -G, 0], [0, -1, G], [0, 1, G],
    [0, -1, -G], [0, 1, -G], [G, 0, -1], [G, 0, 1], [-G, 0, -1], [-G, 0, 1],
  ].map(unit);
  // prettier-ignore
  let faces = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4],
    [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8],
    [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];
  for (let k = 0; k < times; k++) {
    const made = new Map<number, number>();
    const half = (a: number, b: number): number => {
      const key = Math.min(a, b) * 1e7 + Math.max(a, b);
      const old = made.get(key);
      if (old !== undefined) return old;
      made.set(key, points.length);
      return points.push(unit(points[a].map((x, i) => x + points[b][i]))) - 1;
    };
    faces = faces.flatMap(([a, b, c]) => {
      const [p, q, r] = [half(a, b), half(b, c), half(c, a)];
      return [
        [a, p, r],
        [p, b, q],
        [r, q, c],
        [p, q, r],
      ];
    });
  }
  return { points, triangles: new Uint32Array(faces.flat()) };
}
