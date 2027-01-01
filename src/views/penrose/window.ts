/** The window of a traveller: the light that arrives, followed back to where it came from. */
import {
  DataTexture,
  Matrix3,
  NearestFilter,
  FloatType,
  RGBAFormat,
  Vector2,
  Vector3,
  Vector4,
  type IUniform,
} from 'three';
import { Axis } from '../../causal/axis';
import { Cosmos, type Voyager } from '../../causal/cosmos';
import { cross, dot, plus, turned, unit, upright } from '../../causal/motion';
import type { Ray, Space, Traveller } from '../../causal/space';
import { Falling } from '../../causal/falling';
import { Star } from '../../causal/star';
import { Still, type Walker } from '../../causal/still';
import { Wave } from '../../causal/wave';
import { Pass } from '../../gpu/pass';
import type { Frame, Stage } from '../../gpu/stage';
import { floats } from '../../gpu/textures';
import type { Vec3 } from '../../kernel/types';
import { circle, flux } from '../../light/orbits';
import { heaven, skyUniforms } from '../../look/sky';
import type { Pane } from './chart';
import cosmosShader from './cosmos.glsl';
import roundShader from './round.glsl';
import type { S } from './spaces';
import stillShader from './still.glsl';
import { HUES } from './worlds';

/** The gas ends here (M), and goes round this axis, which is hardly off the way of who falls. */
const OUTER = 15;
const POLE = unit([0.16, -0.1, 1]);
/** Angles for which light is followed while something moves, and for a picture that stays. */
const FEW = 480;
const MANY = 1800;
const FATE = { unknown: 0, singularity: 1, star: 2, ring: 3, sky: 10 };

/** Where somebody looks: to the right, up and ahead, as directions of space. */
export function gazeOf(space: Space, m: Traveller, [yaw, pitch]: readonly number[]): [Vec3, Vec3, Vec3] {
  // Straight ahead is the centre; in a universe that lies on the left it is on the other side.
  const left = (m as Walker).kind === 'L' ? 1 : -1;
  const middle: Vec3 = space instanceof Cosmos ? [0.9, 0.3, 0.2] : plus([0, 0, 0], m.n, left);
  const ahead = unit(middle);
  const right = unit(cross(ahead, Math.abs(ahead[2]) > 0.98 ? [0, 1, 0] : [0, 0, 1]));
  const up = cross(right, ahead);
  const way = turned(turned(ahead, right, pitch), up, -yaw);
  const across = turned(right, up, -yaw);
  return [across, cross(across, way), way];
} // prettier-ignore

/** Entries of the table for round.glsl: a ray for each angle, and where between two of them the fate changes. */
export function table(look: (psi: number) => Ray, n: number): Float32Array<ArrayBuffer> {
  const data = new Float32Array(8 * n);
  const code = (x: Ray) => FATE[x.fate] + (x.fate === 'sky' ? x.world : 0);
  const rays = Array.from({ length: n }, (_, i) => look((Math.PI * i) / (n - 1)));
  rays.forEach((x, i) => {
    const fate = code(x);
    let split = 0.5;
    if (i < n - 1 && code(rays[i + 1]) !== fate) {
      let [low, high] = [0, 1];
      for (let k = 0; k < 7; k++) {
        const t = (low + high) / 2;
        if (code(look((Math.PI * (i + t)) / (n - 1))) === fate) low = t;
        else high = t;
      }
      split = (low + high) / 2;
    }
    data.set([x.angle, x.E, fate, x.glow ?? 0], 4 * i);
    data.set([x.twist ?? 0, x.passes?.[0] ?? 0, x.passes?.[1] ?? 0, split], 4 * (n + i));
  });
  return data;
}

export class Window {
  private readonly shared;
  private readonly passes = new Map<string, Pass>();
  private rays = new DataTexture();
  private growth: DataTexture | null = null;
  private gas = floats([[1]]);
  private space!: Space;
  private m!: Traveller;
  /** For how many angles light has been followed since the traveller moved. */
  private known = 0;

  constructor(private readonly stage: Stage) {
    this.shared = {
      ...skyUniforms(stage),
      lens: { value: new Vector3() },
      pane: { value: new Vector4() },
      sight: { value: new Vector3() },
      eyes: { value: new Matrix3() },
      outwards: { value: new Vector3() },
      sideways: { value: new Vector3() },
      heaven: { value: heaven([-1, -0.42, 0.13], [-0.1, 0.75, 0.7]) },
      hues: { value: HUES.map((h) => new Vector3(...h)) },
      tint: { value: 0 },
      bright: { value: 1 },
      gasAt: { value: this.gas },
      heat: { value: 5600 },
      clock: { value: 0 },
      disc: { value: new Vector3() },
      pole: { value: new Vector3(...POLE) },
    };
  }

  set clock(x: number) {
    this.shared.clock.value = x;
  }
  get clock(): number {
    return this.shared.clock.value;
  }

  /** Another space: gas goes round a hole only where its temperature is known. */
  open(space: Space): void {
    this.space = space;
    const u = this.shared;
    const law = space instanceof Still ? space.plan.law : [0, 0, 0, 0];
    const spin = space instanceof Axis ? space.plan.throat : 0;
    const q2 = law[2];
    const gas = spin > 0 || (space instanceof Still && law[0] === 1 && q2 < 1 && !space.plan.throat && !law[3] && !space.plan.growth); // prettier-ignore
    u.disc.value.set(0, 0, 0);
    if (!gas) return;
    const { r, F } = flux(spin, q2, OUTER, 400);
    const most = Math.max(...F);
    u.gasAt.value.dispose();
    u.gasAt.value = floats(r.map((x, i) => [(F[i] / most) ** 0.25, ...circle(x, spin, q2).slice(0, 2)]));
    u.disc.value.set(1, r[0], OUTER);
  } // prettier-ignore

  set(m: Traveller, s: S): void {
    [this.m, this.known] = [m, 0];
    const u = this.shared;
    const [right, up, ahead] = gazeOf(this.space, m, s.gaze);
    u.eyes.value.set(right[0], up[0], ahead[0], right[1], up[1], ahead[1], right[2], up[2], ahead[2]); // prettier-ignore
    u.outwards.value.set(...m.n);
    u.sight.value.z = s.gaze[2];
    u.tint.value = Number(s.worlds);
    const sphere = this.space.around(m);
    const { V, w, E, p } = upright(m, sphere || 1);
    u.sideways.value.set(...V);
    // The eye adapts to where it looks: to light that was sent with this share of the frequency seen. All that hot gas
    // radiates grows with the fourth power of the shift; what one sees of the stars, much less.
    const sent = Math.abs(w * (E - dot(ahead, m.n) * p));
    u.bright.value = u.disc.value.x
      ? 0.55 * Math.min(6, Math.max(2e-3, sent ** 3))
      : Math.min(2, Math.max(0.01, sent ** 1.5));
    if (this.space instanceof Cosmos) {
      const { q, a } = m as Voyager;
      u.sideways.value.set(q[0] / a, q[1] / a, q[2] / a);
      u.bright.value = 1;
    }
  }

  private pass(name: string, shader: string, uniforms: () => Record<string, IUniform>): Pass {
    const pass = this.passes.get(name) ?? new Pass(shader, { ...this.shared, ...uniforms() });
    this.passes.set(name, pass);
    return pass;
  }

  private follow(): void {
    const n = this.stage.resting ? MANY : FEW;
    if (this.known >= n) return;
    this.known = n;
    this.rays.dispose();
    this.rays = new DataTexture(table((psi) => this.space.look(this.m, psi), n), n, 2, RGBAFormat, FloatType);
    this.rays.minFilter = this.rays.magFilter = NearestFilter;
    this.rays.needsUpdate = true;
  } // prettier-ignore

  /** `pane` is what can be seen of the window, whose middle is that of the view; it is drawn as far as `whole`. */
  draw(frame: Frame, pane: Pane, whole: Pane): void {
    const { space, shared } = this;
    shared.lens.value.copy(frame.lens);
    shared.pane.value.set(...whole);
    shared.sight.value.x = (pane[0] + pane[1]) / 2;
    shared.sight.value.y = (pane[2] + pane[3]) / 2;
    // The angle of sight is that of the shorter side of the window.
    const wide = shared.sight.value.z;
    const short = Math.min(pane[1] - pane[0], pane[3] - pane[2]) / 2;
    shared.sight.value.z = wide / short;
    this.look(space).draw(this.stage.renderer, frame.target);
    shared.sight.value.z = wide;
  }

  private look(space: Space): Pass {
    if (space instanceof Cosmos) {
      this.growth ??= floats(Array.from({ length: 1024 }, (_, i) => [space.moment('eta', (space.end * i) / 1023).a]));
      const pass = this.pass('cosmos', cosmosShader, () => ({
        eyeAt: { value: new Vector3() },
        era: { value: new Vector4() },
        growth: { value: this.growth },
        end: { value: space.end },
      }));
      const m = this.m as Voyager;
      pass.uniforms.eyeAt.value.set(...m.n).multiplyScalar(m.r);
      pass.uniforms.era.value.set(m.a, m.eta, space.clear.a, space.clear.eta);
      return pass;
    }
    if (space instanceof Still && !(space instanceof Axis)) {
      const pass = this.pass('still', stillShader, () => ({
        law: { value: new Vector4() },
        shape: { value: new Vector4() },
        horizons: { value: new Vector4() },
        eyeAt: { value: new Vector2() },
        tile: { value: new Vector3() },
      }));
      const { law, throat, size, inner, outer } = space.plan;
      const m = this.m as Walker;
      const { E, p } = upright(m, space.around(m));
      const far = outer === 'flat' ? 160 * size : 60 * (space.horizons.at(-1) ?? size);
      pass.uniforms.law.value.set(...law);
      pass.uniforms.shape.value.set(throat, size, Math.max(far, 4 * Math.abs(m.r)), p);
      pass.uniforms.horizons.value.set(...[0, 1, 2, 3].map((i) => space.horizons[i] ?? 1e9));
      pass.uniforms.eyeAt.value.set(m.r, E);
      pass.uniforms.tile.value.set(m.a, m.b, { singularity: 0, centre: 1, through: 2 }[inner]);
      return pass;
    }
    this.follow();
    const pass = this.pass('round', roundShader, () => ({ rays: { value: this.rays }, glow: { value: 0 } }));
    pass.uniforms.rays.value = this.rays;
    // The wave, and the light that falls in, shine by themselves, which they would not.
    pass.uniforms.glow.value = space instanceof Wave ? 0.3 : space instanceof Falling && !(space instanceof Star) ? 0.5 : 0;
    return pass;
  } // prettier-ignore

  dispose(): void {
    const u = this.shared;
    for (const t of [u.planck, u.glowMap, u.starCells, u.starList, u.gasAt]) t.value.dispose();
    for (const x of [this.rays, this.growth, ...this.passes.values()]) x?.dispose();
  }
}
