import { Matrix3, Matrix4, Vector2, Vector3, Vector4, type DataTexture } from 'three';
import type { Store } from '../../app/store';
import type { Fact, Figure, Point, StateOf, ViewPicture } from '../../app/view';
import { Eye } from '../../gpu/eye';
import { Pass } from '../../gpu/pass';
import type { Stage } from '../../gpu/stage';
import { floats } from '../../gpu/textures';
import type { Vec3, Vec4 } from '../../kernel/types';
import { centres } from '../../light/bps';
import { heaven, skyUniforms } from '../../look/sky';
import {
  area,
  arrange,
  cage,
  DYONS,
  molecule,
  pairing,
  REST,
  way,
  type Cage,
  type Company,
  type Hole,
} from '../../light/bps-holes';
import shader from './picture.glsl';
import type { controls } from './view';

type S = StateOf<typeof controls>;

/** Seconds become times of light across one mass: light goes round the ring in some seconds. */
const PACE = 9;
const NAMES = ['first', 'second', 'third', 'fourth', 'fifth'];
/** The colours of the holes in words and drawings. */
const COLOURS = ['#7ab8ff', '#ff8a70', '#74d6a5', '#c3a1ff', '#ffffff'];
/** Where a new hole appears. */
const NEW: Vec3[] = [
  [0, 0, 3],
  [0, 0, -3.2],
  [0, -3, 0.4],
];

/** The holes of a state; the length and the mass of the molecule are in units of its whole charges. */
export function holesOf(s: S): { holes: Hole[]; far: Vec4; distance?: number; mass?: number } {
  const at = (i: number) => s.holes.slice(4 * i, 4 * i + 3) as unknown as Vec3;
  if (s.charges === 'twisted') return molecule(at(0), at(1), s.axion);
  const holes = Array.from({ length: s.holes.length / 4 }, (_, i) => {
    const m = s.holes[4 * i + 3];
    return { at: at(i), charges: [m, 0, 0, m] as Vec4 };
  });
  return { holes, far: REST };
}

export default function company(stage: Stage, store: Store<S>): ViewPicture<S> {
  const eye = new Eye(0.36);
  const uniforms = {
    ...skyUniforms(stage),
    ...eye.uniforms,
    lens: { value: new Vector3() },
    centres: { value: Array.from({ length: 10 }, () => new Vector4()) },
    far: { value: new Vector4() },
    whole: { value: new Vector4() },
    sums: { value: new Vector2() },
    count: { value: 2 },
    glass: { value: new Vector3(0, 0, 1) },
    tint: { value: 0 },
    straight: { value: false },
    // Where this stands in the sky is our choice: the heart of the galaxy below on the left.
    heaven: { value: heaven([0.3, 0.75, 0.55], [-0.62, 0.02, 0.78]) },
    cage: { value: false },
    caught: { value: floats([[0]]) as DataTexture },
    box: { value: new Vector4() },
    ring: { value: new Vector3() },
    axes: { value: new Matrix3() },
    clock: { value: 0 },
  };
  const u = uniforms;
  const [resting, twisted] = [true, false].map(
    (still) => new Pass(`#define STILL ${still}\n${shader}`, uniforms),
  );
  let s = store.get();
  let c: Company;
  let held: ReturnType<typeof holesOf>;
  let ring: Cage | null = null;
  let sight: Point | null = null;

  const arranged = () => {
    held = holesOf(s);
    c = arrange(held.holes, held.far);
    const [a, b] = held.holes;
    const axis = new Vector3(...b.at).sub(new Vector3(...a.at));
    ring = c.still && c.count === 2 ? cage(a.charges[0], b.charges[0], axis.length()) : null;
    u.cage.value = ring !== null;
    if (ring) {
      u.caught.value.dispose();
      u.caught.value = floats(ring.share, Math.sqrt(ring.share.length));
      u.box.value.set(...ring.box);
      u.ring.value.set(...ring.ring, ring.most);
      const across = new Vector3(axis.z, axis.x, axis.y).cross(axis).normalize();
      const other = new Vector3().crossVectors(axis.normalize(), across);
      u.axes.value.setFromMatrix4(new Matrix4().makeBasis(across, other, axis));
    }
    u.count.value = c.count;
    u.far.value.set(...c.far);
    u.whole.value.set(...c.whole);
    u.sums.value.set(c.one, c.two);
    // Seen as a globe, a horizon is followed further down, until the other holes no longer matter.
    const reach = s.colours === 'hole' ? 0.15 : 1;
    held.holes.forEach((_, i) => {
      const [x, y, z, r] = centres[2 * i];
      u.centres.value[2 * i].set(x, y, z, reach * r);
      u.centres.value[2 * i + 1].set(...centres[2 * i + 1]);
    });
  };

  const path = (at: Point) => way(c, eye.place.toArray(), eye.ray(at).toArray());

  /** The place of the picture that lies under a place of the magnified one. */
  const under = ({ x, y }: Point): Point => {
    const { x: gx, y: gy, z } = u.glass.value;
    return { x: gx + (x - gx) * z, y: gy + (y - gy) * z };
  };

  return {
    look: { curve: 'light', exposure: 1, halo: 0.08 },
    set(state, changed) {
      s = state;
      eye.turn(s.camera);
      u.glass.value.set(s.place[0], s.place[1], 10 ** -s.magnify);
      u.tint.value = ['sky', 'hole', 'turns'].indexOf(s.colours);
      u.straight.value = s.straight;
      if (['holes', 'charges', 'axion', 'colours'].some((k) => changed.has(k as keyof S)))
        arranged();
      if (s.straight) sight = null;
    },
    step(dt) {
      u.clock.value += PACE * dt;
      return ring !== null && !s.straight;
    },
    draw(frame) {
      u.lens.value.copy(frame.lens);
      (c.still ? resting : twisted).draw(stage.renderer, frame.target);
    },
    act: {
      more() {
        const n = s.holes.length / 4;
        if (n < 5)
          store.set({
            charges: 'alike',
            holes: [...s.holes, ...NEW[n - 2], 1],
            last: [n],
            mass: 1,
          });
      },
      fewer() {
        const n = s.holes.length / 4;
        if (n > 2) store.set({ holes: s.holes.slice(0, -4), last: [0], mass: s.holes[3] });
      },
    },
    tap(at) {
      const place = under(at);
      const again =
        sight && Math.hypot(place.x - sight.x, place.y - sight.y) < 0.03 * u.glass.value.z;
      sight = again ? null : place;
      if (sight) store.set({ place: [sight.x, sight.y] });
    },
    grab(from) {
      if (s.magnify > 0) {
        const [gx, gy] = s.place;
        const k = u.glass.value.z / (1 - u.glass.value.z);
        return (near, to = near) =>
          store.set({ place: [gx - k * (to.x - from.x), gy - k * (to.y - from.y)] });
      }
      // A hole is taken by its shadow, whose size on the sky is about four masses.
      let i = -1;
      let least = 1;
      held.holes.forEach((h, k) => {
        const { x, y, depth } = eye.project(h.at);
        const size = Math.max(0.08, (3.6 * Math.sqrt(area(h.charges))) / (depth * eye.wide));
        const d = Math.hypot(x - from.x, y - from.y) / size;
        if (depth > 0 && d < least) [i, least] = [k, d];
      });
      if (i < 0) return undefined;
      const place = new Vector3(...held.holes[i].at);
      const off = eye.onto(from, place).sub(place);
      store.set({ last: [i], mass: s.holes[4 * i + 3] });
      const [a, b] = [0, 4].map((k) => new Vector3(...s.holes.slice(k, k + 3)));
      return (to) => {
        const now = eye.onto(to, place).sub(off);
        const holes = [...s.holes];
        if (s.charges === 'alike') holes.splice(4 * i, 3, ...now.toArray());
        else {
          // A molecule turns about its middle; the places that the holes would have without their bond turn too.
          const half = now.setLength((i ? 0.5 : -0.5) * a.distanceTo(b));
          const middle = a.clone().add(b).multiplyScalar(0.5);
          holes.splice(0, 3, ...middle.clone().sub(half).toArray());
          holes.splice(4, 3, ...middle.add(half).toArray());
        }
        store.set({ holes });
      };
    },
    figure: () => (sight ? drawing(path(sight).places, held.holes, eye) : null),
    facts() {
      const list: Fact[] = [];
      const tell = (name: string, value: string, hint: string) => list.push({ name, value, hint });
      const [first, second] = held.holes;
      if (held.distance !== undefined) {
        const [a, b] = DYONS;
        const all = a.map((x, k) => x + b[k]) as unknown as Vec4;
        const long = (Math.SQRT2 * held.distance).toFixed(1);
        tell(
          'Distance',
          `${long} Planck lengths`,
          'Set by the vacuum. Ten times the charges: ten times as far',
        );
        tell('Angular momentum', `${pairing(a, b)} ħ`, 'The same at every distance');
        tell('Entropy of the two', `${2 * (area(a) + area(b))} π`, 'Together');
        tell('Of one hole with all charges', `${2 * area(all)} π`, 'It has more');
      } else if (c.count === 2) {
        const far = Math.hypot(...first.at.map((x, k) => x - second.at[k]));
        tell('Distance', `${far.toFixed(3)} m`, 'In the flat space of the coordinates');
        if (ring) {
          tell(
            'Light circles for ever at',
            `${ring.ring[0].toFixed(3)} m`,
            'Radius of the golden ring',
          );
          tell('Once round in', `${(2 * Math.PI * ring.most).toFixed(1)} m`, 'By a clock far away');
        } else
          tell('Light circles for ever', 'nowhere', 'Equal holes must be 0.770 m to 1.089 m apart');
      }
      if (sight) {
        const { turned, end } = path(sight);
        const hole = `the ${NAMES[-1 - end]} hole`;
        tell(
          'This line of sight ends in',
          end > 0 ? 'the sky' : hole,
          'Where you touched the picture',
        );
        tell('after', `${turned.toFixed(2)} turns`, 'By how much its light has turned');
      }
      return list;
    },
    words() {
      const n = ['two', 'three', 'four', 'five'][c.count - 2];
      const what = c.still
        ? `${n[0].toUpperCase()}${n.slice(1)} charged black holes at rest`
        : 'Two black holes bound to a molecule by their twisted charges';
      return `${what} before the Milky Way, whose light bends round them; beside each shadow stand smaller shadows of the others.${ring ? ' Between the two hangs a golden ring of light that cannot leave.' : ''}`;
    },
    dispose() {
      for (const t of [u.planck, u.glowMap, u.starCells, u.starList, u.caught]) t.value.dispose();
      resting.dispose();
      twisted.dispose();
    },
  };
}

/** The way of a ray seen from above, that is from where the eye has its up: the eye is at the lower edge. */
function drawing(places: Vec3[], holes: Hole[], eye: Eye): Figure {
  const [w, h, unit] = [226, 180, 12];
  const from = (p: readonly number[]) => {
    const v = new Vector3(...(p as Vec3));
    return [w / 2 + unit * v.dot(eye.right), h / 2 + 14 + unit * v.dot(eye.ahead)] as const;
  };
  const disc = (at: Vec3, r: number) => {
    const [x, y] = from(at);
    const turn = (i: number) => (i * Math.PI) / 20;
    return Array.from(
      { length: 40 },
      (_, i) => [x + unit * r * Math.cos(turn(i)), y + unit * r * Math.sin(turn(i))] as const,
    );
  };
  return {
    title: 'The way of the light to your eye, from above',
    box: [w, h],
    lines: [
      ...holes.map(({ at }, i) => ({
        points: disc(at, centres[2 * i][3]),
        colour: COLOURS[i],
        fill: '#000',
        closed: true,
      })),
      { points: places.map(from), colour: '#e9c46a' },
    ],
  };
}
