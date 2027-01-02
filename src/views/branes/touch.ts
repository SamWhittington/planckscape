import { Vector3 } from 'three';
import type { Point } from '../../app/view';
import type { Eye } from '../../gpu/eye';
import type { Vec } from './fibre';

/** The points of the body, where each is on the sphere of z, and the triangles between them. */
export interface Surface {
  points: Float64Array | Float32Array;
  spots: Float64Array;
  triangles: Uint32Array;
}

/** The triangle of the body that holds a place of the sphere, and the weights there. */
export function spot(
  { triangles: T, spots: P, points: X }: Surface,
  p: Vec,
): { at: Vector3; out: Vector3 } {
  let most = -Infinity;
  let best = 0;
  let w = [0, 0, 0];
  for (let f = 0; f < T.length; f += 3) {
    const [a, b, c] = [3 * T[f], 3 * T[f + 1], 3 * T[f + 2]];
    if (P[a] * p[0] + P[a + 1] * p[1] + P[a + 2] * p[2] < 0) continue;
    const side = (i: number, j: number) =>
      p[0] * (P[i + 1] * P[j + 2] - P[i + 2] * P[j + 1]) +
      p[1] * (P[i + 2] * P[j] - P[i] * P[j + 2]) +
      p[2] * (P[i] * P[j + 1] - P[i + 1] * P[j]);
    const v = [side(b, c), side(c, a), side(a, b)];
    const sum = v[0] + v[1] + v[2];
    if (sum <= 1e-12) continue;
    const least = Math.min(...v) / sum;
    if (least > most) [most, best, w] = [least, f, v.map((x) => Math.max(0, x) / sum)];
    if (least >= 0) break;
  }
  const corner = [0, 1, 2].map(
    (k) => new Vector3(...X.subarray(3 * T[best + k], 3 * T[best + k] + 3)),
  );
  const at = new Vector3();
  corner.forEach((x, k) => at.addScaledVector(x, w[k]));
  // Outwards is the mean over what lies round it: at a corner over the faces that meet there, by their angles.
  const out = new Vector3();
  const face = (f: number) =>
    [0, 1, 2].map((k) => new Vector3(...X.subarray(3 * T[f + k], 3 * T[f + k] + 3)));
  for (let f = 0; f < T.length; f += 3) {
    const near = (i: number) => Math.abs(X[3 * i] - at.x) + Math.abs(X[3 * i + 1] - at.y) + Math.abs(X[3 * i + 2] - at.z) < 1e-5; // prettier-ignore
    const k = near(T[f]) ? 0 : near(T[f + 1]) ? 1 : near(T[f + 2]) ? 2 : -1;
    if (k < 0) continue;
    const three = face(f);
    const [u, v] = [1, 2].map((i) => three[(k + i) % 3].clone().sub(three[k]).normalize());
    out.addScaledVector(u.clone().cross(v).normalize(), u.angleTo(v));
  }
  if (!out.length()) {
    const [a, b, c] = face(best);
    out.copy(b.sub(a).cross(c.sub(a)));
  }
  return { at, out: out.normalize() };
}

/** Where a ray from the eye meets the body, as a place of the sphere. */
export function meets(
  { triangles: T, spots: P, points: X }: Surface,
  eye: Eye,
  to: Point,
): Vec | null {
  const [o, d] = [eye.place, eye.ray(to)];
  for (let f = 0; f < T.length; f += 3) {
    const [a, b, c] = [0, 1, 2].map((k) =>
      new Vector3(...X.subarray(3 * T[f + k], 3 * T[f + k] + 3)).sub(o),
    );
    const w = [b, c, a].map((x, k) => x.clone().cross([c, a, b][k]).dot(d));
    // Counterclockwise from outside: from the eye all three have the same sign.
    if (w.some((x) => x > 0)) continue;
    const sum = w[0] + w[1] + w[2];
    const p = [0, 1, 2].map((k) => w.reduce((s, x, i) => s + (x / sum) * P[3 * T[f + i] + k], 0));
    const n = Math.hypot(...p);
    return [p[0] / n, p[1] / n, p[2] / n];
  }
  return null;
}
