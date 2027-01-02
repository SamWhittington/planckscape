import {
  AddEquation,
  BufferAttribute,
  CustomBlending,
  DataTexture,
  FloatType,
  GLSL3,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  RawShaderMaterial,
  RGBAFormat,
  type IUniform,
  type Scene,
} from 'three';
import { Spring } from '../../maths/spring';
import { band, dome, seat, sides, upright, type Carry } from './carry';
import { rim, type Region } from './curve';
import type { Drawn } from './film';
import filmShader from './film.glsl';
import filmVertex from './film.vert.glsl';
import threadShader from './thread.glsl';
import threadVertex from './thread.vert.glsl';

/** Threads in all, and into how many pieces each is cut. */
const THREADS = 260;
const PIECES = 160;
/** Corners in a row of the table of them. */
const WIDTH = 512;

/** Light that is added to what is behind it, in any order. */
const glow = (vertexShader: string, fragmentShader: string, uniforms: Record<string, IUniform>) =>
  new RawShaderMaterial({
    glslVersion: GLSL3,
    vertexShader,
    fragmentShader,
    uniforms,
    side: 2,
    depthTest: false,
    depthWrite: false,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
  });

/** One film of a layer: its corners begin at `from`, and those on the table, under its rims, at `foot`. */
interface Piece {
  film: Drawn;
  carry: Carry;
  /** Round each row, if it is a band. */
  round: number;
  from: number;
  foot: number;
  /** For each corner on the table: the region on whose rim it is, the angle there, and the corner above it. */
  feet: [region: number, angle: number, above: number][];
}

/**
 * Films that were found together, with their image in the table and their threads. They always end on the rims as these are
 * now, and glide from one answer to the next.
 */
export class Layer {
  /** How much of it is seen, and how much there should be. */
  seen = 0;
  goal = 0;
  private readonly strength = { value: 0 };
  private readonly light = { value: 0 };
  private readonly points = { value: new DataTexture() };
  private readonly films: Mesh<InstancedBufferGeometry, RawShaderMaterial>[];
  private readonly threads: Mesh<InstancedBufferGeometry, RawShaderMaterial>;
  private pieces: Piece[] = [];
  private spring = new Spring(0, 2e-5);
  /** Where each thread crosses: the three corners round the place, and its shares in them. */
  private crossings: { corners: number[]; shares: number[] }[] = [];
  /** |k| at each corner. */
  private bends = new Float32Array(0);
  private places = new Float32Array(0);
  private normals = new Float32Array(0);

  constructor(
    scene: Scene,
    clock: IUniform<number>,
    soap: Record<string, IUniform>,
    /** Into how many parts each side of a triangle is cut. */
    private readonly parts: number,
  ) {
    const { strength, points } = this;
    const mesh = (material: RawShaderMaterial) => {
      const m = new Mesh(new InstancedBufferGeometry(), material);
      m.frustumCulled = m.visible = false;
      scene.add(m);
      return m;
    };
    this.films = [-1, 1].map(
      (side) =>
      mesh(glow(filmVertex, filmShader, { side: { value: side }, strength, points, clock, ...soap })), // prettier-ignore
    );
    this.threads = mesh(
      glow(threadVertex, threadShader, {
        thick: { value: 0.0042 },
        pixel: { value: 0 },
        strength: this.light,
        clock,
      }),
    );
  }

  get empty(): boolean {
    return !this.pieces.length;
  }
  get moving(): boolean {
    return this.spring.moving;
  }
  /** How wide a pixel is at the distance 1. */
  set pixel(size: number) {
    this.threads.material.uniforms.pixel.value = size;
  }

  /** Films with corners of their own, as they were found for these regions. */
  lay(list: readonly Drawn[], regions: readonly Region[]): void {
    let count = list.reduce((n, f) => n + f.bend.length, 0);
    let from = 0;
    this.pieces = list.map((film) => {
      const n = film.bend.length;
      const ends = film.joins ? sides(film.places, regions) : [film.over];
      const feet = ends.flatMap((region, side) =>
        Array.from({ length: film.foot }, (_, k): [number, number, number] => {
          const above = (side ? n - film.foot : 0) + k;
          const [x, y] = [film.places[3 * above], film.places[3 * above + 1]];
          return [region, seat(regions[region], x, y)[0], from + above];
        }),
      );
      const piece = { film, feet, from, foot: count, round: film.joins ? film.foot : 0, carry: this.along(film, regions) }; // prettier-ignore
      count += feet.length;
      from += n;
      return piece;
    });
    const corners = this.pieces.flatMap(({ film, feet, from, foot }) => {
      const all = Array.from(film.index, (k) => k + from);
      for (let k = 0; k < feet.length; k++) {
        const next = k - (k % film.foot) + ((k + 1) % film.foot);
        all.push(foot + k, foot + next, feet[k][2], foot + next, feet[next][2], feet[k][2]);
      }
      return all;
    });
    this.places = new Float32Array(3 * count);
    this.normals = new Float32Array(3 * count);
    this.spring = new Spring(3 * from, 2e-5);
    this.bends = Float32Array.from(list.flatMap((film) => [...film.bend]));
    const height = Math.ceil(count / WIDTH);
    this.points.value.dispose();
    this.points.value = new DataTexture(new Float32Array(8 * WIDTH * height), WIDTH, 2 * height, RGBAFormat, FloatType); // prettier-ignore
    const g = patches(corners, this.parts);
    this.films[0].geometry.dispose();
    for (const f of this.films) f.geometry = g;
    this.threads.geometry.dispose();
    this.threads.geometry = lines();
    this.crossings = crossed(this.pieces);
  }

  /** The same corners for an answer that was found later: one goes on seeing what one saw, and it glides there. */
  glide(list: readonly Drawn[], regions: readonly Region[], now: readonly Region[]): void {
    const size = this.spring.off.length;
    const [before, after] = [new Float32Array(size), new Float32Array(size)];
    this.carry(now, before);
    this.pieces.forEach((p, i) => {
      p.film = { ...list[i], index: p.film.index };
      p.carry = this.along(list[i], regions);
      this.bends.set(list[i].bend, p.from);
      p.feet.forEach((f) => {
        const k = 3 * (f[2] - p.from);
        f[1] = seat(regions[f[0]], list[i].places[k], list[i].places[k + 1])[0];
      });
    });
    this.carry(now, after);
    this.spring.shift(before, after);
  }

  step(dt: number): void {
    this.spring.step(dt);
  }
  stop(): void {
    this.spring.stop();
    this.seen = this.goal;
  }

  /** Takes all corners to where they are seen for the regions as they are now. */
  pose(now: readonly Region[]): void {
    if (this.empty) return;
    const { places: X, normals: N, pieces, spring } = this;
    this.carry(now, X);
    for (let i = 0; i < spring.off.length; i++) X[i] += spring.off[i];
    for (const { film, from, round, feet, foot } of pieces) {
      const [a, b] = [3 * from, 3 * from + film.places.length];
      upright(X.subarray(a, b), film.index, round, N.subarray(a, b));
      feet.forEach(([region, angle, above], k) => {
        const { at, normal } = rim(now[region], angle);
        const to = 3 * (foot + k);
        X[to] = at[0];
        X[to + 1] = at[1];
        X[to + 2] = 0;
        const way = normal[0] * N[3 * above] + normal[1] * N[3 * above + 1] < 0 ? -1 : 1;
        N[to] = way * normal[0];
        N[to + 1] = way * normal[1];
        N[to + 2] = 0;
      });
    }
    const table = this.points.value;
    const data = table.image.data as Float32Array;
    for (const [list, start] of [
      [X, 0],
      [N, data.length / 2],
    ] as const)
      // prettier-ignore
      for (let i = 0, k = start; i < list.length; i += 3, k += 4) {
        data[k] = list[i];
        data[k + 1] = list[i + 1];
        data[k + 2] = list[i + 2];
      }
    table.needsUpdate = true;
    if (this.light.value > 0) this.string();
  }

  /** How bright the films and the threads are, if all of the layer is seen. */
  show(strength: number, light: number): void {
    const before = this.light.value;
    this.strength.value = strength * this.seen;
    this.light.value = light * this.seen;
    if (!before && this.light.value > 0 && !this.empty) this.string();
    for (const f of this.films) f.visible = this.strength.value > 0 && !this.empty;
    this.threads.visible = this.light.value > 0 && !this.empty;
  }

  dispose(): void {
    this.points.value.dispose();
    for (const m of [...this.films, this.threads]) {
      m.geometry.dispose();
      m.material.dispose();
    }
  }

  private along({ places, foot, joins, over }: Drawn, regions: readonly Region[]): Carry {
    return joins ? band(places, foot, regions) : dome(places, over, regions[over]);
  }
  private carry(now: readonly Region[], out: Float32Array): void {
    for (const p of this.pieces) p.carry(now, out, 3 * p.from);
  }

  /** The threads through their places on the films as these are seen. */
  private string(): void {
    const g = this.threads.geometry;
    const [root, way] = ['root', 'way'].map((name) => g.getAttribute(name) as BufferAttribute);
    const { places: X, normals: N } = this;
    this.crossings.forEach(({ corners, shares }, t) => {
      const mix = (from: Float32Array, k: number) =>
        corners.reduce((sum, c, i) => sum + shares[i] * from[3 * c + k], 0);
      const [a, b, c] = [mix(N, 0), mix(N, 1), mix(N, 2)];
      const long = Math.hypot(a, b, c);
      const bend = corners.reduce((sum, k, i) => sum + shares[i] * this.bends[k], 0);
      root.setXYZW(t, mix(X, 0), mix(X, 1), mix(X, 2), bend);
      way.setXYZW(t, a / long, b / long, c / long, (0.618034 * t) % 1);
    });
    root.needsUpdate = way.needsUpdate = true;
  }
}

/** A triangle cut into smaller ones, once for each three corners. */
function patches(corners: readonly number[], parts: number): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry();
  const [share, index]: number[][] = [[], []];
  const id = (i: number, j: number) => i * (parts + 1) - (i * (i - 1)) / 2 + j;
  for (let i = 0; i <= parts; i++)
    for (let j = 0; i + j <= parts; j++) {
      share.push((parts - i - j) / parts, i / parts, j / parts);
      if (i + j < parts) index.push(id(i, j), id(i + 1, j), id(i, j + 1));
      if (i + j + 1 < parts) index.push(id(i + 1, j), id(i + 1, j + 1), id(i, j + 1));
    }
  g.setAttribute('share', new BufferAttribute(Float32Array.from(share), 3));
  g.setIndex(index);
  g.setAttribute('corners', new InstancedBufferAttribute(Float32Array.from(corners), 3));
  g.instanceCount = corners.length / 3;
  return g;
}

/** Ribbons for the threads, whose places are still to come. */
function lines(): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry();
  const corner = new Float32Array(4 * (PIECES + 1));
  const index: number[] = [];
  for (let i = 0; i <= PIECES; i++) {
    const x = (2 * i) / PIECES - 1;
    corner.set([x, -1, x, 1], 4 * i);
    if (i < PIECES) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
  }
  g.setAttribute('corner', new BufferAttribute(corner, 2));
  g.setIndex(index);
  for (const name of ['root', 'way'])
    g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(4 * THREADS), 4));
  g.instanceCount = THREADS;
  return g;
}

/** Places that lie evenly on the films, as they measure area; near the table there would be too many. */
function crossed(pieces: readonly Piece[]): Layer['crossings'] {
  const sizes = pieces.map(({ film: { places, index } }) => {
    let sum = 0;
    return Float64Array.from({ length: index.length / 3 }, (_, f) => {
      const [i, j, k] = [3 * index[3 * f], 3 * index[3 * f + 1], 3 * index[3 * f + 2]];
      const [a, b] = [j, k].map((o) => [0, 1, 2].map((c) => places[o + c] - places[i + c]));
      const size = Math.hypot(
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
      );
      const z = (places[i + 2] + places[j + 2] + places[k + 2]) / 3;
      return (sum += z > 0.13 ? size / z ** 2 : 0);
    });
  });
  const all = sizes.reduce((sum, x) => sum + x.at(-1)!, 0);
  return Array.from({ length: pieces.length ? THREADS : 0 }, (_, t) => {
    let goal = ((t + 0.5) / THREADS) * all;
    let which = 0;
    while (which < pieces.length - 1 && goal > sizes[which].at(-1)!) goal -= sizes[which++].at(-1)!;
    const { film, from } = pieces[which];
    const sums = sizes[which];
    let [low, high] = [0, sums.length - 1];
    while (low < high) {
      const m = (low + high) >> 1;
      if (sums[m] < goal) low = m + 1;
      else high = m;
    }
    // A place by chance within the triangle, the same for the same thread.
    let [u, v] = [(0.7548776662 * (t + 1)) % 1, (0.5698402909 * (t + 1)) % 1];
    if (u + v > 1) [u, v] = [1 - u, 1 - v];
    const shares = [1 - u - v, u, v];
    return { corners: [0, 1, 2].map((c) => from + film.index[3 * low + c]), shares };
  });
}
