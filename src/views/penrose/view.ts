import { choice, claim, numbers, oracle, slider, toggle, view } from '../../app/view';
import { Cosmos } from '../../causal/cosmos';
import { NUMBERS } from '../../causal/space';
import { passing } from '../../causal/star';
import { Still } from '../../causal/still';
import { Wave } from '../../causal/wave';
import { chapter } from './chapters';
import minis from './minis.json';
import { spaceOf, type S } from './spaces';

/** A control that belongs to one spacetime, or to two. */
const only = (...names: string[]) => ({ when: (s: { space: string }) => names.includes(s.space) });
/** From far away, as from rest there; through the horizon in the middle of the diagram. */
const BEGIN = [0, 0, 13, -29.077, 1, -0.39223, 1, 0, 0, 0, 0, 0];
const FAR = 1e8;

export const controls = {
  space: choice(
    { flat: 'Flat', hole: 'Hole', star: 'Star', charged: 'Charged', kerr: 'Rotating', growing: 'de Sitter', walled: 'Anti-de Sitter', island: 'Island', twins: 'Twins', cosmos: 'Ours', evaporation: 'Evaporation', wave: 'Wave', pour: 'Poured light', tiled: 'Tiled', throat: 'Wormhole', bounce: 'Bounce', core: 'Core', loops: 'Loops' },
    'hole',
    'Spacetime',
    '',
    { when: () => false },
  ), // prettier-ignore
  flight: numbers(BEGIN, [[-FAR, FAR]], [NUMBERS, NUMBERS], 8),
  gaze: numbers([-0.1, 0.05, 0.95], [[-9, 9], [-1.5, 1.5], [0.12, 2.4]]), // prettier-ignore
  engine: choice({ off: 'Fall', hover: 'Hover' }, 'off', 'You', 'Weightless, or held at one radius by an engine'),
  charge: slider(0.3, 1.5, 0.8, 'Charge', 'In units of the mass. Up to 1 there are horizons', { unit: 'M', ...only('charged', 'tiled') }),
  spin: slider(0.3, 0.99, 0.9, 'Spin', 'In units of the most that a hole can have', only('kerr')),
  growth: slider(0.006, 0.036, 0.015, 'Cosmological constant', 'A third of it, in units of 1/M². At 0.037 no hole is left', { step: 0.001, ...only('island') }),
  mass: slider(0.4, 4, 1.5, 'Mass', 'Where the radius of curvature of the space is 4.5', only('twins')),
  rate: slider(0.004, 0.03, 0.008, 'Evaporation', 'The loss of mass, times the mass squared', { step: 0.001, ...only('evaporation') }),
  core: slider(0.3, 0.75, 0.5, 'Size of the core', 'Above 0.77 light is never trapped', { unit: 'M', ...only('core') }),
  pour: slider(0.031, 0.101, 0.051, 'Mass poured in per time', 'Below 1/16 = 0.0625 the first moment of the singularity is bare', { step: 0.0025, ...only('pour') }),
  throat: slider(0.5, 6, 2, 'Radius of the throat', '', { step: 0.1, ...only('throat') }),
  least: slider(0.3, 3, 1, 'Least radius', 'At 2 M the hole becomes a wormhole', { unit: 'M', step: 0.05, ...only('bounce') }),
  loops: slider(0.05, 1.6, 0.6, 'Effect of loops', 'The coefficient of 1/r⁴. For a real hole it is hardly above 0', { unit: 'M⁴', step: 0.05, ...only('loops') }),
  near: slider(-4.5, -0.7, -3, 'Distance from the threshold', 'As a power of ten: at −3 the wave is weaker than one that makes a hole by a thousandth', { step: 0.1, ...only('wave') }),
  late: slider(0, 0.2, 0, 'Strength b of a late wave', 'It follows when the first has collapsed', { step: 0.005, ...only('wave') }),
  show: choice({ small: 'Small', both: 'Half', map: 'Full', window: 'None' }, 'small', 'Diagram', 'How much of the picture the map takes'),
  lanterns: toggle(false, 'Lanterns', 'Small lights that hang in space and are let go one after another'),
  nets: toggle(true, 'Nets on horizons', 'Drawn where light passes a horizon or begins at a singularity: they do not shine'),
  worlds: toggle(false, 'Colour each world', 'The sky of every other universe in a colour of its own'),
}; // prettier-ignore

const plain = { engine: 'off', gaze: controls.gaze.value } as const;
const still = { engine: 'hover', gaze: controls.gaze.value } as const;

export default view({
  mathematics: 'numerical',
  error: 'the directions of light are good to 10⁻³; each spacetime says more',
  physics: 'established',
  standing: md`
General relativity; each spacetime has a standing of its own.
  `,
  cheats: md`
Nobody knows the skies of other worlds: they are ours, turned about, in a colour of their own. Gas is drawn only round holes for which the theory of thin discs gives its heat, and its threads are drawn by hand. Lanterns, if you switch them on, are our addition: where each is seen, and how red, is exact, but not its size nor its brightness. The eye gets used to the dark, and so does the window. Time does not run evenly: where much happens, as at a horizon, the film goes slowly, and only the reading tells your own time.
  `,
  about: md`
    **What you see.** The window shows the light that arrives where you are. Switch on the {gold|lanterns}, and small lights hang in space and are let go one after another; they turn red as they fall away from you. {gold|Golden} nets lie on horizons and {red|coral} ones on singularities. Where a fall must end, the {red|coral} net closes round you. Drag the picture to look about. At first you look to the left of the map.

    **How to read the map.** In a Penrose diagram light runs at 45 degrees, everywhere, and all of space and time has its place on one page. Each point is a sphere. Nobody’s path is ever flatter than light: so the {blue|blue wedge} below you holds all that can have reached you, and the {gold|golden wedge} above you all that you can still reach.

    You are the {white|pearl}. Drag it to any other event. Drag the tip of its {gold|arrow} to change your speed: it cannot leave the wedge. The small pearls ahead are the ticks of your clock, if you do nothing. {gold|Golden} lines are horizons, {red|toothed} ones singularities, {blue|blue} ones infinity.
  `,
  controls,
  actions: {
    kick: ['Push off', 'A short burst of the engine towards where you look: 0.15 in rapidity'],
    circle: ['Orbit', 'On a circle at this radius', (s) => spaceOf(s).circle(spaceOf(s).load(s.flight))],
    back: ['Turn round', 'Look the other way'],
    again: ['Start again', 'From where this journey began'],
  }, // prettier-ignore
  loose: ['flight', 'gaze', 'engine', 'growth', 'spin', 'mass', 'rate', 'core', 'pour', 'throat', 'least', 'loops', 'near'], // prettier-ignore
  minis: minis as never,
  families: {
    Universes: ['Flat space', 'de Sitter', 'Anti-de Sitter', 'Ours', 'Wormhole'],
    'Black holes': ['For ever', 'Charged', 'Extremal', 'Bare', 'Rotating', 'Island', 'Two walls', 'Tiled'],
    'Collapse, bounce': ['A star falls', 'Critical', 'In plain sight', 'Poured light', 'Evaporates', 'Smooth core', 'Bounce', 'Loops'],
  }, // prettier-ignore
  chapter,
  scenes: {
    'For ever': { ...plain, space: 'hole', flight: BEGIN },
    'Flat space': { ...plain, space: 'flat', flight: [0, 0, 16, -14, 1.25, -0.75, 1, 0, 0, 0, 0, 2.5] },
    'A star falls': { ...still, space: 'star', flight: [0, 0, 21, -14, 1.05, 0, 1, 0, 0, 0, 0, 0] },
    Charged: { ...plain, space: 'charged', charge: 0.8, flight: [0, 0, 12, -29.057, 1, -0.40277, 1, 0, 0, 0, 0, 0] },
    Extremal: { ...plain, space: 'charged', charge: 1, flight: [0, 0, 11, -26.87, 1, -0.4166, 1, 0, 0, 0, 0, 0] },
    Bare: { ...plain, space: 'charged', charge: 1.12, flight: [0, 0, 11, -25, 1, -0.41, 1, 0, 0, 0, 0, 0] },
    Rotating: { ...plain, space: 'kerr', spin: 0.9, flight: [0, 0, 13, -22.488, 1.25, -0.84594, 1, 0, 0, 0, 0, 0] },
    'de Sitter': { ...plain, space: 'growing', flight: [0, 0, 3, 0, 1, 0.3, 1, 0, 0, 0, 0, 0], gaze: [0.5, 0.05, 0.95] },
    'Anti-de Sitter': { ...plain, space: 'walled', flight: [0, 0, 12, 0, 1.6463, 0, 1, 0, 0, 0, 0, 4] },
    Island: { ...plain, space: 'island', growth: 0.015, flight: [0, 0, 4.4, -18.218, 0.545, -0.20487, 1, 0, 0, 0, 0, 0] },
    'Two walls': { ...plain, space: 'twins', mass: 1.5, flight: [0, 0, 8, -3.7622, 2.2, -1.0075, 1, 0, 0, 0, 0, 0] },
    Ours: { ...plain, space: 'cosmos', flight: [0, 0, 0.001, 0.96, 0, 0, 1, 0, 0, 0, 0, 0] },
    Evaporates: { ...still, space: 'evaporation', rate: 0.008, flight: [0, 0, 9, -8, 1, 0, 1, 0, 0, 0, 0, 0] },
    'In plain sight': { ...still, space: 'wave', near: -3, late: 0.02, flight: [0, 0, 0.4, 8.45, 0, 0, 1, 0, 0, 0, 0, 0] },
    Critical: { ...still, space: 'wave', near: -3, late: 0, flight: [0, 0, 0.4, 8.45, 0, 0, 1, 0, 0, 0, 0, 0] },
    'Poured light': { ...still, space: 'pour', pour: 0.051, flight: [0, 0, 11, -6, 1, 0, 1, 0, 0, 0, 0, 0] },
    Tiled: { ...plain, space: 'tiled', charge: 0.95, flight: [0, 0, 4.2, -13.534, 0.72, -0.54427, 1, 0, 0, 0, 0, 0] },
    Wormhole: { ...plain, space: 'throat', throat: 2, flight: [0, 0, 9, -10, 1.0595, -0.35, 1, 0, 0, 0, 0, 0] },
    Bounce: { ...plain, space: 'bounce', least: 1, flight: [0, 0, 11, -24.189, 1, -0.42552, 1, 0, 0, 0, 0, 0] },
    'Smooth core': { ...still, space: 'core', core: 0.5, flight: [0, 0, 8, -8, 1, 0, 1, 0, 0, 0, 0, 0] },
    Loops: { ...plain, space: 'loops', loops: 0.6, flight: [0, 0, 11, -25.063, 1, -0.42635, 1, 0, 0, 0, 0, 0] },
  }, // prettier-ignore
  repair: (s) => {
    // In a growing space a charged hole has three horizons only for some charges.
    const charge = s.space === 'tiled' ? Math.min(1.005, Math.max(0.7, s.charge)) : s.charge;
    const next = { ...s, charge } as S;
    const space = spaceOf(next);
    return { ...next, flight: space.save(space.load(s.flight)) };
  },
  claims: [
    claim(
      md`
In such a diagram light runs at 45 degrees, and what can have reached an event lies in the wedge below it
      `,
      'theorem',
      md`
Penrose 1963, [doi:10.1103/PhysRevLett.10.66](https://doi.org/10.1103/PhysRevLett.10.66)
      `,
    ),
    claim(
      md`
Each diagram here is computed from its metric: no line of it is drawn by hand, and light runs at 45 degrees across every horizon to five digits
      `,
      'exact',
      md`
after Schindler and Aguirre [1802.02263], with one function for each row of tiles
      `,
    ),
    claim(
      md`
Who falls freely through the horizon of a large hole notices nothing there
      `,
      'established',
      md`
Hamilton and Lisle, The river model of black holes [gr-qc/0411060]
      `,
    ),
  ],
  oracles: [
    oracle('Edge of the shadow, without charge (M)', () => shadow(0), Math.sqrt(27), 1e-5, 'Synge 1966: 3√3'),
    oracle('Edge of the shadow, with the charge 0.8 (M)', () => shadow(0.64), 4.545986, 1e-5, 'the circle of light at r = (3 + √(9 − 8q²))/2 M'),
    oracle('Fall from rest at 8 M to the centre (M)', fall, 8 * Math.PI, 0.02, 'π √(r³/8): half a cycloid'),
    oracle('The last light leaves the centre of a star, before its end (M)', () => -passing(2), 6.272217512, 1e-8, 'light followed through the dust, in oracles/penrose.py'),
    oracle('Greatest curvature of a wave of strength 0.15', () => new Wave([{ strength: 0.15, at: 5, wide: 2.2 }], 700, 14).knot.curvature, 23.713, 0.08, md`
another scheme, that of Garfinkle [gr-qc/9412008], in oracles/penrose.py
    `),
    oracle('Age of our universe (billion years)', () => new Cosmos().now.time, 13.787, 0.02, md`
Planck [1807.06209], table 2
    `),
    oracle('What can still reach us (billion light years)', () => { const c = new Cosmos(); return c.end - c.now.eta; }, 16.581, 0.005, 'the integral of c dt/a from now on, in oracles/penrose.py'),
  ], // prettier-ignore
  threads: [
    ['black-hole', 'looks at the rotating, charged hole from every side'],
    ['bounce', 'rides on the star that turns back'],
    ['radiation', 'follows what makes a hole evaporate back to where it began'],
    ['vases', 'measures the space inside of a hole'],
    ['carpentry', 'opens a wormhole by a kick'],
  ],
  picture: () => import('./picture'),
});

/** The impact parameter of the light that hardly escapes from a hole with this charge squared. */
function shadow(q2: number): number {
  const S = new Still({ law: [1, 0, q2, 0], name: () => '' });
  const m = S.load([0, 0, 10, 0, 1, 0, 1, 0, 0, 0, 0, 0]);
  let [dark, lit] = [Math.PI, 2];
  for (let i = 0; i < 40; i++) {
    const psi = (dark + lit) / 2;
    const { fate, world } = S.look(m, psi);
    if (fate === 'sky' && world === 0) lit = psi;
    else dark = psi;
  }
  return (10 * Math.sin(dark)) / Math.sqrt(S.f(10));
}
function fall(): number {
  const S = new Still({ law: [1, 0, 0, 0], name: () => '' });
  const m = S.load([0, 0, 8, 0, 1, 0, 1, 0, 0, 0, 0, 0]);
  S.go(m, 100);
  return m.clock;
}
