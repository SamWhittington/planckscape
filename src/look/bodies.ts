import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  DepthTexture,
  DoubleSide,
  FloatType,
  GLSL3,
  Matrix4,
  Mesh,
  NearestFilter,
  NoBlending,
  OrthographicCamera,
  RawShaderMaterial,
  RGBAFormat,
  Scene,
  UnsignedIntType,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type IUniform,
  type TextureDataType,
  type WebGLRenderer,
} from 'three';
import type { Eye } from '../gpu/eye';
import { Pass } from '../gpu/pass';
import type { Frame, Stage } from '../gpu/stage';
import backdrop from './backdrop.glsl';
import bodyFragment from './body.glsl';
import bodyVertex from './body.vert.glsl';
import domeShader from './dome.glsl';
import { ALL, LITTLE, SKETCH, type Ray } from './lamps';

/** Triangles with a normal at each vertex; three numbers each. Counterclockwise seen from outside. */
export interface Shape {
  places: Float32Array;
  normals: Float32Array;
  index: Uint32Array;
  /** A colour for each vertex, by which that of the paint is multiplied. */
  tints?: Float32Array;
  /** Four numbers for each vertex, for a paint of its own: `more` in its GLSL. */
  extra?: Float32Array;
}

/** What a body is made of. Colours are linear. */
export interface Paint {
  front: readonly [number, number, number];
  /** Its inner side; without it as outside. */
  back?: readonly [number, number, number];
  metal?: number;
  rough?: number;
  /** A layer of clear glaze, as on enamel. */
  coat?: number;
  /** Light of its own, as a share of its colour. */
  glow?: number;
  /** The body of `void paint(inout Surface s, inout vec3 n, bool outside)`, and its uniforms. */
  glsl?: string;
  uniforms?: Record<string, IUniform>;
  /** Declarations before it. */
  head?: string;
}

export const GOLD: Paint = { front: [1, 0.71, 0.29], metal: 1, rough: 0.22 };
export const ENAMEL: Paint = {
  front: [0.012, 0.12, 0.2],
  back: [0.62, 0.5, 0.36],
  rough: 0.45,
  coat: 1,
};
export const PORCELAIN: Paint = { front: [0.72, 0.7, 0.66], rough: 0.4, coat: 1 };
/** What is black because no light comes back from it. */
export const BLACK_GLASS: Paint = {
  front: [0.004, 0.005, 0.007],
  back: [0.02, 0.022, 0.03],
  rough: 0.3,
  coat: 1,
};

const WIDTH = 1024;
/** Size of the picture in which each direction sees the bodies. */
const SHADOW = 1024;
/** Directions gathered for each picture of a body at rest, and in all. */
const RESTING = 48;
const ENOUGH = 640;
/** In all where no card draws: a mean of fewer is a little less smooth. */
const SOFT = 192;

/** One body: a mesh with its paint and the light on it. */
export class Body {
  readonly mesh: Mesh<BufferGeometry, RawShaderMaterial>;
  places = new DataTexture();
  normals = new DataTexture();
  light = new WebGLRenderTarget(1, 1);

  constructor(
    shape: Shape,
    readonly paint: Paint,
    private readonly blends: TextureDataType,
    private readonly changed: () => void,
  ) {
    const { front, back = front, metal = 0, rough = 0.4, coat = 0, glow = 0 } = paint;
    const material = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: bodyVertex,
      fragmentShader: bodyFragment
        .replace('PAINT_HEAD', paint.head ?? '')
        .replace('PAINT_BODY', paint.glsl ?? ''),
      uniforms: {
        dome: { value: null },
        paintFront: { value: new Vector3(...front) },
        paintBack: { value: new Vector3(...back) },
        paintKind: { value: new Vector4(metal, rough, coat, glow) },
        ...paint.uniforms,
      },
      side: DoubleSide,
      blending: NoBlending,
    });
    this.mesh = new Mesh(new BufferGeometry(), material);
    this.mesh.frustumCulled = false;
    this.shape = shape;
  }

  get visible(): boolean {
    return this.mesh.visible;
  }
  set visible(on: boolean) {
    if (on === this.mesh.visible) return;
    this.mesh.visible = on;
    this.changed();
  }

  /** A new form for the same body. */
  set shape({ places, normals, index, tints, extra }: Shape) {
    const n = places.length / 3;
    const old = this.mesh.geometry;
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(places, 3));
    g.setAttribute('normal', new BufferAttribute(normals, 3));
    g.setAttribute('tint', new BufferAttribute(tints ?? new Float32Array(3 * n).fill(1), 3));
    g.setAttribute('extra', new BufferAttribute(extra ?? new Float32Array(4 * n), 4));
    g.setIndex(new BufferAttribute(index, 1));
    this.mesh.geometry = g;
    old.dispose();
    const height = Math.max(1, Math.ceil(n / WIDTH));
    this.places.dispose();
    this.normals.dispose();
    this.places = table(places, height);
    this.normals = table(normals, height);
    if (this.light.height !== 2 * height || this.light.width !== WIDTH) {
      this.light.dispose();
      this.light = new WebGLRenderTarget(WIDTH, 2 * height, {
        // In 16 bits a mean of hundreds of small shares rounds down, by 8 %.
        type: this.blends,
        depthBuffer: false,
        minFilter: NearestFilter,
        magFilter: NearestFilter,
      });
    }
    this.mesh.material.uniforms.dome.value = this.light.texture;
    this.changed();
  }

  /** The same triangles, each corner at another place. */
  move(places: Float32Array, normals: Float32Array): void {
    const g = this.mesh.geometry;
    for (const [name, list, old] of [
      ['position', places, this.places],
      ['normal', normals, this.normals],
    ] as const) {
      const a = g.getAttribute(name) as BufferAttribute;
      // Not written into the old one, which is the caller's.
      a.array = list;
      a.needsUpdate = true;
      fill(old.image.data as Float32Array, list);
      old.needsUpdate = true;
    }
    g.boundingBox = null;
    this.changed();
  }

  /** Other colours for its corners: the light on them stays. */
  set tints(list: Float32Array) {
    const a = this.mesh.geometry.getAttribute('tint') as BufferAttribute;
    a.array = list;
    a.needsUpdate = true;
  }

  dispose(): void {
    for (const x of [this.mesh.geometry, this.mesh.material, this.places, this.normals, this.light])
      x.dispose();
  }
}

const fill = (four: Float32Array, data: Float32Array) => {
  for (let i = 0, k = 0; i < data.length; i += 3, k += 4) {
    four[k] = data[i];
    four[k + 1] = data[i + 1];
    four[k + 2] = data[i + 2];
  }
  return four;
};
const table = (data: Float32Array, height: number) => {
  const four = fill(new Float32Array(4 * WIDTH * height), data);
  const t = new DataTexture(four, WIDTH, height, RGBAFormat, FloatType);
  t.needsUpdate = true;
  return t;
};

/**
 * Lit bodies. The light that falls on each vertex is gathered by the card from hundreds of
 * directions of the room, with the shadows that the bodies throw on one another. It does not depend
 * on the eye, so turning costs nothing; while the picture rests or turns it becomes ever smoother.
 */
export class Bodies {
  private readonly scene = new Scene();
  private readonly list = new Set<Body>();
  private readonly dome: Pass;
  private readonly night: Pass;
  private readonly shadow: WebGLRenderTarget;
  private readonly depth: RawShaderMaterial;
  private readonly lamp = new OrthographicCamera(-1, 1, 1, -1, 0, 2);
  private readonly all: number;
  private gathered = 0;
  /** Whether a body that has changed has the light by which it is seen while it moves. */
  private sketched = false;

  constructor(
    private readonly stage: Stage,
    private readonly eye: Eye,
  ) {
    this.all = stage.software ? SOFT : ENOUGH;
    this.shadow = new WebGLRenderTarget(SHADOW, SHADOW, {
      depthTexture: new DepthTexture(SHADOW, SHADOW, UnsignedIntType),
    });
    this.depth = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader:
        'in vec3 position; uniform mat4 projectionMatrix, viewMatrix; void main() { gl_Position = projectionMatrix * viewMatrix * vec4(position, 1); }',
      fragmentShader: 'precision highp float; out vec4 none; void main() { none = vec4(1); }',
      side: DoubleSide,
    });
    this.dome = new Pass(
      domeShader,
      {
        places: { value: null },
        normals: { value: null },
        depths: { value: this.shadow.depthTexture },
        toLamp: { value: new Matrix4() },
        lamp: { value: new Vector3() },
        skin: { value: 0 },
        whose: { value: ALL },
        much: { value: new Vector2() },
      },
      true,
    );
    this.night = new Pass(backdrop, { lens: { value: new Vector3() } });
  }

  add(shape: Shape, paint: Paint): Body {
    const body = new Body(shape, paint, this.stage.blends, this.relight);
    this.list.add(body);
    this.scene.add(body.mesh);
    return body;
  }

  remove(body: Body): void {
    this.list.delete(body);
    this.scene.remove(body.mesh);
    body.dispose();
    this.relight();
  }

  draw(frame: Frame): void {
    const { renderer } = this.stage;
    const { resting } = this.stage;
    if (resting) this.gather(renderer, RESTING);
    else if (!this.gathered && !this.sketched) this.sketch(renderer);
    this.night.uniforms.lens.value.copy(frame.lens);
    this.night.draw(renderer, frame.target);
    renderer.setRenderTarget(frame.target);
    renderer.render(this.scene, this.eye.camera(frame));
  }

  dispose(): void {
    for (const body of this.list) body.dispose();
    this.shadow.depthTexture!.dispose();
    for (const x of [this.shadow, this.depth, this.dome, this.night]) x.dispose();
  }

  private readonly relight = (): void => {
    this.gathered = 0;
    this.sketched = false;
    this.stage.invalidate();
  };

  /** Light from `n` more directions, spread evenly over the sphere however many there have been. */
  private gather(renderer: WebGLRenderer, n: number): void {
    if (this.gathered >= this.all) return;
    const rays = Array.from({ length: n }, (_, i): Ray => {
      // Roberts' sequence on the sphere.
      const k = this.gathered + i;
      const [a, b] = [(k * 0.7548776662466927) % 1, (k * 0.5698402909980532) % 1];
      const z = 1 - 2 * a;
      const r = Math.sqrt(1 - z * z);
      const at = [r * Math.cos(2 * Math.PI * b), r * Math.sin(2 * Math.PI * b), z];
      return { at, whose: ALL, much: 4 * Math.PI, open: 4 };
    });
    if (this.cast(renderer, rays, this.gathered)) this.gathered += n;
    this.stage.unlit = this.gathered < this.all;
  }

  /** The light of a body that moves: always from the same few directions, so that it does not flicker. */
  private sketch(renderer: WebGLRenderer): void {
    this.sketched = this.cast(renderer, this.stage.software ? LITTLE : SKETCH, 0);
  }

  /** Adds the light from some directions to the mean of those before; false if there is nothing to light. */
  private cast(renderer: WebGLRenderer, rays: readonly Ray[], before: number): boolean {
    const visible = [...this.list].filter((b) => b.visible);
    if (!visible.length) return false;
    const { middle, size } = this.reach(visible);
    const u = this.dome.uniforms;
    u.skin.value = size * 0.004;
    rays.forEach(({ at, whose, much, open }, i) => {
      const d = u.lamp.value.fromArray(at);
      u.whose.value = whose;
      u.much.value.set(much, open);
      const lamp = this.lamp;
      lamp.position.copy(middle).addScaledVector(d, size);
      lamp.up.set(0, Math.abs(d.z) > 0.9 ? 1 : 0, Math.abs(d.z) > 0.9 ? 0 : 1);
      lamp.lookAt(middle);
      lamp.right = lamp.top = size;
      lamp.left = lamp.bottom = -size;
      lamp.far = 2 * size;
      lamp.updateProjectionMatrix();
      lamp.updateMatrixWorld();
      u.toLamp.value.multiplyMatrices(lamp.projectionMatrix, lamp.matrixWorldInverse);
      this.scene.overrideMaterial = this.depth;
      renderer.setRenderTarget(this.shadow);
      renderer.clear();
      renderer.render(this.scene, lamp);
      this.scene.overrideMaterial = null;
      this.dome.weight = 1 / (before + i + 1);
      for (const body of visible) {
        u.places.value = body.places;
        u.normals.value = body.normals;
        this.dome.draw(renderer, body.light);
      }
    });
    return true;
  }

  /** A ball that holds all bodies. */
  private reach(bodies: Body[]): { middle: Vector3; size: number } {
    const [lo, hi] = [
      new Vector3(1, 1, 1).multiplyScalar(1e30),
      new Vector3(-1, -1, -1).multiplyScalar(1e30),
    ];
    for (const { mesh } of bodies) {
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      lo.min(mesh.geometry.boundingBox!.min);
      hi.max(mesh.geometry.boundingBox!.max);
    }
    const middle = lo.clone().add(hi).multiplyScalar(0.5);
    return { middle, size: Math.max(1e-6, hi.distanceTo(lo) / 2) };
  }
}
