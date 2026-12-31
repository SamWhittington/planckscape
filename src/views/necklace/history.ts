import { Universe } from './universe';

/** Moments of the universe: time is a ring. */
export const SLICES = 32;
/** A sweep is one attempt for each tetrahedron. So many pass while the shape is held, before age 0. */
export const HELD = 600;
/** The middle of the universe at first. */
export const MIDDLE = SLICES / 2;
/** Where the smooth universe ends: 6.24 of [2208.12718] less ln 2. */
export const TURN = 6.24 - Math.LN2;
const [KEEP, LOOK] = [1000, 10];

/** The k3 at which 8000 tetrahedra in 32 slices neither grow nor shrink, measured to about 0.01. */
const CRITICAL = [
  [0, 1.0482],
  [1, 1.1839],
  [2, 1.3198],
  [3, 1.479],
  [4, 1.6411],
  [4.5, 1.7312],
  [5, 1.8253],
  [5.5, 1.9379],
  [6, 2.0618],
  [8, 2.5617],
] as const;
export function critical(k0: number): number {
  const i = Math.max(
    1,
    CRITICAL.findIndex(([k]) => k >= k0),
  );
  const [[a, p], [b, q]] = [CRITICAL[i - 1], CRITICAL[i]];
  return p + ((q - p) * (k0 - a)) / (b - a);
}

/** The volume of a round sphere of three dimensions, moment by moment: cos² of the time, 0.375 wide for each cube root of its area in all, on a thread of `least` triangles. */
export function round(total: number, middle = MIDDLE, least = 8): Float64Array {
  const wide = 0.375 * Math.cbrt(total);
  const shape = Float64Array.from({ length: SLICES }, (_, s) => {
    const x = (s - middle) / wide;
    return Math.abs(x) < Math.PI / 2 ? Math.cos(x) ** 2 : 0;
  });
  const sum = shape.reduce((a, b) => a + b);
  return shape.map((x) => least + (x * (total - least * SLICES)) / sum);
}

/** Where the middle of the volume lies on the ring of time. */
export function middle(area: ArrayLike<number>): number {
  let [c, s] = [0, 0];
  for (let i = 0; i < SLICES; i++) {
    const f = (2 * Math.PI * i) / SLICES;
    c += area[i] * Math.cos(f);
    s += area[i] * Math.sin(f);
  }
  return ((SLICES * Math.atan2(s, c)) / (2 * Math.PI) + SLICES) % SLICES;
}

/**
 * One run of the simulation, the same whenever it is asked for: a universe grows at k0 = 3 while its
 * slices are held to the shape of a round sphere, then it is let go at another k0.
 */
export class History {
  readonly universe: Universe;
  age = -HELD;
  /** The areas, moved so that their middle is that of the ring, summed over all looks since it was let go. */
  sum = new Float64Array(SLICES);
  private readonly kept = new Map<number, { state: Int32Array; sum: Float64Array }>();

  constructor(
    readonly volume: number,
    private k0: number,
    readonly seed: number,
  ) {
    this.universe = new Universe(SLICES, volume, seed);
    this.universe.couple({ k0: 3, k3: critical(3) });
    this.universe.hold(round(volume / 3.05));
  }

  /** Newton's constant is turned: what happened since age 0 is forgotten. */
  turn(k0: number): void {
    if (k0 === this.k0) return;
    this.k0 = k0;
    if (this.age < 0) return;
    for (const age of this.kept.keys()) if (age) this.kept.delete(age);
    this.back(0);
    this.release();
  }

  /** Runs on to this age, or as far as there is time; or goes back. True once it is there. */
  reach(age: number, until = Infinity): boolean {
    if (age < this.age) this.back(Math.max(...[...this.kept.keys()].filter((k) => k <= age)));
    while (this.age < age) {
      this.universe.run(this.volume);
      this.age++;
      if (this.age > 0 && this.age % LOOK === 0) {
        const { area } = this.universe;
        const shift = Math.round(middle(area)) + MIDDLE;
        for (let i = 0; i < SLICES; i++) this.sum[i] += area[(i + shift) % SLICES];
      }
      if (this.age >= 0 && this.age % KEEP === 0 && !this.kept.has(this.age))
        this.kept.set(this.age, { state: this.universe.save(), sum: this.sum.slice() });
      if (this.age === 0) this.release();
      if (performance.now() > until) break;
    }
    return this.age === age;
  }

  /** The mean of the areas over the run, or what they are now if it has only begun. */
  mean(): Float64Array {
    const looks = Math.floor(this.age / LOOK);
    return looks > 0 ? this.sum.map((x) => x / looks) : Float64Array.from(this.universe.area);
  }

  private release(): void {
    this.universe.hold(null);
    this.universe.couple({ k0: this.k0, k3: critical(this.k0) });
  }

  private back(age: number): void {
    const { state, sum } = this.kept.get(age)!;
    this.universe.load(state);
    this.sum = sum.slice();
    this.age = age;
  }
}
