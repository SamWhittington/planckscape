/**
 * The response of the sphere to a flash, as a sum over modes. The flash is short (WIDTH), has the pitch
 * w0, and sits at the pole; its angular momenta end softly above w0, so the sum over them is whole. The
 * frequencies lie a little above the real line, at i DAMP: so an answer that never quite dies out can be
 * summed, and what a sum in place of an integral adds is later by 2 pi / STEP and weaker by
 * exp(-2 pi DAMP / STEP), or 1.5e-4.
 */
export const MODES = 146;
export const WAVES = 161;
export const PLACES = 2049;
const STEP = 0.25;
export const DAMP = 0.35;
const WIDTH = 0.25;

export const frequency = (j: number, pitch: number): number => pitch + (j - (WAVES - 1) / 2) * STEP;

/** How strongly the flash drives the angular momentum l: 1 up to a little above the pitch, then less. */
export function drive(l: number, pitch: number): number {
  const u = (l - pitch - 8) / 34;
  if (u <= 0) return 1;
  return u >= 1 ? 0 : 1 / (1 + Math.exp(1 / (1 - u) - 1 / u));
}

/**
 * The response at PLACES angles from the flash, evenly from 0 to pi, at one time: real and imaginary part.
 * `table` holds G for each frequency (columns) and angular momentum (rows), four numbers each. Returns
 * the root of its mean square over the sphere.
 */
export function respond(
  table: Float32Array,
  pitch: number,
  time: number,
  out: Float32Array,
): number {
  const turn = Array.from({ length: WAVES }, (_, j) => {
    const w = frequency(j, pitch);
    // exp(-(w + i DAMP - pitch)^2 WIDTH^2 / 2 - i (w + i DAMP) time)
    const off = w - pitch;
    const size = Math.exp((-(off * off - DAMP * DAMP) * WIDTH ** 2) / 2 + DAMP * time);
    const phase = -off * DAMP * WIDTH ** 2 - w * time;
    return [size * Math.cos(phase) * STEP, size * Math.sin(phase) * STEP];
  });
  const a = new Float64Array(2 * MODES);
  let power = 0;
  for (let l = 0; l < MODES; l++) {
    const share = drive(l, pitch);
    if (!share) break;
    let [re, im] = [0, 0];
    for (let j = 0; j < WAVES; j++) {
      const k = 4 * (l * WAVES + j);
      const [c, s] = turn[j];
      re += table[k] * c - table[k + 1] * s;
      im += table[k] * s + table[k + 1] * c;
    }
    a[2 * l] = re * share * (2 * l + 1);
    a[2 * l + 1] = im * share * (2 * l + 1);
    power += (a[2 * l] ** 2 + a[2 * l + 1] ** 2) / (2 * l + 1);
  }
  // Clenshaw's sum of Legendre polynomials.
  const p = Float64Array.from({ length: MODES }, (_, l) => (2 * l + 1) / (l + 1));
  const q = Float64Array.from({ length: MODES }, (_, l) => (l + 1) / (l + 2));
  for (let i = 0; i < PLACES; i++) {
    const x = Math.cos((Math.PI * i) / (PLACES - 1));
    let [r1, r2, i1, i2] = [0, 0, 0, 0];
    for (let l = MODES - 1; l >= 0; l--) {
      const r = a[2 * l] + p[l] * x * r1 - q[l] * r2;
      const j = a[2 * l + 1] + p[l] * x * i1 - q[l] * i2;
      r2 = r1;
      r1 = r;
      i2 = i1;
      i1 = j;
    }
    out[2 * i] = r1;
    out[2 * i + 1] = i1;
  }
  return Math.sqrt(power);
}

/** The window of the lens at the distance r from its middle, as a share of its radius: soft at the rim. */
const window = (share: number): number => (share < 1 ? Math.cos((Math.PI * share) / 2) ** 2 : 0);

/** The width of a point in the image, where it has half its light. */
export const blur = (pitch: number, size: number): number => 4.81 / (pitch * size);

/** Samples across the window for the section, and its directions. */
const FINE = 80;
export const DIRECTIONS = 241;

/**
 * The image along the line through its middle that points to the flash, from -1 to 1, and where it is
 * brightest. The lens is at the angle `away` from the flash and has the radius `size`.
 */
export function section(
  field: Float32Array,
  away: number,
  pitch: number,
  size: number,
): { light: number[]; peak: number } {
  const sums = new Float64Array(2 * FINE);
  const at = (i: number) => (size * (2 * i + 1 - FINE)) / FINE;
  for (let i = 0; i < FINE; i++)
    for (let j = 0; j < FINE; j++) {
      const r = Math.hypot(at(i), at(j));
      const open = window(r / size);
      if (!open) continue;
      const c = Math.cos(r) * Math.cos(away) + (Math.sin(r) * Math.sin(away) * at(i)) / r;
      const place = (Math.acos(Math.max(-1, Math.min(1, c))) / Math.PI) * (PLACES - 1);
      const k = Math.min(PLACES - 2, Math.floor(place));
      const part = place - k;
      for (const m of [0, 1])
        sums[2 * i + m] +=
          (open * (field[2 * k + m] * (1 - part) + field[2 * k + 2 + m] * part)) / FINE ** 2;
    }
  const light = Array.from({ length: DIRECTIONS }, (_, n) => {
    const s = (2 * n) / (DIRECTIONS - 1) - 1;
    let [re, im] = [0, 0];
    for (let i = 0; i < FINE; i++) {
      const [c, d] = [Math.cos(pitch * s * at(i)), Math.sin(pitch * s * at(i))];
      re += sums[2 * i] * c - sums[2 * i + 1] * d;
      im += sums[2 * i] * d + sums[2 * i + 1] * c;
    }
    return re * re + im * im;
  });
  const k = Math.max(1, Math.min(DIRECTIONS - 2, light.indexOf(Math.max(...light))));
  const [a, b, c] = [light[k - 1], light[k], light[k + 1]];
  const top = k + (a - c) / (2 * (a - 2 * b + c) || 1);
  return { light, peak: Math.min(1, Math.abs((2 * top) / (DIRECTIONS - 1) - 1)) };
}
