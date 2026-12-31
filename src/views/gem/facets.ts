import { DataTexture, FloatType, NearestFilter, RGBAFormat } from 'three';
import type { Stone } from './stone';

/** Cells along each side of the map of directions. */
const GRID = 64;
const WIDTH = 256;

/** The octahedron unfolded on a square. */
const direction = (u: number, v: number): [number, number, number] => {
  let [x, y] = [2 * u - 1, 2 * v - 1];
  const z = 1 - Math.abs(x) - Math.abs(y);
  if (z < 0) [x, y] = [(1 - Math.abs(y)) * Math.sign(x), (1 - Math.abs(x)) * Math.sign(y)];
  const n = Math.hypot(x, y, z);
  return [x / n, y / n, z / n];
};
const CELLS = Array.from({ length: GRID * GRID }, (_, i) => {
  const [a, b] = [i % GRID, Math.floor(i / GRID)];
  const middle = direction((a + 0.5) / GRID, (b + 0.5) / GRID);
  const reach = [0, 1, 2, 3].map((k) => {
    const c = direction((a + (k & 1)) / GRID, (b + (k >> 1)) / GRID);
    return Math.acos(Math.min(1, middle[0] * c[0] + middle[1] * c[1] + middle[2] * c[2]));
  });
  const wide = Math.max(...reach) * 1.02;
  return { middle, cos: Math.cos(wide), sin: Math.sin(wide) };
});

/**
 * A stone for the shader. Every plane of a facet cuts a cap off the sphere in which the stone lies. Where a ray leaves the
 * sphere, only the planes whose caps hold that place can have been its way out of the stone: so for each direction
 * their list is kept, and hundreds of facets cost no more than a few.
 */
export class Facets {
  /** Four texels for each facet: its normal and height, then its corners with what makes them hyperbolic. */
  readonly facets = texture(4, 400);
  /** For each direction where its list begins and how long it is. */
  readonly cells = texture(GRID, GRID);
  /** The lists, four numbers in a texel. */
  readonly lists = texture(WIDTH, 256);

  set(p: ArrayLike<number>, faces: Stone['faces']): void {
    const out = this.facets.image.data as Float32Array;
    const caps = new Float64Array(5 * faces.length);
    faces.forEach((f, i) => {
      const [a, b, c] = f.map((k) => [p[3 * k], p[3 * k + 1], p[3 * k + 2]]);
      const [u, v] = [b, c].map((q) => q.map((x, k) => x - a[k]));
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const size = Math.hypot(...n) || 1;
      const m = n.map((x) => x / size);
      const h = m[0] * a[0] + m[1] * a[1] + m[2] * a[2];
      out.set([...m, h], 16 * i);
      const side = (x: number[], y: number[]) => Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
      const [ab, bc, ca] = [side(a, b), side(b, c), side(c, a)];
      out.set([...a, (ab * ca) / bc, ...b, (bc * ab) / ca, ...c, (ca * bc) / ab], 16 * i + 4);
      caps.set([...m, h, Math.sqrt(Math.max(0, 1 - h * h))], 5 * i);
    });
    const cells = this.cells.image.data as Float32Array;
    const lists = this.lists.image.data as Float32Array;
    let at = 0;
    CELLS.forEach(({ middle: [x, y, z], cos, sin }, i) => {
      const first = at;
      for (let f = 0; f < caps.length; f += 5) {
        // Nearer to the middle of the cap than its width and that of the cell together; or both cover all.
        const near = caps[f] * x + caps[f + 1] * y + caps[f + 2] * z;
        const all = caps[f + 3] < -cos;
        if ((all || near > caps[f + 3] * cos - caps[f + 4] * sin) && at < lists.length) lists[at++] = f / 5; // prettier-ignore
      }
      cells.set([first, at - first], 4 * i);
      // Each list begins with a texel of its own.
      at = Math.ceil(at / 4) * 4;
    });
    for (const t of [this.facets, this.cells, this.lists]) t.needsUpdate = true;
  }

  dispose(): void {
    for (const t of [this.facets, this.cells, this.lists]) t.dispose();
  }
}

function texture(width: number, height: number): DataTexture {
  const t = new DataTexture(new Float32Array(4 * width * height), width, height, RGBAFormat, FloatType); // prettier-ignore
  t.minFilter = t.magFilter = NearestFilter;
  return t;
}
