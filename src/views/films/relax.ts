/**
 * Films of least area in hyperbolic space, ds² = (dx² + dy² + dz²)/z² with z > 0, as nets of triangles. The integral
 * of 1/z² over a flat triangle is known exactly, and the net moves along its normals by Newton's method: for a film
 * that moves outwards by the hyperbolic length u the second variation of the area is the integral of
 * |∇u|² + (2 − 2k²) u², where ±k are its principal curvatures; the first part is that of flat space.
 */
/** No film that is stable bends so much: at the last one between two circles |k| is 2.2. */
const TORN = 4;

export interface Net {
  /** Three numbers for each corner. */
  places: Float64Array;
  index: Uint32Array;
  /** The corners at the rims, which stay. */
  fixed: Uint8Array;
  /** So many corners round each row, if the net is a band of rows. */
  round?: number;
}

/**
 * The mean of 1/z² over a triangle whose corners have these heights, by 2, and its derivatives: the second divided
 * difference of −ln z. `out` receives the value and the three derivatives.
 */
export function mean(z1: number, z2: number, z3: number, out: Float64Array): void {
  const m = (z1 + z2 + z3) / 3;
  const d = [z1 / m - 1, z2 / m - 1, z3 / m - 1];
  if (Math.max(Math.abs(d[0]), Math.abs(d[1]), Math.abs(d[2])) < 0.2) {
    // Sum of (−1)^n h_n(d)/(n + 2), with the complete symmetric polynomials h_n.
    const e1 = d[0] + d[1] + d[2];
    const e2 = d[0] * d[1] + d[0] * d[2] + d[1] * d[2];
    const e3 = d[0] * d[1] * d[2];
    let [a, b, c] = [0, 0, 1];
    let value = 0.5;
    const with_ = [1, 1, 1];
    const slope = [-1 / 3, -1 / 3, -1 / 3];
    let sign = -1;
    for (let n = 1; n < 24; n++) {
      [a, b, c] = [b, c, e1 * c - e2 * b + e3 * a];
      value += (sign * c) / (n + 2);
      sign = -sign;
      for (let i = 0; i < 3; i++) {
        with_[i] = c + d[i] * with_[i];
        slope[i] += (sign * with_[i]) / (n + 3);
      }
    }
    out[0] = value / (m * m);
    for (let i = 0; i < 3; i++) out[i + 1] = slope[i] / m ** 3;
    return;
  }
  const z = [z1, z2, z3];
  const order = [0, 1, 2].sort((i, j) => z[i] - z[j]);
  const [a, b, c] = order.map((i) => z[i]);
  /** The first difference of −ln z, and that with one place twice. */
  const once = (x: number, y: number) => {
    const r = (y - x) / x;
    return (Math.abs(r) < 1e-4 ? -(1 - r / 2 + (r * r) / 3) : -Math.log1p(r) / r) / x;
  };
  const twice = (x: number, y: number) => {
    const r = (y - x) / x;
    return (
      (Math.abs(r) < 1e-2
        ? 0.5 - r / 3 + (r * r) / 4 - r ** 3 / 5 + r ** 4 / 6 - r ** 5 / 7
        : (1 - Math.log1p(r) / r) / r) /
      (x * x)
    );
  };
  const value = (once(b, c) - once(a, b)) / (c - a);
  out[0] = value;
  out[order[0] + 1] = (value - twice(a, b)) / (c - a);
  out[order[1] + 1] = (twice(b, c) - twice(b, a)) / (c - a);
  out[order[2] + 1] = (twice(c, b) - value) / (c - a);
}

export interface Film extends Net {
  /** Unit normals. */
  normals: Float64Array;
  /** |k| at each corner. */
  bend: Float64Array;
  /** ∫(n_z/z)² dA over the net, in the measures of flat space. */
  finite: number;
  /** What is left of the first variation, by the size of the area. */
  miss: number;
}

/** The edges of a net, each once: both ends, and which edge lies opposite to each corner of each triangle. */
interface Edges {
  ends: Uint32Array;
  of: Uint32Array;
}
const known = new WeakMap<Uint32Array, Edges>();
function edgesOf(index: Uint32Array, n: number): Edges {
  const old = known.get(index);
  if (old) return old;
  const at = new Map<number, number>();
  const ends: number[] = [];
  const of = index.map((_, h) => {
    const f = h - (h % 3);
    const [i, j] = [index[f + ((h + 1) % 3)], index[f + ((h + 2) % 3)]];
    const key = i < j ? i * n + j : j * n + i;
    let e = at.get(key);
    if (e === undefined) {
      at.set(key, (e = at.size));
      ends.push(i, j);
    }
    return e;
  });
  const edges = { ends: Uint32Array.from(ends), of };
  known.set(index, edges);
  return edges;
}

/**
 * Finds the film near a net, or nothing if it tears; how far it still is from rest is in `miss`. It takes at most so many
 * turns, and no more once no more than `enough` is left.
 */
export function relax(
  { places, index, fixed, round = 0 }: Net,
  turns = 40,
  enough = 1e-6,
): Film | null {
  const n = fixed.length;
  const faces = index.length / 3;
  let X = places.slice();
  let Y = new Float64Array(3 * n);
  const G = new Float64Array(3 * n);
  const N = new Float64Array(3 * n);
  const face = new Float64Array(3 * faces);
  const twice = new Float64Array(faces);
  const share = new Float64Array(faces);
  const mass = new Float64Array(n);
  const bend = new Float64Array(n);
  const tensor = new Float64Array(6 * n);
  const weights = new Float64Array(3 * faces);
  const { ends, of } = edgesOf(index, n);
  const stiff = new Float64Array(ends.length / 2);
  const four = new Float64Array(4);
  const [g, u, r, d, q, diagonal, own] = Array.from({ length: 7 }, () => new Float64Array(n));

  /** The area; with `all` also the first variation, normals and weights. */
  const measure = (X: Float64Array, all: boolean): number => {
    if (all) for (const a of [G, N, mass]) a.fill(0);
    let area = 0;
    for (let f = 0; f < faces; f++) {
      const [i, j, l] = [3 * index[3 * f], 3 * index[3 * f + 1], 3 * index[3 * f + 2]];
      const [ax, ay, az] = [X[j] - X[i], X[j + 1] - X[i + 1], X[j + 2] - X[i + 2]];
      const [bx, by, bz] = [X[l] - X[i], X[l + 1] - X[i + 1], X[l + 2] - X[i + 2]];
      let [nx, ny, nz] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
      const size = Math.hypot(nx, ny, nz) || 1e-300;
      mean(X[i + 2], X[j + 2], X[l + 2], four);
      area += size * four[0];
      if (!all) continue;
      [nx, ny, nz] = [nx / size, ny / size, nz / size];
      face[3 * f] = nx;
      face[3 * f + 1] = ny;
      face[3 * f + 2] = nz;
      twice[f] = size;
      share[f] = size * four[0];
      for (let c = 0; c < 3; c++) {
        const o = c === 0 ? i : c === 1 ? j : l;
        const p = c === 0 ? j : c === 1 ? l : i;
        const s = c === 0 ? l : c === 1 ? i : j;
        // The opposite side, from p to s: the area grows fastest across it.
        const ex = X[s] - X[p];
        const ey = X[s + 1] - X[p + 1];
        const ez = X[s + 2] - X[p + 2];
        G[o] += four[0] * (ny * ez - nz * ey);
        G[o + 1] += four[0] * (nz * ex - nx * ez);
        G[o + 2] += four[0] * (nx * ey - ny * ex) + size * four[c + 1];
        N[o] += size * nx;
        N[o + 1] += size * ny;
        N[o + 2] += size * nz;
        mass[o / 3] += share[f] / 3;
        // Half the cotangent of the angle at o belongs to the side p s.
        const dot =
          (X[p] - X[o]) * (X[s] - X[o]) +
          (X[p + 1] - X[o + 1]) * (X[s + 1] - X[o + 1]) +
          (X[p + 2] - X[o + 2]) * (X[s + 2] - X[o + 2]);
        weights[3 * f + c] = (0.5 * dot) / size;
      }
    }
    // Across a band the normals follow from its rows and columns, more smoothly than from slanting triangles.
    if (all && round)
      for (let c = round; c < n - round; c++) {
        const row = c - (c % round);
        const [a, b] = [row + ((c + 1) % round), row + ((c + round - 1) % round)];
        const e = [0, 1, 2].map((k) => X[3 * a + k] - X[3 * b + k]);
        const f = [0, 1, 2].map((k) => X[3 * (c + round) + k] - X[3 * (c - round) + k]);
        const m = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
        for (let k = 0; k < 3; k++) N[3 * c + k] = m[k];
      }
    if (all)
      for (let i = 0; i < 3 * n; i += 3) {
        const long = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1;
        for (let k = 0; k < 3; k++) N[i + k] /= long;
      }
    return area;
  };

  /** |k| at the corners: the part without trace of the way in which the normals turn does not feel the metric. */
  const curve = () => {
    tensor.fill(0);
    for (let f = 0; f < faces; f++) {
      const c = [index[3 * f], index[3 * f + 1], index[3 * f + 2]];
      const n = face.subarray(3 * f, 3 * f + 3);
      const e = [0, 1, 2].map((k) => X[3 * c[1] + k] - X[3 * c[0] + k]);
      const long = Math.hypot(...e) || 1;
      const s = e.map((x) => x / long);
      const t = [n[1] * s[2] - n[2] * s[1], n[2] * s[0] - n[0] * s[2], n[0] * s[1] - n[1] * s[0]];
      let [a, b] = [0, 0];
      for (let i = 0; i < 3; i++) {
        // The slope of the share of this corner: across the opposite side.
        const [p, o] = [3 * c[(i + 1) % 3], 3 * c[(i + 2) % 3]];
        const side = [X[o] - X[p], X[o + 1] - X[p + 1], X[o + 2] - X[p + 2]];
        const [us, ut] = [
          -(side[0] * t[0] + side[1] * t[1] + side[2] * t[2]) / twice[f],
          (side[0] * s[0] + side[1] * s[1] + side[2] * s[2]) / twice[f],
        ];
        const m = 3 * c[i];
        const [ns, nt] = [
          N[m] * s[0] + N[m + 1] * s[1] + N[m + 2] * s[2],
          N[m] * t[0] + N[m + 1] * t[1] + N[m + 2] * t[2],
        ];
        a += (ns * us - nt * ut) / 2;
        b += (ns * ut + nt * us) / 2;
      }
      const w = twice[f];
      for (let i = 0; i < 3; i++) {
        const o = 6 * c[i];
        tensor[o] += w * (a * (s[0] * s[0] - t[0] * t[0]) + 2 * b * s[0] * t[0]);
        tensor[o + 1] += w * (a * (s[1] * s[1] - t[1] * t[1]) + 2 * b * s[1] * t[1]);
        tensor[o + 2] += w * (a * (s[2] * s[2] - t[2] * t[2]) + 2 * b * s[2] * t[2]);
        tensor[o + 3] += w * (a * (s[0] * s[1] - t[0] * t[1]) + b * (s[0] * t[1] + s[1] * t[0]));
        tensor[o + 4] += w * (a * (s[1] * s[2] - t[1] * t[2]) + b * (s[1] * t[2] + s[2] * t[1]));
        tensor[o + 5] += w * (a * (s[0] * s[2] - t[0] * t[2]) + b * (s[0] * t[2] + s[2] * t[0]));
        q[c[i]] += w;
      }
    }
    for (let i = 0; i < n; i++) {
      const o = 6 * i;
      const squares =
        tensor[o] ** 2 +
        tensor[o + 1] ** 2 +
        tensor[o + 2] ** 2 +
        2 * (tensor[o + 3] ** 2 + tensor[o + 4] ** 2 + tensor[o + 5] ** 2);
      bend[i] = (X[3 * i + 2] * Math.sqrt(squares / 2)) / (q[i] || 1);
    }
    q.fill(0);
  };

  /** Solves (S + (2 − 2k²) M) u = −g by conjugate gradients; false if the matrix has a direction downwards. */
  const solve = (curved: boolean): boolean => {
    stiff.fill(0);
    for (let h = 0; h < of.length; h++) stiff[of[h]] += weights[h];
    diagonal.fill(0);
    for (let e = 0; e < stiff.length; e++) {
      diagonal[ends[2 * e]] += stiff[e];
      diagonal[ends[2 * e + 1]] += stiff[e];
    }
    for (let i = 0; i < n; i++) own[i] = mass[i] * (curved ? 2 - 2 * bend[i] ** 2 : 2);
    u.fill(0);
    let rho = 0;
    for (let i = 0; i < n; i++) {
      r[i] = fixed[i] ? 0 : -g[i];
      const p = Math.max(diagonal[i] + own[i], 0.1 * mass[i] + 1e-12);
      diagonal[i] = p;
      d[i] = r[i] / p;
      rho += r[i] * d[i];
    }
    const little = 1e-10 * rho;
    for (let k = 0; k < 400 && rho > little; k++) {
      for (let i = 0; i < n; i++) q[i] = own[i] * d[i];
      for (let e = 0; e < stiff.length; e++) {
        const i = ends[2 * e];
        const j = ends[2 * e + 1];
        const flow = stiff[e] * (d[i] - d[j]);
        q[i] += flow;
        q[j] -= flow;
      }
      let size = 0;
      for (let i = 0; i < n; i++) if (!fixed[i]) size += d[i] * q[i];
      if (size <= 0) {
        q.fill(0);
        return false;
      }
      const a = rho / size;
      let next = 0;
      for (let i = 0; i < n; i++) {
        if (fixed[i]) continue;
        u[i] += a * d[i];
        r[i] -= a * q[i];
        next += (r[i] * r[i]) / diagonal[i];
      }
      const b = next / rho;
      for (let i = 0; i < n; i++) d[i] = fixed[i] ? 0 : r[i] / diagonal[i] + b * d[i];
      rho = next;
    }
    q.fill(0);
    return true;
  };

  let miss = Infinity;
  for (let turn = 0; turn < turns; turn++) {
    const area = measure(X, true);
    curve();
    // A film that tears bends ever more at its neck.
    if (turn > 8 && bend.some((k, i) => k > TORN && !fixed[i])) return null;
    for (let i = 0; i < n; i++)
      g[i] =
        (G[3 * i] * N[3 * i] + G[3 * i + 1] * N[3 * i + 1] + G[3 * i + 2] * N[3 * i + 2]) *
        X[3 * i + 2];
    // Far from the film the full second variation may lead away from it.
    if (!(miss < 0.3 && solve(true))) solve(false);
    let fall = 0;
    let most = 0;
    for (let i = 0; i < n; i++) {
      fall -= g[i] * u[i];
      most = Math.max(most, Math.abs(u[i]));
    }
    const before = miss;
    miss = Math.sqrt(Math.max(0, fall));
    if (miss < enough) break;
    // A search that was to be short, and does not come nearer, will not arrive.
    if (enough > 1e-6 && turn > 1 && miss > 0.5 * before) break;
    let step = Math.min(1, 0.6 / most);
    for (; step > 1e-4; step /= 2) {
      for (let i = 0; i < 3 * n; i += 3)
        for (let k = 0; k < 3; k++) Y[i + k] = X[i + k] + step * u[i / 3] * X[i + 2] * N[i + k];
      let low = false;
      for (let i = 2; i < 3 * n; i += 3) low ||= !(Y[i] > 0);
      if (!low && measure(Y, false) <= area + 1e-11 * area) break;
    }
    if (step <= 1e-4) break;
    [X, Y] = [Y, X];
  }
  measure(X, true);
  curve();
  let finite = 0;
  for (let f = 0; f < faces; f++) finite += face[3 * f + 2] ** 2 * share[f];
  return { places: X, index, fixed, round, normals: N, bend, finite, miss };
}
