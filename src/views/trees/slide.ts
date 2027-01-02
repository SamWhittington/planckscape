import { Heap } from '../../maths/heap';
import { move, times, type Lorentz } from '../../maths/lorentz';
import {
  busiest,
  marks,
  middleOf,
  network,
  tile,
  turnedTo,
  ways,
  type Contact,
  type Tiling,
} from './smith';
import type { Sphere } from './worker';

/** How fast a contact is drawn along its way (per second), as by the springs of maths/spring.ts; and what way is none (radians). */
const PULL = 12;
const NONE = 1e-3;
/** What it costs to go along a wire, however small its square is (radians). */
const STEP = 0.002;
/** And what it costs to come where the other contact is, or is to pass: there the battery would have no resistance before it. */
const AWAY = 9;

/** A sphere with its tiling for the contacts as they are, its map turning it as the first tiling of this sphere was. */
export interface Seen extends Sphere, ReturnType<typeof ways>, Tiling {
  /** The middle of the side at which a vertex lies. */
  middle(vertex: number): number;
}

/** A contact on its way: it has left the vertex `here`, and has gone so far along the first of the wires before it. */
interface Pole {
  here: number;
  ahead: { edge: number; to: number; long: number }[];
  part: number;
  /** In radians per second. It gathers way, and does not leap when its goal does. */
  speed: number;
}

/**
 * The contacts of the battery slide along the wires of the network, each to the vertex where it is to be. One that touches a wire
 * between its ends divides it in two, whose resistances add up to that of the whole: their squares become rectangles, and all others
 * remain squares. So every picture on the way is an exact tiling too, without gaps, and nothing ever jumps.
 */
export class Slide {
  private sphere: Sphere | null = null;
  private net: ReturnType<typeof network> | null = null;
  private poles: [Pole, Pole] | null = null;
  private goal: [number, number] = [0, 0];
  private shown: Seen | null = null;
  /** The boost to the middle for the last tiling: the next is not far from it. */
  private centre: Lorentz | undefined;
  private steps: (ReturnType<typeof ways> & { root: number }) | null = null;
  private far = false;

  get seen(): Seen | null {
    return this.shown;
  }
  get moving(): boolean {
    return this.poles?.some((p) => p.ahead.length > 0) ?? false;
  }

  /** The wires along which the first contact has still to go. */
  get ahead(): number[] {
    return this.poles?.[0].ahead.map(({ edge }) => edge) ?? [];
  }

  /** The vertices by which each contact still goes: the last that it touched, and those to come. */
  get routes(): number[][] {
    return this.poles?.map(({ here, ahead }) => [here, ...ahead.map(({ to }) => to)]) ?? [];
  }

  /** Another sphere, whose battery touches it at these times of the walk. */
  to(sphere: Sphere, times: readonly number[]): void {
    this.sphere = sphere;
    this.net = network(sphere);
    this.centre = undefined;
    this.steps = null;
    this.goal = this.touched(times);
    this.stop();
  }

  /** The battery is to touch the sphere at other times of the walk. */
  aim(times: readonly number[]): void {
    if (!this.sphere || !this.poles) return;
    this.goal = this.touched(times);
    this.poles.forEach((_, i) => this.lead(i));
  }

  /** Whether the steps from the first pole are wanted: to count them takes a while. */
  set distances(on: boolean) {
    if (on === this.far) return;
    this.far = on;
    if (this.shown) this.pose();
  }

  step(dt: number): void {
    for (const pole of this.poles ?? []) {
      const all = pole.ahead.reduce((sum, { long }) => sum + long, 0);
      const left = all - (pole.ahead[0]?.long ?? 0) * pole.part;
      const both = PULL * left - pole.speed;
      const fade = Math.exp(-PULL * dt);
      const then = (left + both * dt) * fade;
      pole.speed = Math.max(0, (pole.speed + PULL * both * dt) * fade);
      let way = then < NONE ? Infinity : left - then;
      while (pole.ahead.length) {
        const [{ long, to }] = pole.ahead;
        const rest = (1 - pole.part) * long;
        if (way < rest) {
          pole.part += way / long;
          break;
        }
        way -= rest;
        pole.ahead.shift();
        [pole.here, pole.part] = [to, 0];
      }
    }
    this.pose();
  }
  /** At once to where the contacts are to be. */
  stop(): void {
    this.poles = this.goal.map((here) => ({ here, ahead: [], part: 0, speed: 0 })) as unknown as [Pole, Pole]; // prettier-ignore
    this.pose();
  }

  private touched([a, b]: readonly number[]): [number, number] {
    const [low, high] = [busiest(this.sphere!, a), busiest(this.sphere!, b)];
    return [low, high === low ? (low ? 0 : 1) : high];
  }

  /** Finds the shortest way along the wires from a contact to a vertex (Dijkstra 1959), by the sizes of their squares on the ball. */
  private lead(i: number): void {
    const [pole, other, goal] = [this.poles![i], this.poles![1 - i], this.goal[i]];
    const { start, to, edge } = this.net!;
    const { places: P, map, sizes } = this.shown!;
    const [a, b] = [0, 3].map((i) => [...move(map, [0, 0, -1, 0, 0, 1], [0, 0, 0, 0, 0, 0])].slice(i, i + 3)); // prettier-ignore
    const span = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const long = (e: number) => {
      const far = (p: number[]) => Math.hypot(P[3 * e] - p[0], P[3 * e + 1] - p[1], P[3 * e + 2] - p[2]); // prettier-ignore
      return STEP + (sizes[e] * far(a) * far(b)) / span;
    };
    const first = pole.ahead[0];
    if (!first && pole.here === goal) return;
    const shun = new Set([...this.routes[1 - i], this.goal[1 - i]]);
    const taken = new Set(other.ahead.map((n) => n.edge));
    // From the goal back, until both ends of the wire that is touched are reached.
    const wanted = new Set(first ? [pole.here, first.to] : [pole.here]);
    const way = new Map([[goal, 0]]);
    const next = new Map<number, { edge: number; to: number; long: number }>();
    const done = new Set<number>();
    const heap = new Heap();
    heap.add(goal, 0);
    for (let v = heap.take(); v >= 0 && wanted.size; v = heap.take()) {
      if (done.has(v)) continue;
      done.add(v);
      wanted.delete(v);
      for (let k = start[v]; k < start[v + 1]; k++) {
        // The wire that is touched is left at one of its ends: which, is found below.
        if (to[k] === v || edge[k] === first?.edge) continue;
        const [w, l] = [to[k], long(edge[k])];
        const all = way.get(v)! + l + (shun.has(w) || taken.has(edge[k]) ? AWAY : 0);
        if (all >= (way.get(w) ?? Infinity)) continue;
        way.set(w, all);
        next.set(w, { edge: edge[k], to: v, long: l });
        heap.add(w, -all);
      }
    }
    const rest = (v: number) => {
      const list = [];
      for (let n = next.get(v); v !== goal && n; n = next.get(v)) {
        list.push(n);
        v = n.to;
        if (v === goal) break;
      }
      return list;
    };
    if (!first) return void (pole.ahead = rest(pole.here));
    const from = (v: number) => way.get(v) ?? Infinity;
    const on = (1 - pole.part) * first.long + from(first.to);
    const back = pole.part * first.long + from(pole.here);
    if (on <= back) return void (pole.ahead = [first, ...rest(first.to)]);
    pole.ahead = [{ ...first, to: pole.here }, ...rest(pole.here)];
    pole.here = first.to;
    pole.part = 1 - pole.part;
  }

  private pose(): void {
    const s = this.sphere!;
    const net = this.net!;
    const contacts = this.poles!.map(({ here, ahead, part }): Contact => {
      if (!part) return here;
      const { edge } = ahead[0];
      return { edge, part: s.from[edge] === here ? part : 1 - part };
    }) as [Contact, Contact];
    // At rest nothing depends on the way there.
    const tiling = tile(s, contacts, this.moving ? this.centre : undefined, s.grid);
    this.centre = tiling.map;
    const some = marks(tiling.places);
    const map = times(turnedTo(move(this.centre, some, some), s.reference), this.centre);
    move(map, tiling.places, tiling.places);
    const [low] = this.poles!;
    if (!this.steps || (this.far && this.steps.root !== low.here))
      this.steps = { ...ways(s, low.here), root: low.here };
    this.shown = {
      ...s,
      ...tiling,
      ...this.steps,
      map,
      middle: (v) => middleOf(s, tiling, net.edge.subarray(net.start[v], net.start[v + 1]), v),
    };
  }
}
