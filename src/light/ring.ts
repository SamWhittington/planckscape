/**
 * Light that passes so close to the photon ring that ordinary integration is lost: its own errors
 * move the ring. As in deep zooms into fractals, only the deviation from an exact ray is followed.
 * That ray is the one which spirals for ever onto the circling light at the radius c. With
 * s = 1 - c/r it is elementary: 1/s = A + B cosh(kt) + C sinh(kt).
 */
import type { Int, Vec2, Vec3, Vec4 } from '../kernel/types';
import { hermite, zero } from '../maths/hermite';
import { along, gain, horizon, wind, type Light } from './kerr';

/** What the observer who hovers at (r, th) needs: lapse, drag, g_phiphi^(1/2) and Sigma^(1/2). */
function place(r: number, th: number, a: number, q2: number): Vec4 {
  const s = Math.sin(th);
  const S = r * r + a * a * (1 - s * s);
  const D = r * r - 2 * r + a * a + q2;
  const A = (r * r + a * a) ** 2 - D * a * a * s * s;
  return [Math.sqrt((S * D) / A), (a * (2 * r - q2)) / A, Math.sqrt(A / S) * s, Math.sqrt(S)];
}

/** Angular momentum and Carter's constant per energy of the light that circles at the radius c. */
function circling(c: number, a: number, q2: number): Vec2 {
  const D = c * c - 2 * c + a * a + q2;
  return [(c * c + a * a - (2 * c * D) / (c - 1)) / a, (4 * c * c * D) / (c - 1) ** 2];
}

/**
 * Where the observer sees the light that belongs to the radius c: a point of the edge of the shadow,
 * north of the hole's middle or south of it (`side` 1 or -1). Tangents of the angles eastwards and
 * northwards from the direction of the hole.
 */
export function rim(r: number, th: number, a: number, q2: number, c: number, side: number): Vec2 {
  const [lapse, drag, unit, S] = place(r, th, a, q2);
  const [L, K] = circling(c, a, q2);
  const s = Math.sin(th);
  const E = lapse / (1 - drag * L);
  const east = (-L * E) / unit;
  const north = (side * E * Math.sqrt(Math.max(0, K - (a * s - L / s) ** 2))) / S;
  const ahead = Math.sqrt(1 - east * east - north * north);
  return [east / ahead, north / ahead];
}

/** The second rates of (n, x), where x is the deviation from the exact ray, which is at s. */
function pull(y: Vec4, s: number, k: number, b: number, scale: number, q: number, d: Vec3): Vec4 {
  const x = y[3];
  const e = 1 - s - x;
  const g = k + 2 * b * y[2] * y[2];
  const q1 = -6 * (1 + q);
  const own = x * (6 + 2 * q + 2 * s * (q1 + 6 * q * s) + x * (q1 + 4 * q * (3 * s + x)));
  const push = e * (2 * d[0] + e * (3 * d[1] + 4 * d[2] * e));
  return [-g * y[0], -g * y[1], (b - g) * y[2], scale * (own - push)];
}

/**
 * The light seen at `rim` plus `off` (east, north; however small) by an observer outside all circling
 * light, as `trace` in kerr.ts gives it, but with the last four passages.
 */
export function ring(
  r: number,
  th: number,
  a: number,
  q2: number,
  c: number,
  side: number,
  off: Vec2,
  inner: number,
  outer: number,
  fine: number,
  steps: Int,
): Light {
  const sn = Math.sin(th);
  const cs = Math.cos(th);
  const [lapse, drag, unit, S] = place(r, th, a, q2);
  const [L, K] = circling(c, a, q2);
  const [x, y] = rim(r, th, a, q2, c, side);

  // The direction of sight, a unit vector, at the rim and its change: differences, exactly.
  const m = Math.sqrt(1 + x * x + y * y);
  const m1 = Math.sqrt(1 + (x + off[0]) ** 2 + (y + off[1]) ** 2);
  const shrink = -(off[0] * (2 * x + off[0]) + off[1] * (2 * y + off[1])) / (m * m1 * (m + m1));
  const north = y / m;
  const dEast = off[0] / m1 + x * shrink;
  const dNorth = off[1] / m1 + y * shrink;

  // So change what the ray keeps, for energy 1: L and K; `up` is north over energy.
  const E = lapse - (drag * unit * x) / m;
  const dL = (-unit * lapse * dEast) / (E * (E - drag * unit * dEast));
  const up = north / E;
  const dUp = (dNorth * (1 - drag * (L + dL)) - north * drag * dL) / lapse;
  const lean = a * sn - L / sn;
  const dK = S * S * dUp * (2 * up + dUp) - (dL / sn) * (2 * lean - dL / sn);
  // w = 1/r obeys w'^2 = 1 + g2 w^2 + g3 w^3 + g4 w^4: the changes of g, in units of c.
  const d: Vec3 = [
    -(2 * a * dL + dK) / (c * c),
    (2 * dK) / c ** 3,
    -(a * a * dL * (2 * (a - L) - dL) + (a * a + q2) * dK) / c ** 4,
  ];

  // The exact ray: s'^2 = (c s)^2 (3 + q - 2 (1 + q) s + q s^2), and 1/s is elementary.
  const q = ((a * (a - L)) ** 2 - K * (a * a + q2)) / c ** 4;
  const rate = c * Math.sqrt(3 + q);
  const rest = (1 + q) / (3 + q);
  const far = c / r;
  let s = 1 - far;
  let ds = -c * s * Math.sqrt(3 + q + s * (q * s - 2 * (1 + q)));
  const rise = (1 / s - rest - ds / (s * s * rate)) / 2;
  const sink = (1 / s - rest + ds / (s * s * rate)) / 2;

  const L1 = L + dL;
  const K1 = K + dK;
  const keep: Vec3 = [1, L1, K1];
  const b = a * a;
  const k = K1 + 2 * a * L1 - b;
  const h = 0.16 / fine / Math.sqrt(k + b + 1);
  const hole = horizon(a, q2);
  const scale = (c * c) / 2;
  const more = (c * far) ** 2 * (d[0] + far * (d[1] + far * d[2]));
  const slant = (up + dUp) * S;
  // The unit vector n with the deviation x, and their rates.
  let n: Vec4 = [sn, 0, cs, 0];
  let v: Vec4 = [-slant * cs, -L1 / sn, slant * sn, more / (ds - Math.sqrt(ds * ds + more))];
  let phase = 0;
  let radii: Vec4 = [0, 0, 0, 0];
  let angles: Vec4 = [0, 0, 0, 0];
  let count: Int = 0;
  for (let i = 0; i < steps; i++) {
    const em = Math.exp(rate * h * (i + 0.5));
    const e1 = Math.exp(rate * h * (i + 1));
    const sm = 1 / (rest + rise * em + sink / em);
    const s1 = 1 / (rest + rise * e1 + sink / e1);
    const ds1 = -s1 * s1 * rate * (rise * e1 - sink / e1);

    const f = pull(n, s, k, b, scale, q, d);
    const fm = pull(along(n, h / 2, v, (h * h) / 8, f), sm, k, b, scale, q, d);
    const fe = pull(along(n, h, v, (h * h) / 2, fm), s1, k, b, scale, q, d);
    const n1 = along(along(n, h, v, (h * h) / 6, f), 0, v, (h * h) / 3, fm);
    const v1 = along(along(v, h / 6, f, (4 * h) / 6, fm), h / 6, fe, 0, fe);

    const w = (1 - s - n[3]) / c;
    const w1 = (1 - s1 - n1[3]) / c;
    const dw = -(ds + v[3]) / c;
    const dw1 = -(ds1 + v1[3]) / c;
    const w0 = wind(w, dw, a, q2, keep, false);
    if (n[2] * n1[2] < 0) {
      const t = zero(h, n[2], n1[2], v[2], v1[2]);
      const we = hermite(t, h, w, w1, dw, dw1);
      if (we > 0 && we < hole) {
        const hit = we * outer > 1 && we * inner < 1;
        const nx = hermite(t, h, n[0], n1[0], v[0], v1[0]);
        const ny = hermite(t, h, n[1], n1[1], v[1], v1[1]);
        const angle =
          Math.atan2(ny, nx) + phase + gain(t, h, w, w1, dw, dw1, w0, a, q2, keep, false);
        radii = [hit ? 1 / we : 0, radii[0], radii[1], radii[2]];
        angles = [angle, angles[0], angles[1], angles[2]];
        count++;
      }
    }
    if (w1 <= 0) {
      const t = zero(h, w, w1, dw, dw1);
      const p = phase + gain(t, h, w, w1, dw, dw1, w0, a, q2, keep, false);
      const nx = hermite(t, h, n[0], n1[0], v[0], v1[0]);
      const ny = hermite(t, h, n[1], n1[1], v[1], v1[1]);
      const nz = hermite(t, h, n[2], n1[2], v[2], v1[2]);
      return [
        radii,
        angles,
        [Math.cos(p) * nx - Math.sin(p) * ny, Math.sin(p) * nx + Math.cos(p) * ny, nz, 1],
        count,
      ];
    }
    if (w1 >= 0.9995 * hole) return [radii, angles, [0, 0, 0, 0], count];
    phase += gain(1, h, w, w1, dw, dw1, w0, a, q2, keep, false);
    n = n1;
    v = v1;
    s = s1;
    ds = ds1;
  }
  return [radii, angles, [0, 0, 0, -1], count];
}
