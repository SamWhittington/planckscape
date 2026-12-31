import {
  BufferGeometry,
  Camera,
  CustomBlending,
  Float32BufferAttribute,
  GLSL3,
  Mesh,
  NoBlending,
  OneMinusSrcAlphaFactor,
  RawShaderMaterial,
  Scene,
  SrcAlphaFactor,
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

/** A fragment shader run on every pixel of a target. With `blend` its alpha is the weight. */
export class Pass<U extends Record<string, IUniform> = Record<string, IUniform>> {
  private readonly material: RawShaderMaterial;
  private readonly scene = new Scene();

  constructor(
    fragmentShader: string,
    readonly uniforms: U,
    blend = false,
  ) {
    this.material = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
      blending: blend ? CustomBlending : NoBlending,
      blendSrc: SrcAlphaFactor,
      blendDst: OneMinusSrcAlphaFactor,
    });
    const mesh = new Mesh(TRIANGLE, this.material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }

  draw(renderer: WebGLRenderer, target: WebGLRenderTarget | null): void {
    renderer.setRenderTarget(target);
    renderer.render(this.scene, CAMERA);
  }

  dispose(): void {
    this.material.dispose();
  }
}
