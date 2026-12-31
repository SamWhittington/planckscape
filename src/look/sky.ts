import {
  DataTexture,
  FloatType,
  LinearFilter,
  Matrix3,
  NearestFilter,
  RepeatWrapping,
  RGBAFormat,
  Texture,
  Vector3,
} from 'three';
import { planckTable } from './planck';
import glowUrl from './sky/glow.webp';
import starsUrl from './sky/stars.bin?url';
import type { Stage } from '../gpu/stage';

const CELLS = 96;
/** Stars differ in light by a factor of 1500; on the screen by its square root and a bit. */
const SOFTEN = 0.62;

const table = (data: Float32Array<ArrayBuffer>, width: number, height: number) => {
  const t = new DataTexture(data, width, height, RGBAFormat, FloatType);
  t.minFilter = t.magFilter = NearestFilter;
  t.needsUpdate = true;
  return t;
};

/** Temperature of a star from its colour B - V (Ballesteros 2012). */
export const temperature = (bv: number): number =>
  4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));

/** The stars of sky/stars.bin, sorted into the cells of an octahedral map: see sky.glsl. */
export function starTables(file: ArrayBuffer): {
  cells: Float32Array<ArrayBuffer>;
  list: Float32Array<ArrayBuffer>;
} {
  const view = new DataView(file);
  const n = file.byteLength / 6;
  const stars = Array.from({ length: n }, (_, i) => {
    const o = [0, 2].map((k) => view.getInt16(6 * i + k, true) / 32767);
    const z = 1 - Math.abs(o[0]) - Math.abs(o[1]);
    const folded =
      z >= 0
        ? o
        : [
            (1 - Math.abs(o[1])) * Math.sign(o[0] || 1),
            (1 - Math.abs(o[0])) * Math.sign(o[1] || 1),
          ];
    const m = Math.hypot(folded[0], folded[1], z);
    const magnitude = view.getUint8(6 * i + 4) / 25 - 1.5;
    const T = Math.round(temperature(view.getUint8(6 * i + 5) / 100 - 0.4));
    const flux = Math.min(0.999, 10 ** (-0.4 * SOFTEN * (magnitude + 1.5)));
    const cell = o.map((x) => Math.min(CELLS - 1, Math.floor(((x + 1) / 2) * CELLS)));
    return {
      cell: cell[0] + CELLS * cell[1],
      texel: [folded[0] / m, folded[1] / m, z / m, T + flux],
    };
  }).sort((p, q) => p.cell - q.cell);
  const list = new Float32Array(4 * 128 * Math.ceil(n / 128));
  const cells = new Float32Array(4 * CELLS * CELLS);
  stars.forEach((s, i) => {
    list.set(s.texel, 4 * i);
    if (!cells[4 * s.cell + 1]++) cells[4 * s.cell] = i;
  });
  return { cells, list };
}

/** The textures of sky.glsl. They fill when the files arrive, for which the stage waits. */
export function skyUniforms(stage: Stage) {
  const glow = new Texture();
  glow.minFilter = glow.magFilter = LinearFilter;
  glow.wrapS = RepeatWrapping;
  glow.generateMipmaps = false;
  const uniforms = {
    planck: { value: planckTable() },
    glowMap: { value: glow },
    starCells: { value: table(new Float32Array(4 * CELLS * CELLS), CELLS, CELLS) },
    starList: { value: table(new Float32Array(4 * 128), 128, 1) },
  };
  const image = new Image();
  image.src = glowUrl;
  const milkyWay = image.decode().then(() => {
    glow.image = image;
    glow.needsUpdate = true;
  });
  const stars = fetch(starsUrl)
    .then((r) => r.arrayBuffer())
    .then((file) => {
      const { cells, list } = starTables(file);
      uniforms.starCells.value.dispose();
      uniforms.starList.value.dispose();
      uniforms.starCells.value = table(cells, CELLS, CELLS);
      uniforms.starList.value = table(list, 128, list.length / 512);
    });
  void stage.wait(Promise.allSettled([milkyWay, stars]));
  return uniforms;
}

/** From the axes of a picture to those of the galaxy, whose centre and north pole lie in these directions of the picture. */
export function heaven(centre: readonly number[], pole: readonly number[]): Matrix3 {
  const c = new Vector3(...centre).normalize();
  const north = new Vector3(...pole).projectOnPlane(c).normalize();
  const east = new Vector3().crossVectors(north, c);
  return new Matrix3().set(...c.toArray(), ...east.toArray(), ...north.toArray());
}
