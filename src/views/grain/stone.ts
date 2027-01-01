import type { Shape } from '../../look/bodies';
import { ball, sheet, together, tube } from '../../look/shapes';
import type { Solid } from './kernel';

type Place = readonly number[];
/** Light plays on a face as if it were very slightly domed, by this angle at the distance 1. */
const PILLOW = 0.22;
/** Each triangle of a face is drawn in so many rows. */
const ROWS = 7;

/** Blues and greens of enamel: by which each face is known while it turns. */
const TINTS = [[0.55, 1, 1.5], [0.5, 1.5, 1.35], [0.45, 0.62, 1.35], [0.7, 1.45, 1.75], [0.4, 1.15, 1.1], [0.62, 0.8, 1.7]]; // prettier-ignore

/** The faces, scaled, each a fan about its centre with finer rows towards the edge, and a hole for an inlay. */
export function faces({ corners, centres, areas }: Solid, size: number, hole: number): Shape {
  const [places, normals, tints, index]: number[][] = [[], [], [], []];
  corners.forEach((ring, i) => {
    const n = [0, 1, 2].map((k) => areas[3 * i + k]);
    const long = Math.hypot(...n);
    const [middle, many] = [centres[i], ring.length];
    const first = places.length / 3;
    for (let row = 0; row <= ROWS; row++)
      for (let k = 0; k < many * ROWS; k++) {
        const [side, t] = [Math.floor(k / ROWS), (k % ROWS) / ROWS];
        const way = [0, 1, 2].map((m) => (1 - t) * ring[side][m] + t * ring[(side + 1) % many][m] - middle[m]); // prettier-ignore
        const free = Math.min(0.7, hole / (size * Math.hypot(...way) || 1));
        const r = free + (1 - free) * Math.sin((Math.PI / 2) * (row / ROWS));
        const p = way.map((x, m) => middle[m] + r * x);
        const up = n.map((x, m) => x / long + PILLOW * (p[m] - middle[m]));
        const s = Math.hypot(...up);
        places.push(...p.map((x) => x * size));
        normals.push(...up.map((x) => x / s));
        tints.push(...TINTS[i % TINTS.length]);
        const wide = many * ROWS;
        const [a, b] = [first + row * wide + k, first + row * wide + ((k + 1) % wide)];
        if (row < ROWS) index.push(a, a + wide, b + wide, a, b + wide, b);
      }
  });
  return {
    places: Float32Array.from(places),
    normals: Float32Array.from(normals),
    tints: Float32Array.from(tints),
    index: Uint32Array.from(index),
  };
}

/** The edges as round wires. */
export function edges({ corners, beside }: Solid, size: number, thick: number): Shape {
  const scaled = (p: Place) => p.map((x) => x * size);
  const parts: Shape[] = [];
  corners.forEach((ring, i) =>
    ring.forEach((p, k) => {
      const q = ring[(k + 1) % ring.length];
      if (beside[i][k] < i) return;
      const long = size * Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      // An edge that has only just come is as short as it is thick.
      parts.push(long < 1e-4 ? ball(scaled(p), thick, 6) : tube([p, q].map(scaled), thick, false, 16)); // prettier-ignore
    }),
  );
  return together(parts);
}

/** A small round inlay at the centre of each face, a little domed. */
export function studs({ centres, areas }: Solid, size: number, radius: number): Shape {
  return together(
    centres.map((c, i) => {
      const n = [0, 1, 2].map((k) => areas[3 * i + k]);
      const long = Math.hypot(...n);
      const out = n.map((x) => x / long);
      const u = Math.abs(out[2]) < 0.8 ? [-out[1], out[0], 0] : [0, -out[2], out[1]];
      const s = Math.hypot(...u);
      const w = [0, 1, 2].map((k) => (out[(k + 1) % 3] * u[(k + 2) % 3] - out[(k + 2) % 3] * u[(k + 1) % 3]) / s); // prettier-ignore
      return sheet(4, 24, (row, k) => {
        const [r, f] = [(radius * row) / 3, (-2 * Math.PI * k) / 24];
        const up = 0.002 + 0.25 * radius * (1 - (row / 3) ** 2);
        return c.map((x, m) => x * size + up * out[m] + r * (Math.cos(f) * (u[m] / s) + Math.sin(f) * w[m])); // prettier-ignore
      }, true); // prettier-ignore
    }),
  );
}
