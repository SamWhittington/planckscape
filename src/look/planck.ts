import { DataTexture, FloatType, NearestFilter, RGBAFormat } from 'three';

/** Least and greatest temperature of the table (K). */
const COLD = 400;
const HOT = 60_000;
const SIZE = 512;

/**
 * The light of a black body at T kelvin as an eye sees it, in linear sRGB; its unit is the
 * brightness of one at 6500 K. Planck's law against the CIE 1931 observer, in the fit of Wyman,
 * Sloan and Shirley (2013).
 */
export function blackBody(T: number): [number, number, number] {
  const g = (x: number, m: number, s1: number, s2: number) =>
    Math.exp(-0.5 * ((x - m) * (x < m ? s1 : s2)) ** 2);
  let [X, Y, Z] = [0, 0, 0];
  for (let l = 380; l <= 780; l += 5) {
    const b = 1e17 / (l ** 5 * Math.expm1(1.438777e7 / (l * T)));
    X +=
      b *
      (1.056 * g(l, 599.8, 0.0264, 0.0323) +
        0.362 * g(l, 442, 0.0624, 0.0374) -
        0.065 * g(l, 501.1, 0.049, 0.0382));
    Y += b * (0.821 * g(l, 568.8, 0.0213, 0.0247) + 0.286 * g(l, 530.9, 0.0613, 0.0322));
    Z += b * (1.217 * g(l, 437, 0.0845, 0.0278) + 0.681 * g(l, 459, 0.0385, 0.0725));
  }
  const n = 1 / 755.9;
  return [
    n * (3.2406 * X - 1.5372 * Y - 0.4986 * Z),
    n * (-0.9689 * X + 1.8758 * Y + 0.0415 * Z),
    n * (0.0557 * X - 0.204 * Y + 1.057 * Z),
  ];
}

/** The same as a table for planck.glsl, even in the logarithm of T. */
export function planckTable(): DataTexture {
  const data = new Float32Array(4 * SIZE);
  for (let i = 0; i < SIZE; i++) {
    const c = blackBody(COLD * (HOT / COLD) ** (i / (SIZE - 1)));
    // Colours that no screen can show come as near as they can.
    data.set([...c.map((x) => Math.max(0, x)), 1], 4 * i);
  }
  const t = new DataTexture(data, SIZE, 1, RGBAFormat, FloatType);
  t.minFilter = t.magFilter = NearestFilter;
  t.needsUpdate = true;
  return t;
}
