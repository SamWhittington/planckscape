/** The colours of the worlds, ours first: as light, and for the page. */
export const HUES = [
  [1, 1, 1],
  [1, 0.34, 0.07],
  [0.15, 1, 0.48],
  [0.17, 0.52, 1],
  [1, 0.21, 0.52],
  [0.52, 0.26, 1],
  [0.79, 0.89, 0.13],
] as const;
const byte = (x: number) =>
  Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055));
export const hex = (world: number): string =>
  `#${HUES[world].map((x) => byte(0.15 + 0.85 * x).toString(16).padStart(2, '0')).join('')}`; // prettier-ignore
