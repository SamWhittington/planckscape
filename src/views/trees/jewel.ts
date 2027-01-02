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
import { NONE, type Piece } from './smith';
import type { Rod } from './wires';
import type { Seen } from './slide';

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
  /** The middles of the squares as they are seen. */
  private middles = new Float64Array();
  /** What the shader is to know of each square beside its corner and its size. */
  private paints = new Float32Array();
  /** The steps from the pearl by which they are painted. */
  private of: Int32Array | null = null;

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
    const square = { corner: 4, paint: 4 };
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
  squares(s: Seen, m: Lorentz): void {
    const { edges: n, sizes, up, round } = s;
    if (this.of !== s.distance) {
      this.of = s.distance;
      // Few places lie much nearer to the pearl or further away than most.
      const steps = Int32Array.from(s.distance).sort();
      const [near, far] = [0.02, 0.98].map((q) => steps[Math.floor(q * s.vertices)]);
      this.paints = new Float32Array(3 * n);
      for (let e = 0; e < n; e++) {
        const part =
          (Math.min(s.distance[s.from[e]], s.distance[s.to[e]]) - near) / (far - near || 1);
        this.paints[3 * e] = (s.closed[e] + 1) / (2 * n);
        this.paints[3 * e + 1] = Math.min(1, Math.max(0, part));
        this.paints[3 * e + 2] = (e * 0.6180339887498949) % 1;
      }
    }
    const all = times(m, s.map);
    if (this.middles.length !== 3 * n) this.middles = new Float64Array(3 * n);
    const middle = move(m, s.places, this.middles);
    const poles = move(all, [0, 0, -1, 0, 0, 1], new Float64Array(6));
    this.uniforms.low.value.set(poles[0], poles[1], poles[2]);
    this.uniforms.high.value.set(poles[3], poles[4], poles[5]);
    const span = Math.hypot(poles[3] - poles[0], poles[4] - poles[1], poles[5] - poles[2]);
    // What a square is to be seen at, in pixels of the usual screen, before it is drawn.
    const least = 0.12 * this.eye.wide * this.eye.distance * (2 / Math.max(300, Math.min(this.stage.width, this.stage.height))); // prettier-ignore
    const { place } = this.eye;
    const [big, huge]: number[][] = [[], []];
    const { paints } = this;
    /** Where the cylinder is at a place, as it is seen: in 64 bits, for a crowd of squares may be much enlarged. */
    const corner = [0, 0, 0];
    const at = (x: number, angle: number) => {
      const s = Math.exp(x);
      const c = 2 / (s + 1 / s);
      const [p, q, r] = [c * Math.cos(angle), c * Math.sin(angle), ((s - 1 / s) * c) / 2];
      const t = 1 / (all[0] + all[1] * p + all[2] * q + all[3] * r);
      corner[0] = (all[4] + all[5] * p + all[6] * q + all[7] * r) * t;
      corner[1] = (all[8] + all[9] * p + all[10] * q + all[11] * r) * t;
      corner[2] = (all[12] + all[13] * p + all[14] * q + all[15] * r) * t;
    };
    const put = ([corners, paint]: Float32Array[], k: number, e: number, piece?: Piece) => {
      const { size, tall } = piece ?? { size: sizes[e], tall: 1 };
      at((piece?.up ?? up[e]) - (size * tall) / 2, (piece?.round ?? round[e]) - size / 2);
      corners[4 * k] = corner[0];
      corners[4 * k + 1] = corner[1];
      corners[4 * k + 2] = corner[2];
      corners[4 * k + 3] = tall;
      paint[4 * k] = size;
      for (let j = 0; j < 3; j++) paint[4 * k + 1 + j] = paints[3 * e + j];
    };
    // The place on the cylinder that is seen in the middle of the picture: its square may fill all of it.
    const [x, y, z] = move(inverse(all), this.eye.ahead.clone().negate().toArray(), [0, 0, 0]);
    const [high, angle] = [Math.atanh(z), Math.atan2(y, x)];
    /** How long a step on the cylinder is, seen at a place of the ball. */
    const scale = (a: ArrayLike<number>, i: number) =>
      (Math.sqrt((a[i] - poles[0]) ** 2 + (a[i + 1] - poles[1]) ** 2 + (a[i + 2] - poles[2]) ** 2) *
        Math.sqrt((a[i] - poles[3]) ** 2 + (a[i + 1] - poles[4]) ** 2 + (a[i + 2] - poles[5]) ** 2)) / span; // prettier-ignore
    this.small.fill(n, (arrays) => {
      let k = 0;
      for (let e = 0, i = 0; e < n; e++, i += 3) {
        const size = sizes[e];
        // An edge without current has no square.
        if (!(size > NONE)) continue;
        let wide = size * scale(middle, i);
        if (size > 0.1) {
          // Of a large one the corners may be seen much larger than the middle.
          for (const end of [-0.5, 0.5]) {
            at(up[e] + end * size, round[e] + end * size);
            const far = Math.hypot(corner[0] - middle[i], corner[1] - middle[i + 1], corner[2] - middle[i + 2]); // prettier-ignore
            wide = Math.max(wide, size * scale(corner, 0), far);
          }
          const around = Math.abs(round[e] - angle) % (2 * Math.PI);
          const ahead = Math.abs(up[e] - high) < size / 2 && Math.min(around, 2 * Math.PI - around) < size / 2; // prettier-ignore
          if (wide > HUGE || ahead) {
            huge.push(e);
            continue;
          }
        }
        if (wide > LARGE || (size > 0.3 && wide > least)) big.push(e);
        else if (wide > least && middle[i] * place.x + middle[i + 1] * place.y + middle[i + 2] * place.z > 1 - 3 * wide * this.eye.distance) put(arrays, k++, e); // prettier-ignore
      }
      return k;
    });
    this.large.fill(big.length, (arrays) => {
      big.forEach((e, k) => put(arrays, k, e));
      return big.length;
    });
    // The two parts of a wire that is touched go all the way round its pole.
    const whole = [...huge.map((e) => ({ e, piece: undefined })), ...s.pieces.map((piece) => ({ e: piece.edge, piece }))]; // prettier-ignore
    this.whole.fill(whole.length, (arrays) => {
      whole.forEach(({ e, piece }, k) => put(arrays, k, e, piece));
      return whole.length;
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
