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
import { Falling, type Faller } from '../../causal/falling';
import { Star } from '../../causal/star';
import { Still, type Walker } from '../../causal/still';
import { Wave } from '../../causal/wave';
import { Pass } from '../../gpu/pass';
import type { Frame, Stage } from '../../gpu/stage';
import { floats } from '../../gpu/textures';
import type { Vec2, Vec3 } from '../../kernel/types';
import { circle, flux } from '../../light/orbits';
import { blackBody } from '../../look/planck';
import { heaven, skyUniforms } from '../../look/sky';
import type { Pane } from './chart';
import cosmosShader from './cosmos.glsl';
import { Lanterns, type Gas, type Image } from './lanterns';
import roundShader from './round.glsl';
import type { S } from './spaces';
import stillShader from './still.glsl';
import { HUES } from './worlds';

/** The gas ends here (M), and goes round this axis, which is hardly off the way of who falls. */
const OUTER = 15;
const POLE = unit([0.16, -0.1, 1]);
/** Angles for which light is followed while something moves, and for a picture that stays. */
const FEW = 300;
const MANY = 1800;
/** How bright the sky is that nothing shifts, and fire. */
const SKY = 1.7;
const FIRE = 0.2;
const LANTERN = 2.6;
/** The share of what it still has to get used to that the eye does in a frame. */
const SLOW = 0.1;
const FATE = { unknown: 0, singularity: 1, star: 2, ring: 3, sky: 10 };

/** Where somebody looks: to the right, up and ahead, as directions of space. */
export function gazeOf(space: Space, m: Traveller, [yaw, pitch]: readonly number[]): [Vec3, Vec3, Vec3] {
  const ahead = unit(space.ahead(m));
  const right = unit(cross(ahead, Math.abs(ahead[2]) > 0.98 ? [0, 1, 0] : [0, 0, 1]));
  const up = cross(right, ahead);
  const way = turned(turned(ahead, right, pitch), up, -yaw);
  const across = turned(right, up, -yaw);
  return [across, cross(across, way), way];
} // prettier-ignore

/** How much brighter the light of the stars is for the eye when its frequency is so many times as high. */
const brighter = (() => {
  const light = (T: number) => {
    const [r, g, b] = blackBody(T);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [low, high, n] = [-3.2, 3.2, 128];
  const table = Array.from({ length: n + 1 }, (_, i) => Math.log(light(5200 * Math.exp(low + ((high - low) * i) / n)) / light(5200)));
  return (shift: number): number => {
    const x = Math.min(n - 1e-6, Math.max(0, ((Math.log(shift) - low) / (high - low)) * n));
    const i = Math.floor(x);
    return Math.exp(table[i] + (x - i) * (table[i + 1] - table[i]));
  };
})(); // prettier-ignore

/** How near the singularity is to somebody who cannot miss it: from nothing at a fraction of the radius of the hole to 1. */
function nearEnd(space: Space, m: Traveller): number {
  const sure = space instanceof Still ? space.plan.inner === 'singularity' && !space.plan.law[2] && !space.plan.law[3] : space instanceof Falling && space.weight(m as Faller) === Infinity && !space.smooth;
  const x = Math.min(1, Math.max(0, (0.34 - m.r) / 0.3));
  return sure ? x * x * (3 - 2 * x) : 0;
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
  private readonly lanterns: Lanterns;
  private images: Image[] | null = null;
  private calm = false;
  /** Nothing of this space has been seen yet. */
  private fresh = true;
  private gasOf: Gas | null = null;
  private lit = false;
  /** The numbers of the traveller for whom light was followed. */
  private at: readonly number[] = [];

  constructor(private readonly stage: Stage) {
    this.lanterns = new Lanterns(stage);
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
      bright: { value: new Vector2(1, 1) },
      fine: { value: 0.002 },
      nets: { value: 1 },
      closed: { value: 0 },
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
    this.lanterns.open(space);
    this.fresh = true;
    const u = this.shared;
    const law = space instanceof Still ? space.plan.law : [0, 0, 0, 0];
    const spin = space instanceof Axis ? space.plan.throat : 0;
    const q2 = law[2];
    const gas = spin > 0 || (space instanceof Still && law[0] === 1 && q2 < 1 && !space.plan.throat && !law[3] && !space.plan.growth); // prettier-ignore
    u.disc.value.set(0, 0, 0);
    this.gasOf = null;
    if (!gas) return;
    const { r, F } = flux(spin, q2, OUTER, 400);
    const most = Math.max(...F);
    u.gasAt.value.dispose();
    u.gasAt.value = floats(r.map((x, i) => [(F[i] / most) ** 0.25, ...circle(x, spin, q2).slice(0, 2)]));
    u.disc.value.set(1, r[0], OUTER);
    if (!spin) this.gasOf = { pole: POLE, inner: r[0], outer: OUTER };
  } // prettier-ignore

  set(m: Traveller, s: S): void {
    if (m !== this.m || s.flight !== this.at || s.lanterns !== this.lit) [this.known, this.images] = [0, null]; // prettier-ignore
    [this.m, this.at] = [m, s.flight];
    this.lit = s.lanterns;
    const u = this.shared;
    const [right, up, ahead] = gazeOf(this.space, m, s.gaze);
    u.eyes.value.set(right[0], up[0], ahead[0], right[1], up[1], ahead[1], right[2], up[2], ahead[2]); // prettier-ignore
    u.outwards.value.set(...m.n);
    u.sight.value.z = s.gaze[2];
    u.tint.value = Number(s.worlds);
    u.nets.value = Number(s.nets);
    u.closed.value = nearEnd(this.space, m);
    if (this.space instanceof Cosmos) {
      const { q, a } = m as Voyager;
      u.sideways.value.set(q[0] / a, q[1] / a, q[2] / a);
    } else u.sideways.value.set(...upright(m, this.space.around(m) || 1).V);
  }

  /** The way in which a place of the picture lies, and a way in the picture, for the eye. */
  private way(x: number, y: number): Vec3 {
    const { eyes, sight } = this.shared;
    const d = new Vector3(
      (x - sight.value.x) * sight.value.z,
      (y - sight.value.y) * sight.value.z,
      1,
    )
      .applyMatrix3(eyes.value)
      .normalize();
    return [d.x, d.y, d.z];
  }
  private on = ([x, y, z]: Vec3): Vec2 | null => {
    const { eyes, sight } = this.shared;
    const e = eyes.value.elements;
    const ahead = x * e[6] + y * e[7] + z * e[8];
    if (ahead < 0.05) return null;
    return [
      sight.value.x + (x * e[0] + y * e[1] + z * e[2]) / ahead / sight.value.z,
      sight.value.y + (x * e[3] + y * e[4] + z * e[5]) / ahead / sight.value.z,
    ];
  };

  /**
   * What the eye makes of the light, which it gets used to: of that of the sky as much as it sees of it in the window, and of
   * that of hot gas, all of which grows with the fourth power of the shift, by how it is shifted in the direction of its gaze.
   */
  private adapt([left, right, low, high]: Pane): void {
    const { bright, sideways, eyes } = this.shared;
    const { space, m } = this;
    if (space instanceof Cosmos) return void bright.value.set(1, 1);
    const { E, p } = upright(m, space.around(m) || 1);
    const V = sideways.value.toArray() as Vec3;
    const g = Math.sqrt(1 + dot(V, V));
    const [across, down] = [28, 18];
    let sum = 0;
    for (let i = 0; i < across; i++)
      for (let k = 0; k < down; k++) {
        const e = this.way(left + ((right - left) * (i + 0.5)) / across, low + ((high - low) * (k + 0.5)) / down);
        const s = dot(e, V);
        const w = g - s;
        const d = unit(plus(e, V, -1 + s / (1 + g)));
        const psi = Math.acos(Math.min(1, Math.max(-1, dot(d, m.n))));
        const ray = this.ray(psi);
        if (ray.fate === 'sky') sum += brighter(1 / Math.max(1e-4, Math.abs(w * (ray.sent ?? ray.E))));
      }
    const mean = sum / (across * down);
    const e = eyes.value.elements;
    const sent = Math.abs(E - (e[6] * m.n[0] + e[7] * m.n[1] + e[8] * m.n[2]) * p);
    // It takes a moment, while something moves.
    const goal = SKY / (mean + 0.05) ** 0.5;
    const was = bright.value.x;
    bright.value.set(this.stage.resting || this.fresh ? goal : was * (goal / was) ** SLOW, FIRE * Math.min(6, Math.max(2e-3, sent ** 3)));
  } // prettier-ignore
  /** The ray from about this direction. */
  private ray(psi: number): Ray {
    const { rays, psi: angles } = this.lanterns.sight;
    const j = angles.findIndex((x) => x > psi);
    return j < 1
      ? rays[j ? rays.length - 1 : 0]
      : rays[psi - angles[j - 1] < angles[j] - psi ? j - 1 : j];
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
  draw(frame: Frame, pane: Pane, whole: Pane, pixel: number): void {
    const { space, shared, lanterns } = this;
    shared.lens.value.copy(frame.lens);
    shared.pane.value.set(...whole);
    shared.fine.value = pixel;
    shared.sight.value.x = (pane[0] + pane[1]) / 2;
    shared.sight.value.y = (pane[2] + pane[3]) / 2;
    // The angle of sight is that of the shorter side of the window.
    const wide = shared.sight.value.z;
    const short = Math.min(pane[1] - pane[0], pane[3] - pane[2]) / 2;
    shared.sight.value.z = wide / short;
    const still = space instanceof Cosmos;
    // A picture that stays is made with more light, and with all lanterns.
    const { resting } = this.stage;
    if (!still && (!this.images || (this.lit && !lanterns.whole) || (resting && !this.calm))) {
      this.calm = resting;
      lanterns.sight.look(space, this.m, resting);
      this.images = this.lit ? lanterns.soften(lanterns.see(space, this.m, this.gasOf)) : lanterns.clear();
    }
    this.adapt(pane);
    this.fresh = false;
    this.look(space).draw(this.stage.renderer, frame.target);
    if (this.images?.length) {
      const { target, lens } = frame;
      const edge = (x: number, middle: number, most: number) => Math.min(most, Math.max(0, Math.round(middle + x / lens.z)));
      const [left, right, low, high] = [edge(whole[0], lens.x, frame.width), edge(whole[1], lens.x, frame.width), edge(whole[2], lens.y, frame.height), edge(whole[3], lens.y, frame.height)];
      target.scissorTest = true;
      target.scissor.set(left, low, right - left, high - low);
      lanterns.draw(frame, this.images, this.on, LANTERN, pixel);
      target.scissorTest = false;
    }
    shared.sight.value.z = wide;
  } // prettier-ignore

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
        growth: { value: 0 },
        alone: { value: false },
        shape: { value: new Vector4() },
        horizons: { value: new Vector4() },
        eyeAt: { value: new Vector2() },
        tile: { value: new Vector3() },
      }));
      const { law, growth, throat, size, inner, outer } = space.plan;
      const m = this.m as Walker;
      const { E, p } = upright(m, space.around(m));
      const far = outer === 'flat' ? 160 * size : 60 * (space.horizons.at(-1) ?? size);
      pass.uniforms.law.value.set(...law);
      pass.uniforms.growth.value = growth;
      pass.uniforms.alone.value = !law[0] && !throat;
      pass.uniforms.shape.value.set(throat, size, Math.max(far, 4 * Math.abs(m.r)), p);
      pass.uniforms.horizons.value.set(...[0, 1, 2, 3].map((i) => space.horizons[i] ?? 1e9));
      // The card's numbers must tell on which side of a horizon one is.
      const [low, high] = space.limits(m.j);
      const side = 1e-5 * size;
      pass.uniforms.eyeAt.value.set(Math.min(high - side, Math.max(low + (low ? side : 0), m.r)), E);
      pass.uniforms.tile.value.set(m.a, m.b, { singularity: 0, centre: 1, through: 2 }[inner]);
      return pass;
    }
    this.follow();
    const pass = this.pass('round', roundShader, () => ({ rays: { value: this.rays }, glow: { value: 0 } }));
    pass.uniforms.rays.value = this.rays;
    // The wave, and the light that falls in, shine by themselves, which they would not.
    pass.uniforms.glow.value = space instanceof Wave ? 0.1 : space instanceof Falling && !(space instanceof Star) ? 2.2 : 0;
    return pass;
  } // prettier-ignore

  dispose(): void {
    const u = this.shared;
    for (const t of [u.planck, u.glowMap, u.starCells, u.starList, u.gasAt]) t.value.dispose();
    for (const x of [this.rays, this.growth, this.lanterns, ...this.passes.values()]) x?.dispose();
  }
}
