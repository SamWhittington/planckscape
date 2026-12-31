import {
  HalfFloatType,
  LinearFilter,
  Vector3,
  WebGLRenderTarget,
  type TextureDataType,
  type WebGLRenderer,
} from 'three';
import add from './add.glsl';
import { Pass } from './pass';
import type { Frame, Picture } from './stage';

/** Samples of a picture, each shifted by a part of a pixel, and their mean. */
export class Samples {
  readonly mean: WebGLRenderTarget;
  private readonly sampled: WebGLRenderTarget;
  private readonly add = new Pass(add, { sampled: { value: null as unknown } }, true);
  private readonly lens = new Vector3();

  constructor(
    private readonly renderer: WebGLRenderer,
    /** The numbers in which the mean is kept. */
    type: TextureDataType,
    private readonly picture: Picture,
    width: number,
    height: number,
  ) {
    const { bodies = false } = picture;
    this.mean = new WebGLRenderTarget(width, height, {
      type,
      depthBuffer: false,
      minFilter: LinearFilter,
    });
    this.sampled = new WebGLRenderTarget(width, height, {
      type: HalfFloatType,
      depthBuffer: bodies,
      samples: bodies ? 4 : 0,
    });
  }

  resize(width: number, height: number): void {
    this.mean.setSize(width, height);
    this.sampled.setSize(width, height);
  }

  /**
   * Adds the sample of this number to the mean, with this weight, in the lower left width × height
   * pixels. The middle of the picture is at x, y (pixels), a pixel is `unit` wide, and `half` is for the frame.
   */
  take(
    sample: number,
    weight: number,
    width: number,
    height: number,
    [x, y, unit]: readonly [number, number, number],
    half: Frame['half'],
  ): Frame {
    const { renderer, sampled, mean, lens } = this;
    // A sequence that fills the pixel evenly, however many samples there will be (Roberts' R2).
    const shift = (g: number) => ((0.5 + sample * g) % 1) - 0.5;
    lens.set(x + shift(0.7548776662466927), y + shift(0.5698402909980532), unit);
    sampled.viewport.set(0, 0, width, height);
    mean.viewport.set(0, 0, width, height);
    const frame = { target: sampled, width, height, lens, half, sample };
    renderer.setRenderTarget(sampled);
    renderer.clear();
    this.picture.draw(frame);
    this.add.uniforms.sampled.value = sampled.texture;
    this.add.weight = weight;
    this.add.draw(renderer, mean);
    return frame;
  }

  dispose(): void {
    for (const x of [this.mean, this.sampled, this.add]) x.dispose();
  }
}
