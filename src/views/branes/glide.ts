import { Spring } from '../../maths/spring';
import type { Shape } from '../../look/bodies';

/** Steps along each side of the six faces of a cube round the sphere of z, at whose nodes two bodies are compared. */
const STEPS = 64;
const ROW = STEPS + 1;
const NODES = 6 * ROW * ROW;
/** Place and normal. */
const SIZE = 6;
/** The axis that leads out of each face, and the two along it. */
const AXES = [0, 1, 2].flatMap((a) => [1, -1].map((sign) => [a, (a + 1) % 3, (a + 2) % 3, sign]));

/** Place and normal of a body at each node: triangle by triangle, for lines on it are straight on the faces too. */
export function field({ places, normals, extra, index }: Required<Omit<Shape, 'tints'>>) {
  const out = new Float32Array(SIZE * NODES);
  const flat = new Float64Array(6);
  const ahead = new Float64Array(3);
  AXES.forEach(([a, b, c, sign], face) => {
    for (let t = 0; t < index.length; t += 3) {
      let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
      let seen = true;
      for (let k = 0; k < 3 && seen; k++) {
        const e = 4 * index[t + k];
        ahead[k] = sign * extra[e + a];
        seen = ahead[k] > 0.1;
        const x = (flat[2 * k] = ((extra[e + b] / ahead[k] + 1) * STEPS) / 2);
        const y = (flat[2 * k + 1] = ((extra[e + c] / ahead[k] + 1) * STEPS) / 2);
        [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
      }
      if (!seen) continue;
      const [ax, ay, bx, by, cx, cy] = flat;
      const all = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (!all) continue;
      for (let j = Math.max(0, Math.ceil(y0 - 1e-6)); j <= Math.min(STEPS, y1 + 1e-6); j++)
        for (let i = Math.max(0, Math.ceil(x0 - 1e-6)); i <= Math.min(STEPS, x1 + 1e-6); i++) {
          const u = ((bx - i) * (cy - j) - (by - j) * (cx - i)) / all;
          const v = ((cx - i) * (ay - j) - (cy - j) * (ax - i)) / all;
          if (Math.min(u, v, 1 - u - v) < -1e-5) continue;
          // What is even on the triangle in space is not so on the face, which is seen from the middle.
          const w = [u / ahead[0], v / ahead[1], (1 - u - v) / ahead[2]];
          const sum = w[0] + w[1] + w[2];
          const at = SIZE * ((face * ROW + j) * ROW + i);
          for (let d = 0; d < 3; d++) {
            out[at + d] = out[at + 3 + d] = 0;
            for (let k = 0; k < 3; k++) {
              out[at + d] += (w[k] / sum) * places[3 * index[t + k] + d];
              out[at + 3 + d] += (w[k] / sum) * normals[3 * index[t + k] + d];
            }
          }
        }
    }
  });
  return out;
}

/** The body that is seen on its way to the one that was computed last. */
export class Glide {
  private readonly spring = new Spring(SIZE * NODES, 2e-4);
  private last: Float32Array | null = null;

  get moving(): boolean {
    return this.spring.moving;
  }
  /** The next body, by its field: for now one goes on seeing what one saw. */
  to(next: Float32Array): void {
    if (this.last) this.spring.shift(this.last, next);
    this.last = next;
  }
  step(dt: number): boolean {
    return this.spring.step(dt);
  }
  stop(): void {
    this.spring.stop();
  }

  /** Adds to places and normals of the body computed last, each at its place on the sphere of z, what they still differ by. */
  seen(
    extra: ArrayLike<number>,
    stride: number,
    places: ArrayLike<number>,
    normals: ArrayLike<number>,
  ): [Float32Array, Float32Array] {
    const [X, N] = [Float32Array.from(places), Float32Array.from(normals)];
    const { off } = this.spring;
    for (let p = 0, v = 0; v < X.length; p += stride, v += 3) {
      const size = [Math.abs(extra[p]), Math.abs(extra[p + 1]), Math.abs(extra[p + 2])];
      const a = size[0] > size[1] ? (size[0] > size[2] ? 0 : 2) : size[1] > size[2] ? 1 : 2;
      const face = 2 * a + (extra[p + a] > 0 ? 0 : 1);
      const x = ((extra[p + ((a + 1) % 3)] / size[a] + 1) * STEPS) / 2;
      const y = ((extra[p + ((a + 2) % 3)] / size[a] + 1) * STEPS) / 2;
      const [i, j] = [Math.min(STEPS - 1, Math.floor(x)), Math.min(STEPS - 1, Math.floor(y))];
      const [s, t] = [x - i, y - j];
      const at = SIZE * ((face * ROW + j) * ROW + i);
      const up = at + SIZE * ROW;
      const mix = (k: number) =>
        (1 - t) * ((1 - s) * off[at + k] + s * off[at + SIZE + k]) +
        t * ((1 - s) * off[up + k] + s * off[up + SIZE + k]);
      const [nx, ny, nz] = [N[v] + mix(3), N[v + 1] + mix(4), N[v + 2] + mix(5)];
      const long = Math.hypot(nx, ny, nz) || 1;
      for (let k = 0; k < 3; k++) X[v + k] += mix(k);
      N[v] = nx / long;
      N[v + 1] = ny / long;
      N[v + 2] = nz / long;
    }
    return [X, N];
  }
}
