import { lens, poincare, ring, type Universe } from '../../polytope/universe';
import { lens as chain, POINCARE, type Plumbing } from '../../recoupling/surgery';

interface Entry {
  name: string;
  make: () => Universe;
  /** Unknots on which surgery makes the same space. */
  surgery: Plumbing;
  /** The most bubbles, and how high the sheet of light can go. */
  most: number;
  reach: number;
}

/** The universes that the foam can fill. */
export const UNIVERSES = {
  sphere: {
    name: 'a sphere of three dimensions',
    make: () => lens(1, 1),
    surgery: [1],
    most: 9,
    reach: 2.5,
  },
  poincare: { name: "Poincaré's sphere", make: poincare, surgery: POINCARE, most: 2, reach: 7 },
  lens: {
    name: 'the lens space L(7, 1)',
    make: () => lens(7, 1),
    surgery: chain(7, 1),
    most: 4,
    reach: 3,
  },
  twin: {
    name: 'the lens space L(7, 2)',
    make: () => lens(7, 2),
    surgery: chain(7, 2),
    most: 4,
    reach: 3,
  },
  ring: { name: 'S² × S¹', make: () => ring(3, 9), surgery: [0], most: 6, reach: 3 },
} satisfies Record<string, Entry>;
