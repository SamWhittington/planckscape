import {
  Data3DTexture,
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
} from 'three';

/** The longest path difference in the table of colours (nm), and its length. */
const LONGEST = 2600;
const STEPS = 1024;

/** The CIE observer of 1931 as sums of lobes (Wyman, Sloan and Shirley 2013): height, middle, widths (nm). */
const OBSERVER = [
  [
    [1.056, 599.8, 37.9, 31],
    [0.362, 442, 16, 26.7],
    [-0.065, 501.1, 20.4, 26.2],
  ],
  [
    [0.821, 568.8, 46.9, 40.5],
    [0.286, 530.9, 16.3, 31.1],
  ],
  [
    [1.217, 437, 11.8, 36],
    [0.681, 459, 26, 13.8],
  ],
];
const TO_RGB = [
  [3.2406, -1.5372, -0.4986],
  [-0.9689, 1.8758, 0.0415],
  [0.0557, -0.204, 1.057],
];

/**
 * The colour that a thin film reflects of white light, as a share of the most that it can (linear
 * sRGB). The waves from its two faces differ in path by `path` nanometres, and by half a wave
 * besides, since only one of them is reflected at a denser medium: so a wave of length l is reflected
 * as sin²(pi path / l). A vanishing film is black, and Newton's colours follow.
 */
export function newton(path: number): number[] {
  const [sum, white] = [
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (let nm = 380; nm <= 760; nm += 4) {
    const share = Math.sin((Math.PI * path) / nm) ** 2;
    OBSERVER.forEach((lobes, k) => {
      const seen = lobes.reduce(
        (s, [h, at, below, above]) =>
          s + h * Math.exp(-0.5 * ((nm - at) / (nm < at ? below : above)) ** 2),
        0,
      );
      sum[k] += share * seen;
      white[k] += seen;
    });
  }
  // Against the white of the screen, D65; colours that it cannot show come as near as they can.
  const xyz = sum.map((s, k) => (s / white[k]) * [0.9505, 1, 1.089][k]);
  return TO_RGB.map((row) =>
    Math.max(
      0,
      row.reduce((s, x, k) => s + x * xyz[k], 0),
    ),
  );
}

/** What soap.glsl reads: Newton's colours, and four smooth functions of space with period 1. */
export const soapUniforms = () => ({
  newton: { value: newtonTable() },
  swirl: { value: swirls() },
});

function newtonTable(): DataTexture {
  const data = new Uint16Array(4 * STEPS);
  for (let i = 0; i < STEPS; i++)
    data.set([...newton((LONGEST * i) / (STEPS - 1)), 1].map(DataUtils.toHalfFloat), 4 * i);
  const t = new DataTexture(data, STEPS, 1, RGBAFormat, HalfFloatType);
  t.minFilter = t.magFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

function swirls(): Data3DTexture {
  const side = 32;
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const waves = Array.from({ length: 4 }, () =>
    Array.from({ length: 14 }, () => ({
      k: [0, 1, 2].map(() => Math.round(5 * random() - 2.5)),
      at: 2 * Math.PI * random(),
    })),
  );
  const data = new Uint8Array(4 * side ** 3);
  for (let i = 0; i < side ** 3; i++) {
    const x = [i % side, Math.floor(i / side) % side, Math.floor(i / side ** 2)];
    waves.forEach((list, n) => {
      const v = list.reduce(
        (s, { k, at }) =>
          s +
          Math.cos((2 * Math.PI * k.reduce((p, f, j) => p + f * x[j], 0)) / side + at) /
            (1 + Math.hypot(...k)),
        0,
      );
      data[4 * i + n] = Math.round(255 * Math.min(1, Math.max(0, 0.5 + 0.17 * v)));
    });
  }
  const t = new Data3DTexture(data, side, side, side);
  t.wrapS = t.wrapT = t.wrapR = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
