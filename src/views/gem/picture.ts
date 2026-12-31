import { Vector3 } from 'three';
import { power, sure } from '../../app/format';
import type { Store } from '../../app/store';
import type { StateOf, ViewPicture } from '../../app/view';
import { handled, inSight, onBall } from '../../gpu/ball';
import { Eye } from '../../gpu/eye';
import { Pass } from '../../gpu/pass';
import type { Stage } from '../../gpu/stage';
import type { Vec3 } from '../../kernel/types';
import { Jewels } from '../../look/jewels';
import { inverse, move, whole } from '../../maths/lorentz';
import { remote } from '../../worker/remote';
import { Facets } from './facets';
import shader from './picture.glsl';
import { cutting, hull, volume, type Stone } from './stone';
import type { controls } from './view';
import type { Work } from './worker';

type S = StateOf<typeof controls>;

/** Most that one may come nearer: exp of this. */
const DEEP = 6;
/** Seconds in which a stone grows. */
const GROWING = 16;
/** What the stone swallows. */
const VEIL: Vec3 = [0.8, 0.42, 0.1];

export default function gem(stage: Stage, store: Store<S>): ViewPicture<S> {
  const eye = new Eye(0.23);
  eye.turn([-Math.PI / 2, 0.12, 5.6]);
  const facets = new Facets();
  const pass = new Pass(shader, {
    lens: { value: new Vector3() },
    ...eye.uniforms,
    facets: { value: facets.facets },
    cells: { value: facets.cells },
    lists: { value: facets.lists },
    veil: { value: new Vector3(...VEIL) },
    spread: { value: 0 },
    rings: { value: true },
  });
  const beads = new Jewels();
  const work = remote<Work>(
    new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
  );
  let s = store.get();
  let seen = whole(s.gaze);
  /** The stone as chance made it, and what is shown: corners in the same gauge, and as they are seen. */
  let made: Stone | null = null;
  let failed = '';
  let corners = new Float64Array();
  let faces: Stone['faces'] = [];
  let shown = new Float64Array();
  /** Which corner of the stone each of those shown is; the order in which they are cut, and from which each splits. */
  let names: number[] = [];
  let order: number[] = [];
  let parent: Int32Array;
  let growing = false;

  const ask = () => {
    const { corners: n, seed } = s;
    void work.ask('stoneOf', n, seed).then(
      (found) => {
        made = found;
        failed = '';
        ({ order, parent } = cutting(found.corners));
        build();
        stage.invalidate();
      },
      (e: Error) => {
        failed = e.message;
        stage.invalidate();
      },
    );
  };

  /** The corners that are cut already, with those that the hand has moved, and the hull of them all. */
  const build = () => {
    if (!made) return;
    const all = made.corners.slice();
    for (let k = 0; k + 2 < s.moved.length; k += 3) {
      const [i, z, angle] = s.moved.slice(k, k + 3);
      const r = Math.sqrt(1 - z * z);
      if (3 * i < all.length) all.set([r * Math.cos(angle), r * Math.sin(angle), z], 3 * i);
    }
    const n = all.length / 3;
    const count = 4 + s.cut * (n - 4);
    if (count === n) [corners, names] = [all, order.map((_, i) => i)];
    else {
      names = order.slice(0, Math.ceil(count));
      corners = new Float64Array(names.flatMap((i) => [...all.subarray(3 * i, 3 * i + 3)]));
      // The last one is still on its way from the corner from which it has split.
      const part = count % 1;
      if (part) {
        const [to, from] = [names.at(-1)!, parent[names.at(-1)!]];
        const p = [0, 1, 2].map(
          (k) => all[3 * from + k] + part * (all[3 * to + k] - all[3 * from + k]),
        );
        corners.set(p.map((x) => x / Math.hypot(...p)), corners.length - 3); // prettier-ignore
      }
    }
    faces = s.moved.length || count < n ? hull(corners) : made.faces;
    look();
  };
  const look = () => {
    if (!made) return;
    shown = move(seen, corners, new Float64Array(corners.length));
    facets.set(shown, faces);
  };

  const corner = (i: number): Vec3 => [shown[3 * i], shown[3 * i + 1], shown[3 * i + 2]];

  return {
    look: { curve: 'light', exposure: 1.25, halo: 0.07 },
    get busy() {
      return work.busy;
    },
    get urged() {
      return growing;
    },
    set(state, changed) {
      s = state;
      const has = (...names: (keyof S)[]) => names.some((n) => changed.has(n));
      pass.uniforms.rings.value = s.rings;
      if (has('gaze')) seen = whole(s.gaze);
      if (has('corners', 'seed')) {
        ask();
        // What the hand has done to one stone means nothing for another.
        if (!has('moved') && s.moved.length) store.set({ moved: [] });
      }

      if (has('moved', 'cut')) build();
      else if (has('gaze')) look();
    },
    step(dt) {
      if (!growing) return false;
      const cut = Math.min(1, s.cut + dt / GROWING);
      growing = cut < 1;
      store.set({ cut });
      return growing;
    },
    draw(frame) {
      const u = pass.uniforms;
      u.lens.value.copy(frame.lens);
      u.spread.value = 2 * ((0.5 + frame.sample * 0.6180339887498949) % 1) - 1;
      pass.draw(stage.renderer, frame.target);
      const list = [];
      for (let i = 0; i < shown.length / 3; i++) {
        const p = corner(i);
        if (!inSight(eye, p)) continue;
        const { x, y } = eye.project(p);
        let room = 1;
        for (let j = 0; j < shown.length / 3; j++) if (j !== i) { const q = corner(j); room = Math.min(room, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])); } // prettier-ignore
        list.push({ bead: 'gold' as const, at: [x, y] as const, radius: Math.min(0.012, 0.12 * room) }); // prettier-ignore
      }
      beads.show(list);
      beads.draw(stage.renderer, frame);
    },
    grab(at) {
      const places = Array.from({ length: shown.length / 3 }, (_, i) => corner(i)).map((p) => (inSight(eye, p) ? p : ([0, 0, 1e6] as Vec3))); // prettier-ignore
      const i = eye.nearest(at, places, 0.07);
      if (i < 0) return undefined;
      return (to) => {
        const p = move(inverse(seen), onBall(eye, to), [0, 0, 0]);
        const name = names[i];
        const rest = [];
        for (let k = 0; k < s.moved.length; k += 3) if (s.moved[k] !== name) rest.push(...s.moved.slice(k, k + 3)); // prettier-ignore
        store.set({ moved: [...rest, name, p[2], Math.atan2(p[1], p[0])].slice(-60) });
      };
    },
    act: {
      grow() {
        if (s.cut >= 1) store.set({ cut: 0 });
        growing = true;
      },
    },
    turn(right, up, factor) {
      store.set({ gaze: handled(eye, seen, right, up, factor, DEEP) });
    },
    facts() {
      if (!made) return [];
      const n = corners.length / 3;
      return [
        { name: 'Facets', value: String(faces.length), hint: 'Two for each corner, less four' },
        { name: 'Area of the skin', value: `${2 * (n - 2)}π`, hint: 'π for each facet: Gauss and Bonnet' }, // prettier-ignore
        { name: 'Volume of the stone', value: sure(volume(corners, faces), 5e-6), hint: 'In hyperbolic space of curvature −1' }, // prettier-ignore
        { name: 'Solver misses by', value: failed ? `not found: ${failed}` : power(Math.max(made.miss, 1e-16), 1), hint: 'The greatest error of a shift along an edge, against the surface that chance has chosen, before a corner is moved' }, // prettier-ignore
      ];
    },
    words: () =>
      `A cut stone of blue glass with ${faces.length} triangular facets and small beads of gold on its ${corners.length / 3} corners, all of them on one invisible sphere.${s.rings ? ' In each facet a golden circle is inlaid.' : ''}`,
    dispose() {
      work.dispose();
      facets.dispose();
      beads.dispose();
      pass.dispose();
    },
  };
}
