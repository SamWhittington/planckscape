import { type Lorentz } from '../../maths/lorentz';
import type { Seen } from './slide';

/** A rod from one place to another; a bead where they coincide. Four numbers each: place and radius. */
export type Rod = readonly [a: readonly number[], b: readonly number[], stuff: number];

/** How many branches of each tree are drawn, evenly in time. */
const BRANCHES = 64;
/** The length of a straight piece (radians). */
const PIECE = 0.02;
const wrapped = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

/**
 * The trees, laid where they are. One vertex is one level side of its squares, one face one upright side. A branch of the
 * golden tree runs along such a side and up or down through the middle of the next square, one of the silver tree upright
 * and then across: so they never cross. `map` takes the cylinder's sphere to the one that is seen.
 */
export function inlay(s: Seen, m: Lorentz, show: string, sewn: number): Rod[] {
  const { edges, from, to, left, right, up, round, sizes, height } = s;
  const rods: Rod[] = [];
  const steps = 2 * edges;
  const last = Math.round(sewn * steps) - 1;
  const starts = Array.from({ length: BRANCHES }, (_, k) => Math.floor(((k + 0.5) / BRANCHES) * steps)).filter((t) => t <= last); // prettier-ignore

  /** Where a place of the cylinder is seen, and how much a step there is stretched. */
  const seen = (x: number, angle: number) => {
    const c = 1 / Math.cosh(x);
    const [p, q, r] = [c * Math.cos(angle), c * Math.sin(angle), Math.tanh(x)];
    const row = (i: number) => m[i] + m[i + 1] * p + m[i + 2] * q + m[i + 3] * r;
    const t = 1 / row(0);
    return [row(4) * t, row(8) * t, row(12) * t, c * t];
  };
  /** A wire along the edges `down`, from the ends `sources` to the root. */
  const lay = (down: Int32Array, side: 0 | 1, sources: number[], seam: number) => {
    const [a, b] = side ? [left, right] : [from, to];
    const load = new Float32Array(down.length);
    const beyond = (v: number) => (down[v] < 0 ? -1 : a[down[v]] === v ? b[down[v]] : a[down[v]]);
    const follow = (v: number, weight: number) => {
      for (; v >= 0; v = beyond(v)) load[v] += weight;
    };
    for (const v of sources) follow(v, 1 / BRANCHES);
    if (seam >= 0) follow(seam, 0.6);
    const done = new Uint8Array(down.length);
    for (const source of seam >= 0 ? [seam, ...sources] : sources) {
      let end: number[] | null = null;
      let r = 0;
      const go = (x0: number, a0: number, x1: number, a1: number) => {
        const long = Math.max(Math.abs(x1 - x0), Math.abs(a1 - a0));
        for (let t = 0; ;) {
          const [x, y, z, scale] = seen(x0 + t * (x1 - x0), a0 + t * (a1 - a0));
          const lift = 1 + 0.4 * r;
          const here = [x * lift, y * lift, z * lift, r];
          const far = end ? Math.hypot(here[0] - end[0], here[1] - end[1], here[2] - end[2]) : 1;
          if (far > 0.0025) {
            if (end) rods.push([end, here, side]);
            end = here;
          }
          if (t >= 1) break;
          t = Math.min(1, t + PIECE / Math.max(1e-9, scale * long));
        }
      };
      for (let v = source; v >= 0 && !done[v];) {
        done[v] = 1;
        const e = down[v];
        if (e < 0) break;
        r = 0.0022 + 0.0065 * Math.sqrt(load[v]);
        const u = beyond(v);
        const next = down[u];
        if (side) {
          const flow =
            ((height[to[e]] > height[from[e]] ? 1 : -1) * sizes[e] * (left[e] === v ? 1 : -1)) / 2;
          go(up[e], round[e] - flow, up[e], round[e] + flow);
          if (next >= 0) go(up[e], round[e] + flow, up[next], round[e] + flow);
        } else {
          go(height[v], round[e], height[u], round[e]);
          if (next >= 0) {
            const middle = s.middle(u);
            const [p, q] = [wrapped(round[e] - middle), wrapped(round[next] - middle)];
            go(height[u], round[e], height[u], round[e] + q - p);
          }
        }
        v = u;
      }
    }
  };
  if (show === 'trees') {
    const seam = sewn < 1 && last >= 0 ? last : -1;
    lay(s.down[0], 0, starts.map((t) => s.vertexAt[t]), seam < 0 ? -1 : s.vertexAt[seam]); // prettier-ignore
    lay(s.down[1], 1, starts.map((t) => s.faceAt[t]), seam < 0 ? -1 : s.faceAt[seam]); // prettier-ignore
  } else if (show === 'distances') lay(s.nearer, 0, starts.map((t) => s.vertexAt[t]), -1); // prettier-ignore
  return rods;
}
