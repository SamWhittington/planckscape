import { Vector3 } from 'three';
import { power, sure } from '../../app/format';
import type { Store } from '../../app/store';
import type { Fact, Figure, Point, StateOf, ViewPicture } from '../../app/view';
import { Eye } from '../../gpu/eye';
import type { Stage } from '../../gpu/stage';
import { Bodies, GOLD, type Paint } from '../../look/bodies';
import { Film, KICK, LONG } from './film';
import { closed, edgesOf, grown, solid, swing, type Solid } from './kernel';
import { edges as rims, faces, studs } from './stone';
import type { controls } from './view';

type S = StateOf<typeof controls>;
/** How much time of the grain passes in a second. */
const PACE = 1.6;
/** Time for the film in one frame (ms), while it plays and while one waits for it. */
const SPARE = { playing: 6, waiting: 24 };
/** No corner is drawn further from the middle than this. */
const FIT = 1.62;
const STUD = 0.034;
const STONE: Paint = { front: [0.016, 0.085, 0.24], rough: 0.4, coat: 1 };
const TWIN: Paint = { front: [0.22, 0.5, 1], rough: 0.35, glow: 0.55 };

/** The grain that a state begins with. */
export const startOf = (s: Pick<S, 'faces' | 'seed' | 'shape'>): Solid =>
  (s.shape.length ? solid(s.shape) : null) ?? grown(s.faces, s.seed[0]);

export default function grain(stage: Stage, store: Store<S>): ViewPicture<S> {
  const eye = new Eye(0.3);
  const bodies = new Bodies(stage, eye);
  let s = store.get();
  let film = new Film(startOf(s));
  let now = film.at(0);
  /** Of the same skin all grains are drawn, but long ones smaller, so that they fit. */
  const scale = () => {
    const even = 1 / Math.sqrt(film.start.centres.length / (4 * Math.PI));
    const all = [now.own, ...(s.twin ? [now.twin] : [])].flatMap((g) => g.corners.flat());
    const far = Math.max(...all.map((p) => Math.hypot(...p)));
    return even / (1 + ((far * even) / FIT) ** 8) ** (1 / 8);
  };
  const stone = bodies.add(faces(now.own, 1, 0), STONE);
  const wires = bodies.add(rims(now.own, 1, 0.02), { ...GOLD, rough: 0.3 });
  const inlay = bodies.add(studs(now.own, 1, 0.04), { ...GOLD, rough: 0.3 });
  const twin = bodies.add(rims(now.twin, 1, 0.02), TWIN);
  let held = false;

  const show = () => {
    now = film.at(s.time);
    const size = scale();
    stone.shape = faces(now.own, size, 0.9 * STUD);
    wires.shape = rims(now.own, size, 0.021);
    inlay.shape = studs(now.own, size, STUD);
    twin.visible = s.twin;
    if (s.twin) twin.shape = rims(now.twin, size, 0.0095);
  };
  /** Which face is seen at a place of the picture, and where on it. */
  const touch = (at: Point): { face: number; place: Vector3 } | null => {
    const [d, from, size] = [eye.ray(at), eye.place, scale()];
    let found: { face: number; place: Vector3; far: number } | null = null;
    now.own.corners.forEach((ring, face) => {
      const n = new Vector3(...now.own.areas.slice(3 * face, 3 * face + 3)).normalize();
      if (n.dot(d) >= 0) return;
      const far = (now.own.heights[face] * size - from.dot(n)) / n.dot(d);
      const place = from.clone().addScaledVector(d, far);
      const inside = ring.every((p, k) => {
        const a = new Vector3(...p).multiplyScalar(size);
        const b = new Vector3(...ring[(k + 1) % ring.length]).multiplyScalar(size);
        return b.sub(a).cross(place.clone().sub(a)).dot(n) > -1e-6;
      });
      if (inside && (!found || far < found.far)) found = { face, place, far };
    });
    return found;
  };

  return {
    look: { curve: 'paint', exposure: 1.1, halo: 0.06 },
    bodies: true,
    get busy() {
      return !film.reach(s.time, 0);
    },
    set(state, changed) {
      s = state;
      eye.turn(s.camera);
      if (['faces', 'seed', 'shape'].some((k) => changed.has(k as keyof S)))
        film = new Film(startOf(s));
      if (changed.size > 1 || !changed.has('camera')) {
        film.reach(s.time, SPARE.playing);
        show();
      }
    },
    step(dt) {
      if (held) return false;
      let time = s.time + PACE * dt;
      if (!film.reach(time, SPARE.playing)) time = Math.max(s.time, film.at(time).time);
      // The film ends, and the next begins where the grain is now.
      if (time >= LONG || film.at(time).time < time - 1e-6)
        store.set({ shape: [...film.at(time).own.areas], time: 0 });
      else store.set({ time });
      return true;
    },
    draw(frame) {
      if (now.time < s.time - 1e-9) {
        if (!film.reach(s.time, SPARE.waiting)) stage.invalidate();
        show();
      }
      bodies.draw(frame);
    },
    grab(at) {
      const first = touch(at);
      if (!first) return undefined;
      held = true;
      const { areas, centres } = now.own;
      const sizes = centres.map((_, i) => Math.hypot(...areas.slice(3 * i, 3 * i + 3)));
      const { face, place } = first;
      const normal = new Vector3(...areas.slice(3 * face, 3 * face + 3));
      return (to) => {
        // The place on the face stays under the hand: the face turns about the centre of the grain.
        const d = eye.ray(to);
        const along = -eye.place.dot(d);
        const nearest = eye.place.clone().addScaledVector(d, along);
        const deep = Math.sqrt(Math.max(0, place.lengthSq() - nearest.lengthSq()));
        const goal = nearest.addScaledVector(d, -deep).normalize();
        const from = place.clone().normalize();
        const axis = from.clone().cross(goal);
        const angle = Math.atan2(axis.length(), from.dot(goal));
        if (angle > 1e-9) axis.normalize();
        const turned = normal.clone().applyAxisAngle(axis, angle);
        const shape = closed(areas.flatMap((x, i) => (Math.floor(i / 3) === face ? (i % 3 ? [] : turned.toArray()) : [x])), sizes, face); // prettier-ignore
        // Where the others cannot make room any more, the face stays where it was.
        if (shape && solid(shape)) store.set({ shape, time: 0 });
      };
    },
    drop() {
      held = false;
      stage.invalidate();
    },
    act: {
      another: () => store.set({ seed: [(s.seed[0] % 999) + 1], shape: [], time: 0 }),
      again: () => store.set({ time: 0 }),
    },
    facts() {
      const { own, step } = now;
      const drift = Math.abs(own.volume - film.start.volume);
      const edges = edgesOf(own);
      const [gap, fold] = [film.gaps[step], film.fold(step)];
      const list: Fact[] = [
        {
          name: 'Volume',
          value: sure(own.volume, Math.max(drift, 1e-9)),
          hint: 'In units in which each face has the area 1',
        },
        {
          name: 'It has changed by',
          value: drift < 1e-12 ? 'less than 10⁻¹²' : power(drift, 1),
          hint: 'Since the start: the error of this computation',
        },
        {
          name: 'Edges and corners',
          value: `${edges} and ${edges - own.centres.length + 2}`,
          hint: 'By Euler’s formula',
        },
        {
          name: 'Edges that were swapped',
          value: String(film.flips[step]),
          hint: 'So often one has shrunk to nothing and another has come in its place',
        },
      ];
      if (own.centres.length === 4)
        list.push({
          name: 'Back where it was every',
          value: sure(swing(film.start.volume), 5e-4),
          hint: 'By an integral of the kind that quantises the volume',
        });
      else
        list.push(
          {
            name: 'The twin is away by',
            value: gap < 0.01 ? power(gap, 2) : gap.toFixed(2),
            hint: 'It began at 10⁻⁶',
          },
          {
            name: 'That grows by e in',
            value: fold > 0 ? sure(fold, 0.05) : '–',
            hint: 'The inverse of this is an estimate of the Lyapunov exponent, along this stretch',
          },
        );
      return list;
    },
    figure: () => parting(film, now.step),
    words() {
      const { own } = now;
      return `A polished stone with ${own.centres.length} flat faces of equal area in blue enamel and golden edges${s.twin ? ', with the thin blue edges of a twin that began almost alike' : ''}. Its volume is ${own.volume.toFixed(4)}, and its edges have been swapped ${film.flips[now.step]} times.`;
    },
    dispose: () => bodies.dispose(),
  };
}

/** How the twins part: their distance by powers of ten, as time goes on. */
function parting(film: Film, step: number): Figure {
  const [wide, high] = [220, 118];
  const [left, right, low, top] = [34, 212, 14, 104];
  const x = (t: number) => left + ((right - left) * t) / LONG;
  const y = (d: number) => low + ((top - low) * (Math.log10(Math.max(d, KICK / 2)) + 6.4)) / 7.4;
  const line = film.gaps.slice(0, step + 1).map((d, i) => [x(film.times(i)), y(d)] as const);
  const last = line.at(-1)!;
  return {
    title: 'How far the twin has strayed, by powers of ten, and time',
    box: [wide, high],
    lines: [
      ...[1e-6, 1e-3, 1].map((d) => ({ points: [[left, y(d)], [right, y(d)]] as const, colour: '#8a94a8', faint: true })), // prettier-ignore
      { points: line.filter((_, i) => i % 4 === 0 || i === step), colour: '#7ab8ff' },
      {
        points: Array.from({ length: 12 }, (_, i) => [last[0] + 2.4 * Math.cos((i * Math.PI) / 6), last[1] + 2.4 * Math.sin((i * Math.PI) / 6)] as const), // prettier-ignore
        colour: '#7ab8ff',
        fill: '#7ab8ff',
        closed: true,
      },
    ],
    words: [
      { at: [4, y(1) - 4], text: '1' },
      { at: [4, y(1e-3) - 4], text: '10⁻³' },
      { at: [4, y(1e-6) - 4], text: '10⁻⁶' },
      { at: [left, 1], text: '0' },
      { at: [right - 12, 1], text: '60' },
    ],
  };
}
