import { camera, claim, numbers, oracle, slider, toggle, view } from '../../app/view';
import { empty, response } from './kernel';
import { critical, reaching } from './rays';
import { DAMP, frequency, MODES, PLACES, respond, section, WAVES } from './wave';

const around = [
  [-Infinity, Infinity],
  [-1.5, 1.5],
] as const;
export const controls = {
  camera: camera([0.7, 0.25, 5.2], [2.6, 12]),
  lens: numbers([0, 0.1], around),
  flash: numbers([3.1416, -0.1], around),
  time: slider(
    0,
    13,
    7.554,
    'Clock',
    'Time since the middle of the flash, which lasts about half a unit; along the globe light goes round in 2π',
    {
      step: 0.002,
    },
  ),
  hole: slider(
    0,
    1.2,
    0.3,
    'Black hole',
    'Radius of its horizon by that of the space; 0 for none',
    {
      step: 0.005,
    },
  ),
  pitch: slider(40, 100, 80, 'Pitch of the flash', 'Its frequency, in radians per unit of time', {
    step: 1,
  }),
  size: slider(0.2, 1.1, 0.6, 'Lens', 'Its radius, as an angle on the globe', { step: 0.01 }),
  inside: toggle(
    false,
    'Look inside',
    'The hole, and the rays that come to the lens now or next: geometric optics, of which the image makes no use',
  ),
};
const plain = {
  camera: controls.camera.value,
  lens: controls.lens.value,
  flash: controls.flash.value,
  time: 7.554,
  hole: 0.3,
  pitch: 80,
  size: 0.6,
  inside: false,
};

/** Where the image is brightest, by the whole chain from the wave equation on, with every second frequency. */
const ring = (hole: number, time: number, pitch: number): number => {
  const table = new Float32Array(4 * WAVES * MODES);
  for (let l = 0; l < pitch + 42; l++)
    for (let j = 0; j < WAVES; j += 2)
      table.set(response(l, [frequency(j, pitch), DAMP], hole), 4 * (l * WAVES + j));
  const field = new Float32Array(2 * PLACES);
  const mean = respond(table, pitch, time, field);
  return section(
    field.map((x) => x / mean),
    Math.PI,
    pitch,
    0.6,
  ).peak;
};

export default view({
  mathematics: 'numerical',
  error: 'the wave on the globe to 0.5 % of its mean once light has come out of the space',
  physics: 'toy',
  standing: md`
That some quantum systems are gravity in a space with one more dimension is a conjecture with much evidence. Even there this picture holds only for very many degrees of freedom, strongly coupled, and for a flash so weak that it does not move the hole. The space inside has a negative cosmological constant, unlike our universe. A hole smaller than about 1 is not what a heat bath makes; it stands for a system with a given energy.
  `,
  cheats: md`
The {gold|ring} is not the horizon, and nothing is seen of the horizon itself. The globe's brightness follows the mean of the wave, and the exposure of the lens its image, so that weak light looks as strong as strong light; a hole of 1.2 lets through a millionth of what one of 0.3 does. Light below about a thousandth of the strongest that a hole sends opposite the flash is left dark. What we call light is the simplest massless field, without spin. The flash has one pitch and a soft beginning; the lens is a formula, and the glass, its handle and the lamps are ours. _Look inside_ draws an infinite space in a ball, which squeezes its lengths and bends its rays, and it draws rays, where the globe and the image in the lens are made of waves.
  `,
  about: md`
    This globe is a hot quantum system that lives on a sphere, without gravity. A short flash has struck it at one point, and {blue|ripples} run over it. Hold the **lens** to them. All it does is to sort waves by their direction: that is a Fourier transform. A {gold|ring} appears, round a darkness that is nowhere on the globe.

    Some such systems are thought to be equal to gravity in a space with one more dimension, of which they are the edge [hep-th/9711200]. There, a hot state is a black hole. The ripples are a wave that has passed the hole and come back to the edge, and the lens takes its picture, as was proposed in 2018 [1811.12617].

    With the lens opposite the flash, light that has gone round the hole one and a half times makes a ring. It lies next to the **photon sphere**, where light can circle for ever, seen under the angle $\gold{\vartheta}$ with $\sin\gold{\vartheta}=\big(1+\tfrac{4}{27\mu^2}\big)^{-1/2}$ and $\mu=r_h(1+r_h^2)$, for a horizon of radius $r_h$. For small holes the readings compare the two; for large ones several rings run into one. The ring is measured in the image of the wave, the rays are computed without any wave.

    Send a new flash and let the clock run. For a hole of 0.3, light that the hole hardly bends comes first, near 3.1, at the rim of the lens. The ring follows at 7.55, and at 8.89 a wider one, of light that the edge has thrown back once on its way. Move the lens off the axis, and the ring breaks into two arcs that come one after the other. Take the hole away: all light meets opposite the flash at the time $\pi$, and again at $3\pi$; in between the lens is dark.

    For which systems does such a lens show a sharp picture? One made of four operators in place of two can show a single particle inside; where no gravity stands behind the system, its images are too blurred to tell a geometry [2211.11791]. Whether it could see behind the horizon of a hole with two sides is being studied now [2611.15933].
  `,
  controls,
  actions: {
    flash: ['New flash', 'Sets the clock to 0 and lets it run; once more stops it'],
    next: ['Next light', 'Sets the clock to the next time at which rays bring light to the lens'],
  },
  scenes: {
    'The ring': plain,
    'Thrown back once': { ...plain, time: 8.891 },
    'Off the axis': { ...plain, lens: [0.4, 0.1], camera: [0.95, 0.25, 5.2], time: 9.17 },
    'From the side': { ...plain, lens: [1.6, 0.1], camera: [1.9, 0.25, 5.2], time: 6.45 },
    'Rays inside': { ...plain, inside: true, camera: [1.05, 0.5, 5.2] },
    'A small hole': { ...plain, hole: 0.15, time: 5.891 },
    'No hole': { ...plain, hole: 0, time: 3.142 },
  },
  repair: (s) => {
    const hold = ([a, e]: readonly number[]) => [
      Number(a.toPrecision(5)),
      Number(Math.max(-1.5, Math.min(1.5, e)).toPrecision(5)),
    ];
    // Below 0.1 no lens on the globe would show a hole as more than a point.
    const hole = s.hole < 0.05 ? 0 : Math.max(0.1, s.hole);
    return { ...s, lens: hold(s.lens), flash: hold(s.flash), hole };
  },
  compare: { with: { hole: 0 }, name: 'Without the black hole' },
  claims: [
    claim(
      md`
Certain quantum systems without gravity are equal to theories of gravity in anti-de Sitter space
      `,
      'conjecture',
      md`
Maldacena [hep-th/9711200]
      `,
    ),
    claim(
      md`
The Fourier transform of the response in a small window is an image of the hole, with a ring near the angle of the photon sphere if the pitch is high
      `,
      'numerical',
      md`
Hashimoto, Kinoshita and Murata [1811.12617], sections 3 to 6; here with a flash in place of steady light, compared with a separate program
      `,
    ),
    claim(
      md`
Light that circles the hole for ever is seen under $\sin\vartheta=r_h(r_h^2+1)/\big((r_h^2+\frac13)\sqrt{r_h^2+\frac43}\big)$, which is the formula of the text
      `,
      'exact',
      md`
[1811.12617], section 4
      `,
    ),
    claim(
      md`
No signal through this space comes to a point of the edge before one that runs along the edge. Without a hole both arrive together opposite the flash
      `,
      'theorem',
      md`
Gao and Wald [gr-qc/0007021], theorem 2: if no light ray meets negative energy, each is focused somewhere, and cause and effect are well ordered
      `,
    ),
    claim(
      md`
Without a hole the response has a closed form in Gamma functions
      `,
      'exact',
      md`
[1811.12617], section 7.1
      `,
    ),
    claim(
      md`
A hole smaller than about the radius of the space is not what a heat bath makes, but can be stable at a given energy
      `,
      'established',
      md`
Hawking and Page, [doi:10.1007/BF01208266](https://doi.org/10.1007/BF01208266), as cited in [1811.12617]
      `,
    ),
  ],
  oracles: [
    oracle(
      'Brightest in the lens, hole 0.15, pitch 40, clock 5.891',
      () => ring(0.15, 5.8908, 40),
      0.3706,
      0.012,
      'the angle of the ray that arrives then, from a separate program without waves',
    ),
    oracle(
      'That ray, which goes round one and a half times: its time',
      () => reaching(3 * Math.PI, 0.15).time,
      5.890763981,
      1e-8,
      'the separate program, in 30 digits',
    ),
    oracle(
      'Photon sphere for a hole of 0.3',
      () => critical(0.3),
      0.6474585589,
      1e-9,
      md`
[1811.12617], section 4
      `,
    ),
    oracle(
      'Response with a hole of 0.3 (l = 50, w = 80 + 0.35 i), imaginary part',
      () => response(50, [80, 0.35], 0.3)[1],
      79148.3305,
      0.02,
      'a separate program with another method (Chebyshev collocation)',
    ),
    oracle(
      'Response without a hole (l = 60, w = 30 + 0.5 i), real part',
      () => empty(60, [30, 0.5])[0],
      48325.763261413,
      1e-6,
      'Gamma functions in 30 digits',
    ),
  ],
  threads: [
    ['black-hole', 'shows the ring of light as astronomers see it'],
    ['films', 'measures the entanglement of a quantum system by areas in such a space'],
    ['carpentry', 'builds a wormhole between two such systems'],
    ['liquid', 'treats a black hole as a fluid'],
  ],
  picture: () => import('./picture'),
});
