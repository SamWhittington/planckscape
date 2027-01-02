import {
  BufferAttribute,
  BufferGeometry,
  Camera,
  CustomBlending,
  DoubleSide,
  DynamicDrawUsage,
  GLSL3,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RawShaderMaterial,
  Scene,
  Vector2,
  Vector3,
  type IUniform,
  type WebGLRenderer,
} from 'three';
import type { Frame } from './stage';

const HEAD = `
precision highp float;
uniform vec3 lens;
uniform vec2 size;
uniform float pixel; /* of the target, in units of the picture */
uniform vec3 moved; /* what is at its first two goes to the middle, and is enlarged by the third */
vec2 shifted(vec2 p) { return (p - moved.xy) * moved.z; }
vec4 placed(vec2 p) { return vec4(2.0 * (p / lens.z + lens.xy) / size - 1.0, 0, 1); }
`;

/**
 * Flat shapes drawn over a picture, in its units: triangles whose vertices are lists of numbers, given
 * anew whenever they change. The vertex shader ends with `gl_Position = placed(p)`; colours are
 * multiplied by their alpha already.
 */
export class Overlay {
  private readonly geometry = new BufferGeometry();
  private readonly material: RawShaderMaterial;
  private readonly scene = new Scene();
  private readonly camera = new Camera();
  private readonly view = {
    lens: { value: new Vector3() },
    size: { value: new Vector2() },
    pixel: { value: 1 },
    moved: { value: new Vector3(0, 0, 1) },
  };
  /** For things whose places are given in units of their own: what lies in the middle, and their unit in the picture. */
  get moved(): Vector3 {
    return this.view.moved.value;
  }

  constructor(
    vertexShader: string,
    fragmentShader: string,
    readonly uniforms: Record<string, IUniform> = {},
  ) {
    this.material = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: HEAD + vertexShader,
      fragmentShader,
      uniforms: { ...uniforms, ...this.view },
      side: DoubleSide,
      depthTest: false,
      depthWrite: false,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
    });
    const mesh = new Mesh(this.geometry, this.material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }

  /** The triangles, as indices of vertices, and for every attribute its size and all its numbers. */
  set(
    triangles: readonly number[],
    attributes: Record<string, readonly [number, readonly number[]]>,
  ): void {
    const { geometry } = this;
    const fits = Object.entries(attributes).every(
      ([name, [, list]]) => (geometry.getAttribute(name)?.array.length ?? -1) >= list.length,
    );
    if (!fits || !geometry.index || geometry.index.count < triangles.length) {
      // Larger buffers, with room to grow.
      geometry.dispose();
      const buffer = (array: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>, size: number) =>
        new BufferAttribute(array, size).setUsage(DynamicDrawUsage);
      geometry.setIndex(buffer(new Uint32Array(2 * triangles.length + 6), 1));
      for (const [name, [size, list]] of Object.entries(attributes))
        geometry.setAttribute(name, buffer(new Float32Array(2 * list.length + 4 * size), size));
    }
    const put = (a: BufferAttribute, list: readonly number[]) => {
      a.array.set(list);
      a.needsUpdate = true;
    };
    put(geometry.index!, triangles);
    for (const [name, [, list]] of Object.entries(attributes))
      put(geometry.getAttribute(name) as BufferAttribute, list);
    geometry.setDrawRange(0, triangles.length);
  }

  draw(renderer: WebGLRenderer, frame: Frame): void {
    if (!this.geometry.index || !this.geometry.drawRange.count) return;
    this.view.lens.value.copy(frame.lens);
    this.view.size.value.set(frame.width, frame.height);
    this.view.pixel.value = frame.lens.z;
    renderer.setRenderTarget(frame.target);
    renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
