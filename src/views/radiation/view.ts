import { camera, choice, claim, oracle, slider, toggle, view } from '../../app/view';
import { law, light, outgoing, ray, temperature } from './kernel';
import { created, missing } from './modes';

export const controls = {
  camera: camera([-1.57, 0.78, 5.6], [2.6, 12], [0.12, 1.5]),
  time: slider(0, 1, 0.62, 'Time', 'How much of the film has passed', { step: 0.001 }),
  energy: slider(1, 4, 1.5, 'Energy of the particle', 'In units of the temperature of the hole', { step: 0.1, unit: ' T' }), // prettier-ignore
  gravity: slider(0.1, 0.24, 0.16, 'Gravity at the horizon', 'As a share of what would tear a grain apart: for a real hole it is next to nothing', { step: 0.01 }), // prettier-ignore
  grain: choice(
    { slow: 'Slower than light', fast: 'Faster than light' },
    'slow',
    'Short waves are',
    'Two ways in which a grain of space could change the shortest waves',
  ),
  paths: toggle(false, 'Two paths', 'White: the middle of the packet. Dashed: light where space has no grain'),
}; // prettier-ignore

const plain = { time: 0.62, energy: 1.5, gravity: 0.16, grain: 'slow', paths: false } as const;

export default view({
  mathematics: 'numerical',
  error: 'the numbers of particles are right to six digits for this model',
  physics: 'established',
  standing: md`
That a horizon radiates like a warm body follows from quantum fields in curved space, which are well tested elsewhere. Nobody has seen it from a real hole: it is far too faint. An experiment with a flowing quantum fluid reports it [1809.00913]. What the shortest waves do is not known. The two grains here are models: for smooth ones like these the law holds, for others it may fail, and at late times it is debated [gr-qc/0408009], [2307.12831].
  `,
  cheats: md`
The sheet has one dimension of space, and near the horizon it is drawn larger. The height is the wave, weighted so that its square is its norm. Gold and blue glow where their own waves stand high or deep, and blue twice as brightly as it should, or it would be lost. If a grain has the Planck length, gravity is $10^{37}$ to $10^{38}$ times stronger here than at a hole as heavy as the Sun, or the short waves could not be drawn beside the long ones.
  `,
  about: md`
    Space falls into a black hole like a river, and faster than light within the {red|horizon}. This sheet shows one dimension of it, and time runs towards you. At the front one particle of Hawking’s radiation leaves, as a long {gold|golden wave}. Drag the line of the present, and follow it back.

    The closer to the horizon, the shorter the wave must have been. Without an end to this, it would come from waves shorter than any length that physics knows: that is the dashed path, which clings to the horizon for ever. But suppose that space has a **grain**. Then the shortest waves no longer run with the speed of light, and the packet turns: it came from waves hardly longer than a grain, which ran against the river.

    Some of what came in is {blue|blue}. There the wave turns the other way in time, for somebody who falls with the river: it has negative frequency. To them space was empty. For us outside, the blue share is the **number of particles** that the hole has made.

    Nothing in this computation knows Hawking’s law. Yet the golden rings in the small drawing, each computed from the wave equation, lie on his {blue|curve}, that of a warm body with the temperature $T=\kappa/2\pi$. Let short waves run _faster than light_, and they come from inside the hole instead; the number stays. So the radiation does not tell us what space is made of, as long as the grain is small and smooth [hep-th/9601073].
  `,
  controls,
  actions: { run: ['From the start', 'Plays the film once: the short waves come in, and the particle leaves'] },
  scenes: {
    'One particle': { ...plain },
    'Two paths': { ...plain, paths: true, time: 0.9 },
    'From inside': { ...plain, grain: 'fast', time: 0.6 },
    'Strong gravity': { ...plain, gravity: 0.24, energy: 2.5, time: 0.7 },
    'A rare particle': { ...plain, energy: 4, gravity: 0.2, time: 0.55 },
  },
  loose: ['camera', 'time'],
  claims: [
    claim(
      md`
A black hole radiates like a warm body with the temperature $\hbar\kappa/2\pi c k_B$
      `,
      'established',
      md`
Hawking 1975, [doi:10.1007/BF02345020](https://doi.org/10.1007/BF02345020)
      `,
    ),
    claim(
      md`
With a grain that changes only the shortest waves, and gravity that is weak on its scale, the spectrum is thermal as before
      `,
      'numerical',
      md`
Corley and Jacobson [hep-th/9601073]; for waves faster than light Corley [hep-th/9710075]
      `,
    ),
    claim(
      md`
The particle that leaves comes from short waves that fell towards the horizon and turned there
      `,
      'numerical',
      md`
Jacobson and Mattingly, on a falling lattice [hep-th/9908099]
      `,
    ),
    claim(
      md`
There are grains for which the radiation deviates strongly from Hawking’s law
      `,
      'numerical',
      md`
Unruh and Schützhold [gr-qc/0408009]; at late times [2307.12831]
      `,
    ),
    claim(
      md`
One laboratory has measured that the horizon of a flowing quantum fluid radiates with the temperature of Hawking’s law
      `,
      'observed',
      md`
measured by Muñoz de Nova and others [1809.00913]
      `,
    ),
  ],
  oracles: [
    oracle('Particles at 1.5 T, gravity 0.16', () => created('slow', 0.16, 1.5), 0.287210396, 1e-7, 'another program, by Fourier sums, in oracles/radiation.py; Hawking’s law gives 0.28722'),
    oracle('The same if short waves are faster', () => created('fast', 0.16, 1.5), 0.287214626, 1e-5, 'the same program'),
    oracle('Particles at 4 T, gravity 0.24', () => created('slow', 0.24, 4), 0.018647771, 1e-7, 'the same program; Hawking’s law gives 0.01866'),
    oracle('From Hawking’s law at 2 T, gravity 0.1, it differs by', () => created('slow', 0.1, 2) / law(2) - 1, 0, 2e-5, md`
the thermal spectrum [hep-th/9601073]
`),
    oracle('Of the norm is lost', () => missing('slow', 0.16, 2), 0, 1e-7, 'it is conserved'),
    oracle('The path back: where the packet was', () => ray({ grain: 'slow', kappa: 0.16, q: 1.5 }, 60, outgoing(1.5 * temperature(0.16), 'slow'), [-210])[0][0], 59.757271141, 1e-7, 'Hamilton’s equations, integrated by another program'),
    oracle('Without a grain light nears the horizon by e in the time', () => {
      const [a, b] = light(0.16, 0.01, [-10, -40]);
      return 30 / Math.log(a / b);
    }, 1 / 0.16, 1e-5, '1/κ, by the definition of κ'),
  ],
  threads: [
    ['penrose', 'maps the hole that evaporates, and lets you fly there'],
    ['counting', 'counts the states that make up the entropy of a hole'],
    ['liquid', 'warms a horizon until it flows'],
  ],
  picture: () => import('./picture'),
}); // prettier-ignore
