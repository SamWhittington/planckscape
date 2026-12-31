import {
  DataTexture,
  FloatType,
  RGBAFormat,
  WebGLRenderTarget,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { Pass } from '../../gpu/pass';
import rateShader from './rate.glsl';
import { HALF, PACE, POINTS } from './solver';
import sumShader from './sum.glsl';

/** Every so often a state is kept, so that one can go back in time. */
const KEEP = 4;

/** The fluid on the card: the same steps as `advance` in solver.ts, in 32 bits. */
export class Fluid {
  time = 0;
  readonly step: number;
  private readonly targets: WebGLRenderTarget[];
  private readonly kept = new Map<number, WebGLRenderTarget>();
  private readonly rates: Pass;
  private readonly add: Pass;
  private readonly start = new DataTexture(new Float32Array(4), 1, 1, RGBAFormat, FloatType);
  private count = 0;

  constructor(
    private readonly renderer: WebGLRenderer,
    readonly points = POINTS,
    half = HALF,
  ) {
    const d = (2 * half) / points;
    this.step = PACE * d * d;
    this.targets = Array.from({ length: 6 }, () => this.target());
    this.rates = new Pass(rateShader, {
      s: { value: null as Texture | null },
      k: { value: null as Texture | null },
      share: { value: 0 },
      d: { value: d },
    });
    this.add = new Pass(sumShader, {
      s: { value: null as Texture | null },
      k1: { value: null as Texture | null },
      k2: { value: null as Texture | null },
      k3: { value: null as Texture | null },
      k4: { value: null as Texture | null },
      dt: { value: this.step },
    });
  }

  get state(): WebGLRenderTarget {
    return this.targets[0];
  }

  begin(data: Float32Array): void {
    this.start.dispose();
    this.start.image = { data: data as never, width: this.points, height: this.points };
    this.start.needsUpdate = true;
    for (const t of this.kept.values()) t.dispose();
    this.kept.clear();
    this.count = this.time = 0;
    this.copy(this.start, this.state);
  }

  /** Goes towards a time, with at most so many steps. Whether it has arrived. */
  seek(time: number, most: number): boolean {
    const goal = Math.round(time / this.step);
    if (goal < this.count) {
      const [at, old] = [...this.kept]
        .filter(([n]) => n <= goal)
        .sort((a, b) => b[0] - a[0])[0] ?? [0, null];
      this.copy(old ? old.texture : this.start, this.state);
      this.count = at;
    }
    const every = Math.round(KEEP / this.step);
    for (let i = 0; i < most && this.count < goal; i++) {
      this.advance();
      if (++this.count % every === 0 && !this.kept.has(this.count)) {
        const t = this.target();
        this.copy(this.state.texture, t);
        this.kept.set(this.count, t);
      }
    }
    this.time = this.count * this.step;
    return this.count === goal;
  }

  read(): Float32Array {
    const out = new Float32Array(4 * this.points ** 2);
    this.renderer.readRenderTargetPixels(this.state, 0, 0, this.points, this.points, out);
    return out;
  }

  dispose(): void {
    for (const x of [...this.targets, ...this.kept.values(), this.rates, this.add, this.start])
      x.dispose();
  }

  private advance(): void {
    const [state, next, ...k] = this.targets;
    const u = this.rates.uniforms;
    u.s.value = state.texture;
    [0, 0.5, 0.5, 1].forEach((share, i) => {
      u.k.value = k[i ? i - 1 : 3].texture;
      u.share.value = share * this.step;
      this.rates.draw(this.renderer, k[i]);
    });
    this.sum(
      state.texture,
      k.map((t) => t.texture),
      this.step,
      next,
    );
    this.targets[0] = next;
    this.targets[1] = state;
  }

  private copy(from: Texture, to: WebGLRenderTarget): void {
    this.sum(from, [from, from, from, from], 0, to);
  }

  private sum(s: Texture, [k1, k2, k3, k4]: Texture[], dt: number, to: WebGLRenderTarget): void {
    const u = this.add.uniforms;
    [u.s.value, u.k1.value, u.k2.value, u.k3.value, u.k4.value, u.dt.value] = [
      s,
      k1,
      k2,
      k3,
      k4,
      dt,
    ];
    this.add.draw(this.renderer, to);
  }

  private target(): WebGLRenderTarget {
    return new WebGLRenderTarget(this.points, this.points, { type: FloatType, depthBuffer: false });
  }
}
