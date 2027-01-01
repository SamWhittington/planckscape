import {
  Data3DTexture,
  FloatType,
  HalfFloatType,
  LinearFilter,
  NearestFilter,
  RGBAFormat,
  Vector4,
  WebGL3DRenderTarget,
} from 'three';
import { Pass } from '../../gpu/pass';
import type { Stage } from '../../gpu/stage';
import bake from './bake.glsl';
import { corners } from '../../light/bps-string';
import type { Curve } from './curve';

/** Nodes along a side of the box round the curve, and of the one that holds all the space outside. */
const [INSIDE, OUTSIDE] = [112, 64];

/** The field of a curve in two boxes of the card's memory, computed there anew for every curve. */
export class Bake {
  private readonly boxes: WebGL3DRenderTarget[];
  private readonly pass = new Pass(bake, {
    corners: { value: Array.from({ length: 64 }, () => new Vector4()) },
    layer: { value: 0 },
    cells: { value: 1 },
    wide: { value: 1 },
    reach: { value: 1 },
    inside: { value: true },
  });

  constructor(private readonly stage: Stage) {
    this.boxes = [INSIDE, OUTSIDE].map((n) => {
      const box = new WebGL3DRenderTarget(n, n, n, { count: 4, depthBuffer: false });
      // three.js gives only the first of several textures a depth.
      box.textures = box.textures.map((_, i) => {
        const t = new Data3DTexture(null, n, n, n);
        return Object.assign(t, {
          format: RGBAFormat,
          type: i === 3 ? FloatType : HalfFloatType,
          minFilter: i === 3 ? NearestFilter : LinearFilter,
          magFilter: i === 3 ? NearestFilter : LinearFilter,
          isRenderTargetTexture: true,
          renderTarget: box,
        });
      });
      return box;
    });
  }

  /** For the shader of the picture. */
  get textures() {
    const [a, b] = this.boxes.map((box) => box.textures);
    return { in1: a[0], in2: a[1], in3: a[2], runs: a[3], out1: b[0], out2: b[1], out3: b[2] };
  }

  /** Computes the field, with this share of the nodes along each side; how far the box and the near part reach. */
  draw(curve: Curve, share = 1): { ball: number; reach: number } {
    for (const [i, n] of [INSIDE, OUTSIDE].entries())
      this.boxes[i].setSize(n * share, n * share, n * share);
    const u = this.pass.uniforms;
    const ball = 1.45 * curve.size;
    const reach = (5 * 2 * ball) / this.boxes[0].width;
    corners.forEach((c, i) => u.corners.value[i].set(...c));
    u.reach.value = reach;
    this.boxes.forEach((box, i) => {
      u.inside.value = i === 0;
      u.wide.value = i === 0 ? ball : 1 / ball;
      u.cells.value = box.width;
      for (let k = 0; k < box.width; k++) {
        u.layer.value = k;
        this.pass.draw(this.stage.renderer, box, k);
      }
    });
    return { ball, reach };
  }

  dispose(): void {
    for (const x of [...this.boxes, this.pass]) x.dispose();
  }
}
