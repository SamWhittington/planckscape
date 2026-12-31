/**
 * What a quantum system on a sphere answers to a push, when a black hole in anti-de Sitter space
 * describes it: G = O/J of the massless field phi = J (1 + ...) + O x^3 + ... with x = 1/r near the edge, for
 * the frequency w and the angular momentum l (Hashimoto, Kinoshita and Murata 1811.12617). The radius
 * of the space is 1, that of the horizon `hole`; h = 1 + x^2 - mu x^3.
 *
 * With phi = exp(i w s) chi and ds = dx/h, falling into the hole means that chi is smooth there, and
 *     x h chi'' + (x h' + 2 i w x - 2 h) chi' - (2 i w + l (l + 1) x) chi = 0
 * has polynomials for coefficients: so chi is followed by its Taylor series, from the horizon outwards.
 */
import { over, times } from '../../maths/complex';
import type { Int, Vec2, Vec4 } from '../../kernel/types';

/** Terms of a series, the phase that one of them may span, and its length by its radius of convergence. */
const TERMS: Int = 18;
const PHASE = 2.4;
const SHARE = 0.36;

/** The series of chi about x = a, from the first two terms t0, t1 = y chi': value and slope at a + y. */
function series(
  a: number,
  y: number,
  h0: number,
  hole: number,
  L: number,
  iw: Vec2,
  t0: Vec2,
  t1: Vec2,
): Vec4 {
  const mu = hole * (1 + hole * hole);
  const h1 = a * (2 - 3 * mu * a);
  const h2 = 1 - 3 * mu * a;
  const P0 = a * h0;
  const P1 = a * h1 + h0;
  const P2 = a * h2 + h1;
  const P3 = h2 - a * mu;
  // The terms n - 1, n, n + 1 and the one before them.
  let p: Vec2 = [0, 0];
  let q: Vec2 = [0, 0];
  let r: Vec2 = t0;
  let s: Vec2 = t1;
  let sum: Vec2 = [t0[0] + t1[0], t0[1] + t1[1]];
  let slope: Vec2 = t1;
  for (let k: Int = 0; k < TERMS; k++) {
    const n = k + 0;
    const A: Vec2 = [(n + 1) * (P1 * n + a * h1 - 2 * h0 + 2 * a * iw[0]), (n + 1) * 2 * a * iw[1]];
    const B: Vec2 = [
      y * (P2 * n * (n - 1) + (2 * a * h2 - h1) * n + 2 * iw[0] * (n - 1) - L * a),
      y * 2 * iw[1] * (n - 1),
    ];
    const C = y * y * (P3 * (n - 1) * (n - 2) - 3 * a * mu * (n - 1) - L);
    const D = -y * y * y * mu * (n - 2) * (n - 2);
    const u = times(A, s);
    const v = times(B, r);
    const f = -y / (P0 * (n + 2) * (n + 1));
    const next: Vec2 = [
      f * (u[0] + v[0] + C * q[0] + D * p[0]),
      f * (u[1] + v[1] + C * q[1] + D * p[1]),
    ];
    p = q;
    q = r;
    r = s;
    s = next;
    sum = [sum[0] + next[0], sum[1] + next[1]];
    slope = [slope[0] + (n + 2) * next[0], slope[1] + (n + 2) * next[1]];
  }
  return [sum[0], sum[1], slope[0] / y, slope[1] / y];
}

/** The same where the recurrence has only one step, at a horizon (a = 1/hole) and at the edge (a = 0). */
function start(a: number, y: number, hole: number, L: number, iw: Vec2, first: Int, t: Vec2): Vec4 {
  const mu = hole * (1 + hole * hole);
  const h1 = a * (2 - 3 * mu * a);
  const h2 = 1 - 3 * mu * a;
  const h0 = a === 0 ? 1 : 0;
  const P1 = a * h1 + h0;
  const P2 = a * h2 + h1;
  const P3 = h2 - a * mu;
  let p: Vec2 = [0, 0];
  let q: Vec2 = [0, 0];
  let r: Vec2 = t;
  let sum: Vec2 = t;
  let slope: Vec2 = [first * t[0], first * t[1]];
  for (let k: Int = first; k < first + TERMS; k++) {
    const n = k + 0;
    let next: Vec2 = [0, 0];
    // At the edge the third term is free: it belongs to the other solution.
    if (a !== 0 || k !== 2) {
      const A: Vec2 = [
        (n + 1) * (P1 * n + a * h1 - 2 * h0 + 2 * a * iw[0]),
        (n + 1) * 2 * a * iw[1],
      ];
      const B: Vec2 = [
        P2 * n * (n - 1) + (2 * a * h2 - h1) * n + 2 * iw[0] * (n - 1) - L * a,
        2 * iw[1] * (n - 1),
      ];
      const C = y * (P3 * (n - 1) * (n - 2) - 3 * a * mu * (n - 1) - L);
      const D = -y * y * mu * (n - 2) * (n - 2);
      const v = times(B, r);
      next = over([-y * (v[0] + C * q[0] + D * p[0]), -y * (v[1] + C * q[1] + D * p[1])], A);
    }
    p = q;
    q = r;
    r = next;
    sum = [sum[0] + next[0], sum[1] + next[1]];
    slope = [slope[0] + (n + 1) * next[0], slope[1] + (n + 1) * next[1]];
  }
  return [sum[0], sum[1], slope[0] / y, slope[1] / y];
}

/** G for the angular momentum l and the complex frequency w. */
export function response(l: number, w: Vec2, hole: number): Vec2 {
  const L = l * (l + 1);
  const iw: Vec2 = [-w[1], w[0]];
  const size = Math.hypot(w[0], w[1]);
  const mu = hole * (1 + hole * hole);
  const end = 1 / hole;
  const near = Math.min(
    PHASE / (size + Math.max(size, Math.sqrt(L))),
    SHARE * end,
    SHARE / Math.sqrt(1 + hole * hole),
  );
  // The distance from the horizon, so that no digits are lost there.
  let d = Math.min(SHARE * end, (2 * PHASE * size) / (L + 2 * size * hole + 1));
  if (d > end - near) d = end - near;
  let chi = start(end, -d, hole, L, iw, 0, [1, 0]);
  for (let i: Int = 0; i < 600; i++) {
    const x = end - d;
    if (x < near * 1.0001) break;
    const h = d * (mu * x * x + hole * hole * x + hole);
    const rate = (size + Math.max(size, Math.sqrt(L * h))) / h;
    let y = Math.min(PHASE / rate, SHARE * Math.min(d, x));
    if (y > x - near) y = x - near;
    chi = series(x, -y, h, hole, L, iw, [chi[0], chi[1]], [-y * chi[2], -y * chi[3]]);
    d += y;
    const m =
      1 / (Math.abs(chi[0]) + Math.abs(chi[1]) + (Math.abs(chi[2]) + Math.abs(chi[3])) / size);
    chi = [chi[0] * m, chi[1] * m, chi[2] * m, chi[3] * m];
  }
  // At the edge chi = J a + B b, where a starts with 1 and b with x^3.
  const a = start(0, near, hole, L, iw, 0, [1, 0]);
  const b = start(0, near, hole, L, iw, 3, [near ** 3, 0]);
  const top = times([chi[0], chi[1]], [a[2], a[3]]);
  const top_ = times([chi[2], chi[3]], [a[0], a[1]]);
  const low = times([chi[2], chi[3]], [b[0], b[1]]);
  const low_ = times([chi[0], chi[1]], [b[2], b[3]]);
  const ratio = over([top_[0] - top[0], top_[1] - top[1]], [low_[0] - low[0], low_[1] - low[1]]);
  // The third term of exp(i w s) times a.
  const w2 = times(w, w);
  const rest = times(iw, [w2[0] / 3 - L / 2 - 1 / 3, w2[1] / 3]);
  return [ratio[0] + rest[0], ratio[1] + rest[1]];
}

/** The same without a black hole, where the edge is a perfect mirror. */
export function empty(l: Int, w: Vec2): Vec2 {
  // tan(pi w / 2), for a complex w.
  const a = Math.PI * w[0];
  const b = Math.PI * w[1];
  const m = Math.cos(a) + Math.cosh(b);
  const t: Vec2 = [Math.sin(a) / m, Math.sinh(b) / m];
  const w2 = times(w, w);
  const third: Vec2 = [w[0] / 3, w[1] / 3];
  let g = times(times(third, [w2[0] - 1, w2[1]]), t);
  if (l % 2 === 1) g = over(times(third, [4 - w2[0], -w2[1]]), t);
  for (let k: Int = l % 2; k < l; k += 2)
    g = over(times(g, [(k + 3) ** 2 - w2[0], -w2[1]]), [k ** 2 - w2[0], -w2[1]]);
  return g;
}
