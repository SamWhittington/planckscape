import { centred, move } from '../../maths/lorentz';
import { clausen, Surface } from './rivin';
import { branching } from './sample';

export interface Stone {
  /** The corners on the sphere, three numbers each, with their mean in the middle. */
  corners: Float64Array;
  /** The facets, counterclockwise from outside. */
  faces: [number, number, number][];
  /** By how much the shifts along its edges miss those of the surface. */
  miss: number;
  steps: number;
}

/** The stone whose skin is a random surface with so many cusps. */
export const stoneOf = (cusps: number, seed: number): Stone =>
  fit(Surface.of(branching(cusps, seed)));

export function fit(surface: Surface): Stone {
  const steps = surface.solve();
  const z = surface.layout();
  const n = surface.corners;
  // The middle and the size of the plane's part, so that the map to the sphere wastes no digits.
  const mean = (k: number) =>
    z.reduce((s, x, i) => (i > 1 && i % 2 === k ? s + x : s), 0) / (n - 1);
  const [x0, y0] = [mean(0), mean(1)];
  let size = 0;
  for (let i = 1; i < n; i++) size += Math.hypot(z[2 * i] - x0, z[2 * i + 1] - y0) / (n - 1);
  const corners = new Float64Array(3 * n);
  corners[2] = 1;
  for (let i = 1; i < n; i++) {
    const [x, y] = [(z[2 * i] - x0) / size, (z[2 * i + 1] - y0) / size];
    const r = x * x + y * y;
    corners.set([(2 * x) / (1 + r), (2 * y) / (1 + r), (r - 1) / (1 + r)], 3 * i);
  }
  move(centred(corners), corners, corners);
  // Seen from below the plane turns the other way.
  return {
    corners,
    faces: surface.faces().map(([a, b, c]) => [a, c, b]),
    miss: surface.miss(corners),
    steps,
  };
}

/** The convex hull of points on the sphere, one after another (three numbers each); all are corners. */
export function hull(p: ArrayLike<number>): Stone['faces'] {
  const n = p.length / 3;
  /** Six times the volume of a tetrahedron: positive where d is outside the facet a, b, c. */
  const above = (a: number, b: number, c: number, d: number) => {
    const [x, y, z] = [p[3 * a], p[3 * a + 1], p[3 * a + 2]];
    const [bx, by, bz] = [p[3 * b] - x, p[3 * b + 1] - y, p[3 * b + 2] - z];
    const [cx, cy, cz] = [p[3 * c] - x, p[3 * c + 1] - y, p[3 * c + 2] - z];
    const [dx, dy, dz] = [p[3 * d] - x, p[3 * d + 1] - y, p[3 * d + 2] - z];
    return (by * cz - bz * cy) * dx + (bz * cx - bx * cz) * dy + (bx * cy - by * cx) * dz;
  };
  let faces: Stone['faces'] =
    above(0, 1, 2, 3) < 0
      ? [[0, 1, 2], [0, 3, 1], [1, 3, 2], [2, 3, 0]] // prettier-ignore
      : [[0, 2, 1], [0, 1, 3], [1, 2, 3], [2, 0, 3]]; // prettier-ignore
  for (let d = 4; d < n; d++) {
    const seen = faces.map(([a, b, c]) => above(a, b, c, d) > 0);
    // The rim of what the new corner sees: edges of which only one side is seen.
    const rim = new Set<number>();
    faces.forEach((f, i) => {
      if (seen[i]) f.forEach((a, k) => rim.add(a * n + f[(k + 1) % 3]));
    });
    faces = faces.filter((_, i) => !seen[i]);
    for (const e of rim) {
      const [a, b] = [Math.floor(e / n), e % n];
      if (!rim.has(b * n + a)) faces.push([a, b, d]);
    }
  }
  return faces;
}

/** The volume in hyperbolic space: ideal tetrahedra between the first corner and the facets (Milnor 1982). */
export function volume(p: ArrayLike<number>, faces: Stone['faces']): number {
  const apart = (i: number, j: number) =>
    Math.hypot(p[3 * i] - p[3 * j], p[3 * i + 1] - p[3 * j + 1], p[3 * i + 2] - p[3 * j + 2]);
  let sum = 0;
  for (const [a, b, c] of faces) {
    if (!a || !b || !c) continue;
    // Seen from the first corner the facet is a flat triangle with these sides.
    const sides = [apart(b, c) * apart(0, a), apart(c, a) * apart(0, b), apart(a, b) * apart(0, c)];
    for (let k = 0; k < 3; k++) {
      const [x, y, z] = [sides[k], sides[(k + 1) % 3], sides[(k + 2) % 3]];
      const cos = (y * y + z * z - x * x) / (2 * y * z);
      sum += clausen(2 * Math.acos(Math.max(-1, Math.min(1, cos)))) / 2;
    }
  }
  return sum;
}

/** An order for the corners in which each is as far as can be from those before it, and the nearest of these. */
export function cutting(p: ArrayLike<number>): { order: number[]; parent: Int32Array } {
  const n = p.length / 3;
  const parent = new Int32Array(n);
  const far = new Float64Array(n).fill(Infinity);
  const order: number[] = [];
  for (let next = 0; order.length < n;) {
    order.push(next);
    far[next] = -1;
    for (let i = 0; i < n; i++) {
      const d = Math.hypot(p[3 * i] - p[3 * next], p[3 * i + 1] - p[3 * next + 1], p[3 * i + 2] - p[3 * next + 2]); // prettier-ignore
      if (d < far[i]) [far[i], parent[i]] = [d, next];
    }
    next = far.reduce((best, d, i) => (d > far[best] ? i : best), 0);
  }
  return { order, parent };
}
