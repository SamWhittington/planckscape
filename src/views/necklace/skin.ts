/**
 * The one packing of circles on a sphere whose circles touch as the corners of a triangulation do
 * (Koebe, Andreev and Thurston), so placed that the mean of the points of touch is the centre
 * (Springborn, math/0401005): unique but for turns.
 *
 * A circle with centre c and angular radius r is the vector (c, cos r) / sin r of Minkowski space. Two
 * circles touch where the product of their vectors is -1, and Moebius maps are Lorentz transformations.
 */
export interface Skin {
  /** Corners of the triangles, counterclockwise from outside, numbered from 0. */
  triangles: Int32Array;
  /** The circles: four numbers for each corner. */
  circles: Float64Array;
}

/** Turns triangles so that neighbours agree, and lists for each side a b of a triangle the triangle. */
function orient(triangles: Int32Array, n: number): Map<number, number> {
  const sides = new Map<number, number[]>();
  const count = triangles.length / 3;
  const key = (a: number, b: number) => Math.min(a, b) * n + Math.max(a, b);
  for (let t = 0; t < count; t++)
    for (let i = 0; i < 3; i++) {
      const k = key(triangles[3 * t + i], triangles[3 * t + ((i + 1) % 3)]);
      const list = sides.get(k);
      if (list) list.push(t);
      else sides.set(k, [t]);
    }
  const of = new Map<number, number>();
  const done = new Uint8Array(count);
  const queue = [0];
  done[0] = 1;
  for (const t of queue)
    for (let i = 0; i < 3; i++) {
      const [a, b] = [triangles[3 * t + i], triangles[3 * t + ((i + 1) % 3)]];
      of.set(a * n + b, t);
      const pair = sides.get(key(a, b))!;
      const u = pair[0] === t ? pair[1] : pair[0];
      if (done[u]) continue;
      done[u] = 1;
      queue.push(u);
      const c = triangles.subarray(3 * u, 3 * u + 3).find((v) => v !== a && v !== b)!;
      triangles.set([b, a, c], 3 * u);
    }
  return of;
}

/** Logarithms of the radii in the plane, with triangle 0 outside: Newton's method for angles that sum to a full turn. */
function radii(triangles: Int32Array, n: number): Float64Array {
  const u = new Float64Array(n);
  const inner = new Uint8Array(n).fill(1);
  for (let i = 0; i < 3; i++) inner[triangles[i]] = 0;
  const m = triangles.length;
  const [r, miss, sum] = [new Float64Array(n), new Float64Array(n), new Float64Array(n)];
  /** The change of the angle at one end of a side with the size of the other, three for each triangle. */
  const pull = new Float64Array(m);
  const measure = (at: Float64Array): number => {
    for (let i = 0; i < n; i++) r[i] = Math.exp(at[i]);
    miss.fill(2 * Math.PI);
    sum.fill(0);
    for (let t = 3; t < m; t += 3) {
      const [a, b, c] = [triangles[t], triangles[t + 1], triangles[t + 2]];
      const [p, q, s] = [r[a], r[b], r[c]];
      const h = Math.sqrt((p * q * s) / (p + q + s));
      miss[a] -= 2 * Math.atan(h / p);
      miss[b] -= 2 * Math.atan(h / q);
      miss[c] -= 2 * Math.atan(h / s);
      const [x, y, z] = [h / (p + q), h / (q + s), h / (s + p)];
      pull[t] = x;
      pull[t + 1] = y;
      pull[t + 2] = z;
      sum[a] += x + z;
      sum[b] += x + y;
      sum[c] += y + z;
    }
    let worst = 0;
    for (let i = 0; i < n; i++)
      if (inner[i]) worst = Math.max(worst, Math.abs(miss[i]));
      else miss[i] = 0;
    return worst;
  };
  const [d, res, dir, out, next] = Array.from({ length: 5 }, () => new Float64Array(n));
  let worst = measure(u);
  for (let turn = 0; turn < 60 && worst > 1e-11; turn++) {
    // Conjugate gradients, scaled by the diagonal: too large a circle has too small an angle.
    d.fill(0);
    let rho = 0;
    for (let i = 0; i < n; i++) {
      res[i] = -miss[i];
      dir[i] = inner[i] ? res[i] / sum[i] : 0;
      rho += res[i] * dir[i];
    }
    const enough = rho * Math.min(1e-4, worst * worst) + 1e-30;
    for (let k = 0; k < 4 * n && rho > enough; k++) {
      for (let i = 0; i < n; i++) out[i] = inner[i] ? sum[i] * dir[i] : 0;
      for (let t = 3; t < m; t += 3)
        for (let i = 0; i < 3; i++) {
          const [a, b] = [triangles[t + i], triangles[t + ((i + 1) % 3)]];
          if (inner[a]) out[a] -= pull[t + i] * dir[b];
          if (inner[b]) out[b] -= pull[t + i] * dir[a];
        }
      let c = 0;
      for (let i = 0; i < n; i++) c += dir[i] * out[i];
      const a = rho / c;
      let now = 0;
      for (let i = 0; i < n; i++) {
        d[i] += a * dir[i];
        res[i] -= a * out[i];
        if (inner[i]) now += (res[i] * res[i]) / sum[i];
      }
      for (let i = 0; i < n; i++) dir[i] = inner[i] ? res[i] / sum[i] + (now / rho) * dir[i] : 0;
      rho = now;
    }
    // Shorter steps until it is better.
    let step = 1;
    const was = worst;
    do {
      for (let i = 0; i < n; i++) next[i] = u[i] + step * d[i];
      worst = measure(next);
      step /= 2;
    } while (worst > was * (1 - step / 2) && step > 1e-4);
    u.set(next);
  }
  return u;
}

/** Packs a triangulated sphere without double sides; its corners are 0 … n - 1. Turns the triangles outwards. */
export function pack(triangles: Int32Array, n: number): Skin {
  // The outermost circles are large: those round the corner with most neighbours.
  const degree = new Int32Array(n);
  for (const v of triangles) degree[v]++;
  let [first, most] = [0, 0];
  for (let t = 0; t < triangles.length; t += 3) {
    const d = degree[triangles[t]] * degree[triangles[t + 1]] * degree[triangles[t + 2]];
    if (d > most) [first, most] = [t, d];
  }
  const outside = triangles.slice(first, first + 3);
  triangles.copyWithin(first, 0, 3);
  triangles.set(outside);
  const of = orient(triangles, n);
  const r = radii(triangles, n).map(Math.exp);

  // Lay them out in the plane, one after another beside two that touch. Triangle 0 is seen from behind.
  const [x, y] = [new Float64Array(n), new Float64Array(n)];
  const placed = new Uint8Array(n);
  const [a, b, c] = triangles;
  x[b] = r[a] + r[b];
  placed[a] = placed[b] = 1;
  const queue = [of.get(b * n + a)!];
  const seen = new Uint8Array(triangles.length / 3);
  seen[0] = seen[queue[0]] = 1;
  for (const t of queue)
    for (let i = 0; i < 3; i++) {
      const [p, q, s] = [0, 1, 2].map((k) => triangles[3 * t + ((i + k) % 3)]);
      if (placed[p] && placed[q] && !placed[s]) {
        const [d, e] = [r[p] + r[q], r[p] + r[s]];
        const h = Math.sqrt((r[p] * r[q] * r[s]) / (r[p] + r[q] + r[s]));
        const f = 2 * Math.atan(h / r[p]);
        const [ux, uy] = [(x[q] - x[p]) / d, (y[q] - y[p]) / d];
        x[s] = x[p] + e * (Math.cos(f) * ux - Math.sin(f) * uy);
        y[s] = y[p] + e * (Math.cos(f) * uy + Math.sin(f) * ux);
        placed[s] = 1;
      }
      const u = of.get(q * n + p)!;
      if (!seen[u]) {
        seen[u] = 1;
        queue.push(u);
      }
    }
  const [mx, my] = [(x[a] + x[b] + x[c]) / 3, (y[a] + y[b] + y[c]) / 3];
  const circles = new Float64Array(4 * n);
  for (let i = 0; i < n; i++) {
    // Mirrored, for from outside the sphere the plane is seen from below.
    const [p, q] = [x[i] - mx, my - y[i]];
    const k = p * p + q * q - r[i] * r[i];
    circles.set([p / r[i], q / r[i], (k - 1) / (2 * r[i]), (k + 1) / (2 * r[i])], 4 * i);
  }
  settle(triangles, circles);
  return { triangles, circles };
}

/** Moves the mean of the points where circles touch to the centre, by boosts against it. */
function settle(triangles: Int32Array, circles: Float64Array): void {
  for (let turn = 0; turn < 200; turn++) {
    const m = [0, 0, 0];
    // Each side comes twice.
    for (let t = 0; t < triangles.length; t++) {
      const [i, j] = [4 * triangles[t], 4 * triangles[t % 3 === 2 ? t - 2 : t + 1]];
      const w = circles[i + 3] + circles[j + 3];
      for (let k = 0; k < 3; k++) m[k] += (circles[i + k] + circles[j + k]) / w / triangles.length;
    }
    const size = Math.hypot(...m);
    if (size < 1e-12) return;
    // The best first guess for points spread evenly is 3/2 of the mean.
    const v = Math.min(0.9, 1.5 * size);
    const g = 1 / Math.sqrt(1 - v * v);
    const e = m.map((z) => z / size);
    for (let i = 0; i < circles.length; i += 4) {
      const along = circles[i] * e[0] + circles[i + 1] * e[1] + circles[i + 2] * e[2];
      const w = circles[i + 3];
      const d = g * (along - v * w) - along;
      for (let k = 0; k < 3; k++) circles[i + k] += d * e[k];
      circles[i + 3] = g * (w - v * along);
    }
  }
}

/** The angular radii of the circles. */
export const sizes = ({ circles }: Skin): number[] =>
  Array.from({ length: circles.length / 4 }, (_, i) => Math.atan2(1, circles[4 * i + 3]));
