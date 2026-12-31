import type { Shape } from '../../look/bodies';
import { together, tube } from '../../look/shapes';

type Place = readonly number[];
const sub = (a: Place, b: Place) => a.map((x, k) => x - b[k]);
const dot = (a: Place, b: Place) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Place, b: Place) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** Light plays on the faces as if they were very slightly domed, by this angle at the distance 1. */
const PILLOW = 0.35;

/**
 * A flat triangle, seen from outside in the order a, b, c, of small ones in rows from a to the opposite edge,
 * finer near the edges. Its paint knows the row as `more.x`, from 0 to 1.
 */
function face(a: Place, b: Place, c: Place, normal: Place, fine: number): Shape {
  const [places, normals, extra, index]: number[][] = [[], [], [], []];
  const ease = (t: number) => t - Math.sin(2 * Math.PI * t) / 9;
  const middle = a.map((x, k) => (x + b[k] + c[k]) / 3);
  for (let i = 0; i <= fine; i++)
    for (let j = 0; j <= i; j++) {
      const [s, t] = [ease(i / fine), i ? ease(j / i) : 0];
      const p = a.map((x, k) => (1 - s) * x + s * ((1 - t) * b[k] + t * c[k]));
      const n = normal.map((x, k) => x + PILLOW * (p[k] - middle[k]));
      const size = Math.hypot(...n);
      places.push(...p);
      normals.push(...n.map((x) => x / size));
      extra.push(s, 0, 0, 0);
      const [here, below] = [(i * (i + 1)) / 2 + j, ((i + 1) * (i + 2)) / 2 + j];
      if (i < fine) index.push(here, below, below + 1);
      if (i < fine && j < i) index.push(here, below + 1, here + 1);
    }
  return {
    places: Float32Array.from(places),
    normals: Float32Array.from(normals),
    extra: Float32Array.from(extra),
    index: Uint32Array.from(index),
  };
}

/** Everything within the distance r of the convex hull of a few corners: a stone with polished edges. */
export function stone(corners: readonly Place[], r: number, fine = 14): Shape {
  const parts: Shape[] = [];
  const edges = new Set<string>();
  corners.forEach((a, i) =>
    corners.forEach((b, j) =>
      corners.forEach((c, k) => {
        if (i >= j || i >= k || j === k) return;
        const n = cross(sub(b, a), sub(c, a));
        const size = Math.hypot(...n);
        // A face has all other corners behind it.
        if (
          size < 1e-9 ||
          corners.some((p, m) => ![i, j, k].includes(m) && dot(n, sub(p, a)) > 1e-9 * size)
        )
          return;
        const out = n.map((x) => x / size);
        const lift = (p: Place) => p.map((x, m) => x + r * out[m]);
        parts.push(face(lift(a), lift(b), lift(c), out, fine));
        for (const [p, q] of [[i, j], [j, k], [k, i]]) edges.add(`${Math.min(p, q)} ${Math.max(p, q)}`); // prettier-ignore
      }),
    ),
  );
  for (const e of edges) {
    const [p, q] = e.split(' ').map((x) => corners[Number(x)]);
    parts.push(tube(Array.from({ length: fine }, (_, t) => p.map((x, m) => x + (t / (fine - 1)) * (q[m] - x))), r, false, 16)); // prettier-ignore
  }
  return together(parts);
}
