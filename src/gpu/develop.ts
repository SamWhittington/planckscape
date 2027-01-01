import {
  HalfFloatType,
  LinearFilter,
  Vector2,
  Vector4,
  WebGLRenderTarget,
  type Texture,
  type WebGLRenderer,
} from 'three';
import develop from './develop.glsl';
import enlarge from './enlarge.glsl';
import glow from './glow.glsl';
import { Pass } from './pass';

/** How the light of a picture is developed. */
export interface Look {
  exposure: number;
  /** The share of light that goes into the halo. */
  halo: number;
  /** `data`: colours stand for numbers and stay as they are. `paint`: lit bodies. `light`: light itself. */
  curve: 'data' | 'paint' | 'light';
}
export const LOOK: Look = { exposure: 1, halo: 0.05, curve: 'paint' };

const LEVELS = 5;

/** Glow, tone and encoding: the last step before the screen. */
export class Developer {
  private readonly levels = Array.from(
    { length: LEVELS },
    () =>
      new WebGLRenderTarget(1, 1, {
        type: HalfFloatType,
        depthBuffer: false,
        minFilter: LinearFilter,
      }),
  );
  private readonly shrink: Pass;
  private readonly grow: Pass;
  private readonly last: Pass;
  private readonly enlarge: Pass;
  /** The picture where it has fewer pixels than the screen, as long as it is drawn so. */
  private readonly small = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  /** The part of the largest level that holds the halo. */
  private used: readonly [number, number] = [1, 1];

  constructor(private readonly renderer: WebGLRenderer) {
    const uniforms = (up: boolean) => ({
      from: { value: null as Texture | null },
      used: { value: new Vector2(1, 1) },
      size: { value: new Vector2() },
      up: { value: up },
    });
    this.shrink = new Pass(glow, uniforms(false));
    this.grow = new Pass(glow, uniforms(true), true);
    this.grow.weight = 0.5;
    this.last = new Pass(develop, {
      mean: { value: null },
      glow: { value: this.levels[0].texture },
      used: { value: new Vector2() },
      partGlow: { value: new Vector4() },
      usedGlow: { value: new Vector2() },
      size: { value: new Vector2() },
      exposure: { value: 1 },
      halo: { value: 0 },
      curve: { value: 0 },
      last: { value: true },
    });
    this.enlarge = new Pass(enlarge, {
      from: { value: this.small.texture },
      used: { value: new Vector2() },
      size: { value: new Vector2() },
    });
  }

  /** For pictures of at most this many pixels. */
  resize(width: number, height: number): void {
    this.levels.forEach((l, i) => l.setSize(...half(width, height, i + 2)));
  }

  /** Draws the lower left w × h pixels of `mean` on the screen; if it has more, they are enlarged along their edges. */
  show(mean: WebGLRenderTarget, w: number, h: number, look: Look): void {
    const { small, enlarge, renderer } = this;
    const size = renderer.getDrawingBufferSize(enlarge.uniforms.size.value as Vector2);
    if (w >= size.x) return this.draw(mean, w, h, look);
    if (small.width < w || small.height < h) small.setSize(w, h);
    small.viewport.set(0, 0, w, h);
    this.last.uniforms.last.value = false;
    this.draw(mean, w, h, look, small);
    this.last.uniforms.last.value = true;
    (enlarge.uniforms.used.value as Vector2).set(w, h);
    enlarge.draw(renderer, null);
  }

  /**
   * Draws the lower left w × h pixels of `mean` onto the whole target (or the screen), with the halo made
   * before. They are this part of the picture that made the halo: its corner and its size.
   */
  draw(
    mean: WebGLRenderTarget,
    w: number,
    h: number,
    look: Look,
    target: WebGLRenderTarget | null = null,
    [x, y, across, down]: readonly [number, number, number, number] = [0, 0, 1, 1],
  ): void {
    const u = this.last.uniforms;
    u.used.value.set(w / mean.width, h / mean.height);
    const [gx, gy] = this.used;
    u.usedGlow.value.set(gx, gy);
    u.partGlow.value.set(x * gx, y * gy, across * gx, down * gy);
    u.mean.value = mean.texture;
    u.exposure.value = look.exposure;
    u.halo.value = look.halo;
    u.curve.value = ['data', 'paint', 'light'].indexOf(look.curve);
    if (target) u.size.value.set(target.viewport.z, target.viewport.w);
    else this.renderer.getDrawingBufferSize(u.size.value);
    this.last.draw(this.renderer, target);
  }

  dispose(): void {
    for (const x of [...this.levels, this.small, this.shrink, this.grow, this.last, this.enlarge])
      x.dispose();
  }

  /** Makes the halo of the lower left w × h pixels of `mean`. */
  glow(mean: WebGLRenderTarget, w: number, h: number): void {
    const sizes = this.levels.map((_, i) => half(w, h, i + 2));
    const used = (i: number): [number, number] => [
      sizes[i][0] / this.levels[i].width,
      sizes[i][1] / this.levels[i].height,
    ];
    const step = (pass: Pass, from: Texture, part: [number, number], to: number) => {
      pass.uniforms.from.value = from;
      pass.uniforms.used.value.set(...part);
      pass.uniforms.size.value.set(...sizes[to]);
      this.levels[to].viewport.set(0, 0, ...sizes[to]);
      pass.draw(this.renderer, this.levels[to]);
    };
    for (let i = 0; i < LEVELS; i++)
      if (i === 0) step(this.shrink, mean.texture, [w / mean.width, h / mean.height], 0);
      else step(this.shrink, this.levels[i - 1].texture, used(i - 1), i);
    for (let i = LEVELS - 1; i > 0; i--) step(this.grow, this.levels[i].texture, used(i), i - 1);
    this.used = used(0);
  }
}

const half = (w: number, h: number, times: number): [number, number] => [
  Math.max(1, Math.ceil(w / 2 ** times)),
  Math.max(1, Math.ceil(h / 2 ** times)),
];
