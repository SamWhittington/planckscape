import type { Body } from './body';

type Three = number[];
const dot = (a: Three, b: Three) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const less = (a: Three, b: Three): Three => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Three, b: Three): Three => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (v: Three): Three => {
  const n = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
};
const between = (a: Three, b: Three) => Math.acos(Math.max(-1, Math.min(1, dot(unit(a), unit(b)))));

/** Faces that turn by less than this are pieces of a round surface, others meet in an edge (radians). */
const CREASE = 0.5;
/** Triangles lower than this share of their longest side say nothing of how the surface lies. */
const SLIVER = 0.02;
/** How often normals are evened out. */
const EVEN = 4;
/** Sides are bent by no more than the surface can stand out between corners of a fine net. */
const MOST = 0.02;
const SIDES = [[0, 1], [1, 0], [1, 2], [2, 1], [2, 0], [0, 2]]; // prettier-ignore

/** The nine points of a cubic patch, two on each side besides the corners, and the shares of each at given weights. */
const mix = (nine: Three[], x: number, y: number, z: number): Three => {
  const m = 6 * x * y * z;
  // The middle is a quarter of the sum of the six less a sixth of that of the corners.
  const [side, corner] = [m / 4, m / 6];
  const w = [x ** 3 - corner, y ** 3 - corner, z ** 3 - corner, 3 * x * x * y + side, 3 * x * y * y + side, 3 * y * y * z + side, 3 * y * z * z + side, 3 * z * z * x + side, 3 * z * x * x + side]; // prettier-ignore
  return [0, 1, 2].map((k) => w.reduce((s, v, i) => s + v * nine[i][k], 0));
};

/**
 * The body for drawing: over each triangle a cubic patch that keeps its corners and their normals (Vlachos and
 * others 2001). The place on the sphere of z goes along in `extra`, smooth in the same way.
 */
export function skin(body: Body, branes: number) {
  const { points: X, places: P } = body;
  const at = (i: number): Three => [X[3 * i], X[3 * i + 1], X[3 * i + 2]];
  const spot = (i: number): Three => [P[3 * i], P[3 * i + 1], P[3 * i + 2]];
  // With flat faces nothing is painted, and only the light needs points within a piece.
  const flat = body.corners === branes;
  const T = flat ? body.pieces : body.triangles;
  const patch = patchesOf(T, at);
  const steps = flat ? [] : stepsOf(T, at, spot, branes);
  /** Each triangle is drawn as so many along each side. */
  const parts = flat ? 12 : 3;
  const F = T.length / 3;
  const each = ((parts + 1) * (parts + 2)) / 2;
  const places = new Float32Array(3 * each * F);
  const normals = new Float32Array(3 * each * F);
  const extra = new Float32Array(4 * each * F);
  const index = new Uint32Array(3 * parts * parts * F);
  let [v, i] = [0, 0];
  for (let f = 0; f < F; f++) {
    const c = [T[3 * f], T[3 * f + 1], T[3 * f + 2]];
    const { nine, n } = patch(f);
    const q = c.map(spot);
    const sphere = [
      ...q,
      ...SIDES.map(([a, b]) => {
        const step = steps[c[a]]?.get(c[b]) ?? less(q[b], q[a]);
        return q[a].map((x, k) => x + step[k] / 3);
      }),
    ];
    const first = v;
    for (let r = 0; r <= parts; r++)
      for (let s = 0; s <= parts - r; s++, v++) {
        const [y, z] = [r / parts, s / parts];
        const x = 1 - y - z;
        places.set(mix(nine, x, y, z), 3 * v);
        extra.set(mix(sphere, x, y, z), 4 * v);
        for (let k = 0; k < 3; k++) normals[3 * v + k] = x * n[0][k] + y * n[1][k] + z * n[2][k];
      }
    const id = (r: number, s: number) => first + r * (parts + 1) - (r * (r - 1)) / 2 + s;
    for (let r = 0; r < parts; r++)
      for (let s = 0; s < parts - r; s++) {
        index.set([id(r, s), id(r + 1, s), id(r, s + 1)], 3 * i++);
        if (s < parts - r - 1) index.set([id(r + 1, s), id(r + 1, s + 1), id(r, s + 1)], 3 * i++);
      }
  }
  return { places, normals, extra, index };
}

function patchesOf(T: Uint32Array, at: (i: number) => Three) {
  const face: Three[] = [];
  const thin: boolean[] = [];
  const round: number[][] = [];
  T.forEach((v, h) => (round[v] ??= []).push((h / 3) | 0));
  for (let f = 0; f < T.length / 3; f++) {
    const [a, b, c] = [...T.subarray(3 * f, 3 * f + 3)].map(at);
    const n = cross(less(b, a), less(c, a));
    const wide = Math.max(...[less(b, a), less(c, b), less(a, c)].map((e) => dot(e, e)));
    thin.push(Math.hypot(...n) < SLIVER * wide);
    face.push(unit(n));
  }
  const alike = (a: Three, b: Three) => dot(a, b) > Math.cos(CREASE);
  /** The mean normal of the faces at v that lie much as `own`, by the angles that they have there. */
  const mean = (v: number, own?: Three): Three => {
    let sum = [0, 0, 0];
    for (const g of round[v]) {
      if (thin[g] || (own && !alike(face[g], own))) continue;
      const [p, q] = T.subarray(3 * g, 3 * g + 3).filter((i) => i !== v);
      const angle = between(less(at(p), at(v)), less(at(q), at(v)));
      sum = sum.map((x, k) => x + angle * face[g][k]);
    }
    return Math.hypot(...sum) > 0 ? unit(sum) : (own ?? [0, 0, 1]);
  };
  /** Whether an edge or a tip is at a point: then sides that end there stay straight, for all faces alike. */
  const sharp = round.map((all) => {
    const list = all.filter((f) => !thin[f]);
    return list.some((f) => list.some((g) => !alike(face[f], face[g])));
  });
  // The polyhedron stands for a round body: where it has no edges its normals are evened out.
  let normals = round.map((_, v) => (sharp[v] ? null : mean(v)));
  for (let pass = 0; pass < EVEN; pass++)
    normals = normals.map((own, v) => {
      if (!own) return null;
      let sum = own.map((x) => 3 * x);
      for (const g of round[v])
        for (const w of T.subarray(3 * g, 3 * g + 3)) {
          const n = w === v ? null : (normals[w] ?? mean(w, own));
          if (n && alike(n, own)) sum = sum.map((x, k) => x + n[k] / 2);
        }
      return unit(sum);
    });
  return (f: number): { nine: Three[]; n: Three[] } => {
    const c = [...T.subarray(3 * f, 3 * f + 3)];
    const p = c.map(at);
    // A thin triangle lies as the surface does at that of its corners where it is round.
    const own = thin[f] ? (c.map((v) => normals[v]).find((n) => n) ?? undefined) : face[f];
    const n = c.map((v) => normals[v] ?? mean(v, own));
    const sides = SIDES.map(([a, b]) => {
      const lift = sharp[c[a]] ? 0 : Math.max(-MOST, Math.min(MOST, dot(less(p[b], p[a]), n[a])));
      return p[a].map((x, k) => (2 * x + p[b][k] - lift * n[a][k]) / 3);
    });
    return { nine: [...p, ...sides], n };
  };
}

/**
 * The step on the sphere of z that goes with the way from each point to its neighbours, to first order. The map is
 * conformal: the neighbours are laid out in a plane by lengths and angles, and q = c x + d x² is fitted to them.
 */
function stepsOf(
  T: Uint32Array,
  at: (i: number) => Three,
  spot: (i: number) => Three,
  branes: number,
): (Map<number, Three> | null)[] {
  const ahead: Map<number, [number, number]>[] = [];
  for (let h = 0; h < T.length; h++) {
    const [v, p, q] = [0, 1, 2].map((k) => T[h - (h % 3) + ((h + k) % 3)]);
    const angle = between(less(at(p), at(v)), less(at(q), at(v)));
    (ahead[v] ??= new Map()).set(p, [q, angle]);
  }
  return Array.from(ahead, (next, v) => {
    if (!next || v < branes) return null;
    const list: [w: number, angle: number][] = [];
    let turn = 0;
    for (let w = next.keys().next().value!; list.length < next.size && next.has(w);) {
      list.push([w, turn]);
      const [q, angle] = next.get(w)!;
      [w, turn] = [q, turn + angle];
    }
    if (list.length < next.size || list.length < 3) return null;
    const p = spot(v);
    const s1 = unit(cross(Math.abs(p[2]) < 0.8 ? [0, 0, 1] : [1, 0, 0], p));
    const s2 = cross(p, s1);
    const laid = list.map(([w, angle]) => {
      const [l, t] = [Math.hypot(...less(at(w), at(v))), (angle * 2 * Math.PI) / turn];
      return [w, l * Math.cos(t), l * Math.sin(t)];
    });
    let [a11, a12r, a12i, a22, b1r, b1i, b2r, b2i] = [0, 0, 0, 0, 0, 0, 0, 0];
    for (const [w, x, y] of laid) {
      const d = less(spot(w), p);
      const [u, t] = [dot(d, s1), dot(d, s2)];
      const [m, X2, Y2] = [x * x + y * y, x * x - y * y, 2 * x * y];
      // Of very near neighbours the places are not good enough to tell a slope.
      const k = 1 / (m + 2e-3) ** 2;
      a11 += k * m;
      a22 += k * m * m;
      a12r += k * (x * X2 + y * Y2);
      a12i += k * (x * Y2 - y * X2);
      b1r += k * (x * u + y * t);
      b1i += k * (x * t - y * u);
      b2r += k * (X2 * u + Y2 * t);
      b2i += k * (X2 * t - Y2 * u);
    }
    const D = a11 * a22 - a12r * a12r - a12i * a12i;
    if (!(D > 1e-9 * a11 * a22)) return null;
    const c = (a22 * b1r - a12r * b2r + a12i * b2i) / D;
    const d = (a22 * b1i - a12r * b2i - a12i * b2r) / D;
    return new Map(
      laid.map(([w, x, y]) => {
        const [u, t] = [c * x - d * y, c * y + d * x];
        return [w, s1.map((e, k) => u * e + t * s2[k])];
      }),
    );
  });
}
