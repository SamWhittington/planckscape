import {
  BufferGeometry,
  Camera,
  ConstantAlphaFactor,
  CustomBlending,
  Float32BufferAttribute,
  GLSL3,
  Mesh,
  NoBlending,
  OneMinusConstantAlphaFactor,
  RawShaderMaterial,
  Scene,
  type IUniform,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';

const CAMERA = new Camera();
/** One triangle that covers the screen. */
const TRIANGLE = new BufferGeometry().setAttribute(
  'position',
  new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
);
const vertexShader = 'in vec3 position; void main() { gl_Position = vec4(position, 1.0); }';

/**
 * A fragment shader run on every pixel of a target. With `mean` the target keeps a mean, in which what
 * is drawn has the share `weight`.
 */
export class Pass<U extends Record<string, IUniform> = Record<string, IUniform>> {
  private readonly material: RawShaderMaterial;
  private readonly scene = new Scene();

  constructor(
    fragmentShader: string,
    readonly uniforms: U,
    mean = false,
  ) {
    this.material = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
      blending: mean ? CustomBlending : NoBlending,
      blendSrc: ConstantAlphaFactor,
      blendDst: OneMinusConstantAlphaFactor,
    });
    const mesh = new Mesh(TRIANGLE, this.material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }

  set weight(share: number) {
    this.material.blendAlpha = share;
  }

  /** Draws on a target, or on one layer of a target in three dimensions. */
  draw(renderer: WebGLRenderer, target: WebGLRenderTarget | null, layer = 0): void {
    renderer.setRenderTarget(target, layer);
    renderer.render(this.scene, CAMERA);
  }

  dispose(): void {
    this.material.dispose();
  }
}
