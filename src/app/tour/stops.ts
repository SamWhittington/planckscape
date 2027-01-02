/** The stops of the tour, which are also what moves behind the door: each a picture in a state, and what moves in it. */
import type { State } from '../view';

export interface Stop {
  /** A view and its state, as in an address. */
  at: string;
  words: string;
  /** What is added to numbers of the state, evenly, until the next stop. */
  drift?: Record<string, number | readonly number[]>;
  /** A button of the view that is pressed, and after so many seconds. */
  press?: readonly [name: string, after: number];
  /** What is otherwise as long as words lie over the picture. */
  during?: Partial<State>;
}

export const TOUR: readonly Stop[] = [
  {
    at: 'black-hole?camera=-0.35,0.13,30',
    words: 'This is a black hole. It is no film: your own machine follows its light, ray by ray, while you watch.',
    drift: { camera: [0.75, 0.05, -11] },
  },
  {
    at: 'penrose?space=twins&mass=1.5&flight=0,0,7.71802,-3.60481,2.20001,-1.1182,1,0,0,0,0,0&gaze=-0.06,0.04,0.95',
    words: 'Fall into one that has always been there, and on the way down two skies shine at once: ours, and that of another universe.',
    during: { show: 'window' },
  },
  {
    at: 'fuzzball?camera=-1.9,0.5,13',
    words: 'String theory may have no horizon at all. This is one closed string, and the exact space around it. You can draw your own.',
    drift: { camera: [0.8, -0.2, -3.5] },
  },
  {
    at: 'foam',
    words: 'In loop quantum gravity space comes in grains, and their history is a foam. This one fills a closed universe. Fly far enough, and you are back where you began.',
    press: ['fly', 1.2],
  },
  {
    at: 'films?camera=-1.45,0.36,6.2',
    words: 'Or space is woven from entanglement. These films measure how much two regions share. Draw them apart, and the films snap.',
    press: ['approach', 0.8],
    drift: { camera: [0.4, 0.06, 0] },
  },
  {
    at: 'gem',
    words: 'And where chance rules, a universe is a throw of the dice. Here one grows, seen as the skin of a cut stone.',
    press: ['grow', 0.3],
  },
  {
    at: 'black-hole?camera=0.9,0.3,34',
    words: 'There are thirty-one of these pictures. Each names its sources, and carries its own tests. Now take hold of something.',
    drift: { camera: [-0.6, -0.13, -7] },
  },
]; // prettier-ignore

/** Words that one reads in a second, and the time for a look at the picture besides (s). */
const READ = 3.3;
const LOOK = 1.7;
/** How long a stop lasts (s). */
export const lasts = ({ words }: Stop): number => LOOK + words.split(' ').length / READ;

/** The state after a share of a stop: numbers go on evenly from where the stop began. */
export function drifted({ drift = {} }: Stop, from: State, share: number): Partial<State> {
  return Object.fromEntries(
    Object.entries(drift).map(([k, by]) => {
      const start = from[k];
      if (typeof by === 'number') return [k, (start as number) + share * by];
      return [k, (start as readonly number[]).map((x, i) => x + share * (by[i] ?? 0))];
    }),
  );
}
