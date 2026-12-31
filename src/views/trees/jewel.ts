import {
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  DoubleSide,
  DynamicDrawUsage,
  GLSL3,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  NoBlending,
  RawShaderMaterial,
  Scene,
  Vector3,
  type IUniform,
} from 'three';
import type { Eye } from '../../gpu/eye';
import { Pass } from '../../gpu/pass';
import type { Frame, Stage } from '../../gpu/stage';
import { inverse, move, times, type Lorentz } from '../../maths/lorentz';
import ground from './ground.glsl';
import tile from './tile.glsl';
import tileVertex from './tile.vert.glsl';
import wire from './wire.glsl';
import wireVertex from './wire.vert.glsl';
import { placed } from './smith';
import type { Rod } from './wires';
import type { Sphere } from './worker';

/** Sheets of n × n pieces, drawn once for every row of numbers. */
class Sheets {
  readonly mesh: Mesh<InstancedBufferGeometry, RawShaderMaterial>;
  private room = 0;

  constructor(
    pieces: number,
    /** The names of the numbers in a row, and how many of them there are. */
    private readonly names: Record<string, number>,
    material: RawShaderMaterial,
  ) {
    const g = new InstancedBufferGeometry();
    const [grid, index]: number[][] = [[], []];
    for (let i = 0; i <= pieces; i++)
      for (let j = 0; j <= pieces; j++) {
        grid.push(i / pieces, j / pieces);
        const k = i * (pieces + 1) + j;
        if (i < pieces && j < pieces)
          index.push(k, k + 1, k + pieces + 2, k, k + pieces + 2, k + pieces + 1);
      }
    g.setAttribute('grid', new BufferAttribute(Float32Array.from(grid), 2));
    g.setIndex(index);
    this.mesh = new Mesh(g, material);
    this.mesh.frustumCulled = false;
  }

  /** `write` fills the arrays, one for each name, and returns the number of rows; at most `most`. */
  fill(most: number, write: (arrays: Float32Array[]) => number): void {
    const { geometry } = this.mesh;
    if (most > this.room || !this.room) {
      this.room = Math.ceil(1.3 * most) + 4;
      geometry.dispose();
      for (const [name, size] of Object.entries(this.names))
        geometry.setAttribute(
          name,
          new InstancedBufferAttribute(new Float32Array(this.room * size), size).setUsage(DynamicDrawUsage), // prettier-ignore
        );
    }
    const list = Object.keys(this.names).map((n) => geometry.getAttribute(n) as BufferAttribute);
    geometry.instanceCount = write(list.map((a) => a.array as Float32Array));
    for (const a of list) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, geometry.instanceCount * a.itemSize);
      a.needsUpdate = true;
    }
  }

  dispose(): void {
    (this.mesh.geometry as BufferGeometry).dispose();
    this.mesh.material.dispose();
  }
}

/** The sizes of a square (as its widest distances) from which it is drawn as a bent sheet, or by every pixel of the picture. */
const LARGE = 0.12;
const HUGE = 0.8;

/** The ball of enamel, its wires and beads. */
export class Jewel {
  readonly uniforms: Record<string, IUniform>;
  private readonly ground: Pass;
  private readonly small: Sheets;
  private readonly large: Sheets;
  private readonly whole: Sheets;
  private readonly shadows: Sheets;
  private readonly rods: Sheets;
  private readonly scene = new Scene();
  /** The lower corners of the squares, their middles and their upper corners; and as they are seen. */
  private points: Float64Array[] = [];
  private seen: Float32Array[] = [];
  /** The edges that have a square, and what the shader is to know of each beside its corner. */
  private edges = new Int32Array();
  private paints = new Float32Array();
  private of: Sphere | null = null;

  constructor(
    private readonly stage: Stage,
    private readonly eye: Eye,
  ) {
    this.uniforms = {
      lens: { value: new Vector3() },
      ...eye.uniforms,
      low: { value: new Vector3() },
      high: { value: new Vector3() },
      pixel: { value: 0 },
      sewn: { value: 1 },
      far: { value: false },
    };
    const material = (
      vertexShader: string,
      fragmentShader: string,
      more: Record<string, IUniform>,
      shadow = false,
    ) =>
      new RawShaderMaterial({
        ...{ glslVersion: GLSL3, vertexShader, fragmentShader, side: DoubleSide },
        uniforms: { ...this.uniforms, ...more },
        blending: shadow ? CustomBlending : NoBlending,
        depthTest: !shadow,
        depthWrite: !shadow,
      });
    this.ground = new Pass(ground, this.uniforms);
    const square = { corner: 3, paint: 4 };
    this.small = new Sheets(1, square, material(tileVertex, tile, { pieces: { value: 1 } }));
    this.large = new Sheets(24, square, material(tileVertex, tile, { pieces: { value: 24 } }));
    this.whole = new Sheets(1, square, material(tileVertex, tile, { pieces: { value: 0 } }));
    const rod = { a: 4, b: 4, stuff: 1 };
    this.shadows = new Sheets(1, rod, material(wireVertex, wire, { shadow: { value: 1 } }, true));
    this.rods = new Sheets(1, rod, material(wireVertex, wire, { shadow: { value: 0 } }));
    [this.small, this.large, this.whole, this.shadows, this.rods].forEach(({ mesh }, i) => {
      mesh.renderOrder = i;
      this.scene.add(mesh);
    });
    // The wires lie on the squares, wherever the sheets of these are.
    this.rods.mesh.onBeforeRender = () => stage.renderer.clearDepth();
  }

  /** The squares of a sphere, as it is seen after a conformal map. */
  squares(s: Sphere, m: Lorentz): void {
    const thirds = [-0.5, 0, 0.5];
    if (this.of !== s) {
      this.of = s;
      // An edge without current has no square.
      this.edges = Int32Array.from({ length: s.edges }, (_, e) => e).filter(
        (e) => s.sizes[e] > 1e-9,
      );
      const n = this.edges.length;
      this.seen = thirds.map(() => new Float32Array(3 * n));
      this.points = thirds.map((t) => {
        const list = new Float64Array(3 * n);
        this.edges.forEach((e, i) => list.set(placed(s.up[e] + t * s.sizes[e], s.round[e] + t * s.sizes[e]), 3 * i)); // prettier-ignore
        return list;
      });
      // Few places lie much nearer to the pearl or further away than most.
      const steps = Int32Array.from(s.distance).sort();
      const [near, far] = [0.02, 0.98].map((q) => steps[Math.floor(q * s.vertices)]);
      this.paints = new Float32Array(4 * n);
      this.edges.forEach((e, i) => {
        const part =
          (Math.min(s.distance[s.from[e]], s.distance[s.to[e]]) - near) / (far - near || 1);
        const when = (s.closed[e] + 1) / (2 * s.edges);
        this.paints.set([s.sizes[e], when, Math.min(1, Math.max(0, part)), (e * 0.6180339887498949) % 1], 4 * i); // prettier-ignore
      });
    }
    const all = times(m, s.map);
    const [c, middle, end] = this.points.map((p, i) => move(all, p, this.seen[i]));
    const poles = move(all, [0, 0, -1, 0, 0, 1], new Float64Array(6));
    this.uniforms.low.value.set(poles[0], poles[1], poles[2]);
    this.uniforms.high.value.set(poles[3], poles[4], poles[5]);
    const span = Math.hypot(poles[3] - poles[0], poles[4] - poles[1], poles[5] - poles[2]);
    // What a square is to be seen at, in pixels of the usual screen, before it is drawn.
    const least = 0.12 * this.eye.wide * this.eye.distance * (2 / Math.max(300, Math.min(this.stage.width, this.stage.height))); // prettier-ignore
    const { place } = this.eye;
    const [big, huge]: number[][] = [[], []];
    const { edges, paints } = this;
    const n = edges.length;
    const put = ([corner, paint]: Float32Array[], k: number, at: number) => {
      for (let j = 0; j < 3; j++) corner[3 * k + j] = c[3 * at + j];
      for (let j = 0; j < 4; j++) paint[4 * k + j] = paints[4 * at + j];
    };
    const apart = (a: ArrayLike<number>, i: number, b: ArrayLike<number>, j: number) =>
      Math.sqrt((a[i] - b[j]) ** 2 + (a[i + 1] - b[j + 1]) ** 2 + (a[i + 2] - b[j + 2]) ** 2);
    // The place on the cylinder that is seen in the middle of the picture: its square may fill all of it.
    const [x, y, z] = move(inverse(all), this.eye.ahead.clone().negate().toArray(), [0, 0, 0]);
    const [up, round] = [Math.atanh(z), Math.atan2(y, x)];
    /** How long a side is, seen from one of its points. */
    const side = (at: Float32Array, i: number) =>
      (apart(at, i, poles, 0) * apart(at, i, poles, 3)) / span;
    this.small.fill(n, (arrays) => {
      let k = 0;
      for (let at = 0, i = 0; at < n; at++, i += 3) {
        const e = edges[at];
        const size = s.sizes[e];
        const wide = Math.max(
          size * Math.max(side(c, i), side(middle, i), side(end, i)),
          apart(c, i, middle, i),
          apart(end, i, middle, i),
        );
        const around = Math.abs(s.round[e] - round) % (2 * Math.PI);
        const ahead = Math.abs(s.up[e] - up) < size / 2 && Math.min(around, 2 * Math.PI - around) < size / 2; // prettier-ignore
        if (wide > HUGE || ahead) huge.push(at);
        else if (wide > LARGE || (size > 0.3 && wide > least)) big.push(at);
        else if (wide > least && c[i] * place.x + c[i + 1] * place.y + c[i + 2] * place.z > 1 - 3 * wide * this.eye.distance) put(arrays, k++, at); // prettier-ignore
      }
      return k;
    });
    for (const [sheets, list] of [
      [this.large, big],
      [this.whole, huge],
    ] as const)
      // prettier-ignore
      sheets.fill(list.length, (arrays) => {
        list.forEach((at, k) => put(arrays, k, at));
        return list.length;
      });
  }

  wires(rods: readonly Rod[]): void {
    for (const sheets of [this.shadows, this.rods])
      sheets.fill(rods.length, ([a, b, stuff]) => {
        rods.forEach((r, k) => {
          a.set(r[0], 4 * k);
          b.set(r[1], 4 * k);
          stuff[k] = r[2];
        });
        return rods.length;
      });
  }

  draw(frame: Frame): void {
    const { renderer } = this.stage;
    this.uniforms.lens.value.copy(frame.lens);
    this.uniforms.pixel.value = frame.lens.z * this.eye.wide * this.eye.distance;
    this.ground.draw(renderer, frame.target);
    renderer.render(this.scene, this.eye.camera(frame));
  }

  dispose(): void {
    for (const x of [this.ground, this.small, this.large, this.whole, this.shadows, this.rods])
      x.dispose();
  }
}
