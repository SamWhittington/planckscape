/**
 * The axis of a rotating black hole (Kerr, with G = c = M = 1 and the spin a). Only there is a flat diagram exact,
 * for nothing turns: ds² = −f dt² + dr²/f with f = 1 − 2r/(r² + a²), from r = ∞ through the ring to r = −∞ (Carter 1966).
 * Light from all other directions is followed through the whole space, by Carter's equations.
 */
import { dot, plus, unit, upright } from './motion';
import type { Engine, Ray, Trail } from './space';
import { worldAt } from './light';
import { Still, type Plan, type Walker } from './still';

/** Rays that come so near to the ring count as light from there: squared, as r² + a² cos²θ. */
const RING = 3e-4;

export class Axis extends Still {
  constructor(spin: number, plan: Omit<Plan, 'law' | 'throat' | 'inner'>) {
    super({ ...plan, law: [1, 0, 0, 0], throat: spin, inner: 'through' });
  }
  override f(r: number): number {
    return 1 - (2 * r) / (r * r + this.plan.throat ** 2);
  }
  override slope(r: number): number {
    const S = r * r + this.plan.throat ** 2;
    return (2 * (2 * r * r - S)) / (S * S);
  }
  override load(list: readonly number[]): Walker {
    return super.load([...list.slice(0, 9), 0, 0, 0]);
  }
  override circle(): boolean {
    return false;
  }
  /** Whoever leaves the axis leaves the diagram: the engine pushes along it only. */
  override go(m: Walker, time: number, engine?: Engine): void {
    super.go(m, time, engine && ((m) => plus([0, 0, 0], unit(m.n), dot(engine(m as Walker), m.n))));
  }

  /** In Mino time r and the polar angle obey r″ = R′/2 and θ″ = Θ′/2, with no angular momentum about the axis. */
  override look(m: Walker, psi: number, trail?: Trail): Ray {
    const a = this.plan.throat;
    const { E: e, p: speed } = upright(m, 1);
    const c = -Math.cos(psi);
    const E = e + c * speed;
    const S0 = m.r * m.r + a * a;
    const K = S0 * Math.sin(psi) ** 2;
    const aE = a * a * E * E;
    const far = Math.max(200, 3 * Math.abs(m.r));
    const [inner, outer] = this.horizons;
    /** The angle by which light falling in and light coming out differ: infinite at each horizon. */
    const turn = (r: number) =>
      (a / (outer - inner)) * Math.log(Math.abs((r - outer) / (r - inner)));
    let [r, p, th, t] = [m.r, (speed + c * e) * S0, 0, Math.sqrt(K)];
    let [x, y] = [m.a, m.b];
    // The azimuth is counted in the way that stays finite on the horizon which the ray crosses.
    let way = (Math.sign(p) || 1) * (Math.sign(E) || 1);
    let phi = way > 0 ? -2 * turn(r) : 0;
    const passes: number[] = [];
    const rate = (r: number, p: number, th: number, t: number) => {
      const S = r * r + a * a;
      return [
        p,
        2 * E * E * r * S - (r - 1) * K,
        t,
        -aE * Math.sin(th) * Math.cos(th),
        -a * E + (a * K) / (E * S + way * p || 1e-12),
      ];
    };
    const end = (fate: Ray['fate'], angle = Math.abs(th)): Ray => ({
      fate, world: fate === 'sky' ? worldAt(x, y, r < 0) : 0, angle, E, twist: phi + way * turn(r), passes,
    }); // prettier-ignore
    trail?.(r, 0, this.at(m), E, p / S0);
    for (let i = 0; i < 2500; i++) {
      const S = r * r + a * a;
      const h = -Math.min(
        0.05 / Math.max(Math.abs(t), Math.sqrt(aE), 1e-6),
        (0.05 * Math.sqrt(S)) / Math.max(Math.abs(p), 1e-9),
        0.045 / (Math.abs(E) * Math.sqrt(S) + 1e-9),
      );
      const A = rate(r, p, th, t);
      const B = rate(
        r + (h / 2) * A[0],
        p + (h / 2) * A[1],
        th + (h / 2) * A[2],
        t + (h / 2) * A[3],
      );
      const C = rate(
        r + (h / 2) * B[0],
        p + (h / 2) * B[1],
        th + (h / 2) * B[2],
        t + (h / 2) * B[3],
      );
      const D = rate(r + h * C[0], p + h * C[1], th + h * C[2], t + h * C[3]);
      const [dr, dp, dth, dt, dphi] = A.map((v, k) => (h / 6) * (v + 2 * B[k] + 2 * C[k] + D[k]));
      const [r1, th1] = [r, Math.abs(th)];
      r += dr;
      p += dp;
      th += dth;
      t += dt;
      phi += dphi;
      // The radial equation once more, as a first integral: it keeps the steps from straying.
      const now = r * r + a * a;
      const square = (E * now) ** 2 - (now - 2 * r) * K;
      if (square > 0.01 * (E * now) ** 2) p = Math.sign(p) * Math.sqrt(square);
      for (const h of this.horizons)
        if ((h - r1) * (h - r) <= 0) {
          if (r > r1 === E > 0) x--;
          else y--;
        }
      if (p && Math.sign(p) * (Math.sign(E) || 1) !== way) {
        phi += 2 * way * turn(r);
        way = -way;
      }
      // The plane of the gas is crossed at θ = π/2, 3π/2 …
      const [n1, n] = [th1, Math.abs(th)].map((v) => Math.floor(v / Math.PI + 0.5));
      if (n > n1 && x === 0 && y === 0) {
        const share = (n * Math.PI - Math.PI / 2 - th1) / (Math.abs(th) - th1);
        passes.push(r1 + share * (r - r1));
      }
      trail?.(r, Math.abs(th), [0, 0], E, p / now);
      if (r * r + (a * Math.cos(th)) ** 2 < RING) return end('ring');
      if (Math.abs(r) > far && p * r < 0)
        return end(
          'sky',
          Math.abs(th) + Math.atan2(Math.abs(t), Math.abs(r * p) / (r * r + a * a)),
        );
    }
    return end('unknown');
  }
}
