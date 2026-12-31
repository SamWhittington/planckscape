import { DataTexture, FloatType, NearestFilter, RGBAFormat } from 'three';

/** A table of vectors for a shader, read with texelFetch: `rows` of at most four numbers each. */
export function floats(rows: readonly (readonly number[])[], width = rows.length): DataTexture {
  const height = Math.max(1, Math.ceil(rows.length / width));
  const data = new Float32Array(4 * Math.max(1, width) * height);
  rows.forEach((row, i) => data.set(row, 4 * i));
  const t = new DataTexture(data, Math.max(1, width), height, RGBAFormat, FloatType);
  t.minFilter = t.magFilter = NearestFilter;
  t.needsUpdate = true;
  return t;
}
