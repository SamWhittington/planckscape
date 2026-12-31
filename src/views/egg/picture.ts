import { DataTexture, DataUtils, HalfFloatType, LinearFilter, Matrix2, RGBAFormat } from 'three';
import { Vector2, Vector3, Vector4 } from 'three';
import type { Store } from '../../app/store';
import type { Point, StateOf, ViewPicture } from '../../app/view';
import { Eye } from '../../gpu/eye';
import { Pass } from '../../gpu/pass';
import type { Stage } from '../../gpu/stage';
import type { Vec2, Vec3, Vec4 } from '../../kernel/types';
import { amplitudes, levelState, show, steps } from '../../recoupling/coherent';
import { ladder, ratio, states } from '../../recoupling/likeness';
import { grain } from '../../recoupling/grain';
import { heights, sixJs, volume, type Four } from '../../recoupling/node';
import { wave } from '../../recoupling/regge';
import { pierce, square } from '../../recoupling/shapes';
import { arc, chord, Shapes, times, type Plan } from '../../recoupling/space';
import { water } from '../../recoupling/waves';
import shader from './picture.glsl';
import type { controls } from './view';

type S = StateOf<typeof controls>;

/** In units of space: the radius of the egg's shadow, half the egg's height, and where its middle floats. */
const WIDE = 0.62;
const HIGH = 0.52;
const FLOAT = 0.98;
/** What glows on the egg, in the colours of the text, as linear light: a shape, a volume, two angles. */
type Colour = [number, number, number];
const TINTS: Record<S['sharp'], Colour[]> = {
  shape: [[0.41, 1, 0.76]],
  volume: [[1, 0.49, 0.06]],
  angles: [
    [1, 0.17, 0.09],
    [0.29, 0.22, 1],
  ],
};

export default function egg(stage: Stage, store: Store<S>): ViewPicture<S> {
  const eye = new Eye(0.2);
  const pass = new Pass(shader, {
    lens: { value: new Vector3() },
    ...eye.uniforms,
    facing: { value: new Vector2() },
    centre: { value: new Vector3(0, 0, FLOAT) },
    squares: { value: new Vector4() },
    areas: { value: new Vector4() },
    bent: { value: 0 },
    floorTo: { value: new Matrix2() },
    middle: { value: new Vector2() },
    egg: { value: new Vector3() },
    rings: { value: new Float32Array(32) },
    ringCount: { value: 0 },
    ringWide: { value: 0 },
    sea: { value: null as DataTexture | null },
    seaAt: { value: new Vector4() },
    swell: { value: new Vector3() },
    parts: { value: 0 },
    ladder: { value: new Float32Array(256) },
    states: { value: new Float32Array(256) },
    tints: { value: [new Vector3(), new Vector3()] },
    white: { value: 0 },
    point: { value: new Vector3() },
    faces: { value: new Float32Array(16) },
    grainAt: { value: new Vector3() },
    grainSize: { value: new Vector2() },
  });
  const u = pass.uniforms;
  let s = store.get();
  // The surface is drawn in units of the mean area; the spins and the level belong to whole units.
  let node: Four;
  let mean = 1;
  let level = Infinity;
  let shapes: Shapes;
  let plan: Plan;
  let table: ReturnType<typeof sixJs>;
  let levels: number[];
  let place: Vec3 = [0, 0, 0];
  let closes = true;

  /** The surface, its rings and its shadow. */
  const body = () => {
    node = [s.a, s.b, s.c, s.d];
    const areas = node.map((j) => j + 0.5);
    mean = areas.reduce((x, y) => x + y) / 4;
    // The greatest curvature: the largest face covers a quarter of its sphere.
    level = s.lambda > 0 ? Math.round((4 * Math.max(...areas)) / s.lambda) : Infinity;
    shapes = new Shapes(areas.map((a) => a / mean) as unknown as Four, level / mean);
    u.squares.value.set(...shapes.squares);
    u.areas.value.set(...shapes.areas);
    u.bent.value = shapes.e;
    plan = shapes.plan(WIDE);
    u.floorTo.value.set(...plan.toShape);
    u.middle.value.set(...plan.middle);
    u.egg.value.set(FLOAT, shapes.top / HIGH, Math.hypot(WIDE, HIGH));
    levels = heights(node, level);
    u.rings.value.set(levels.map((q) => q / mean ** 3));
    u.ringCount.value = levels.length;
    const gaps = levels
      .map((q, i) => (levels[i + 1] ?? -q) || q)
      .map((q, i) => levels[i] - q || Infinity);
    u.ringWide.value = Math.min(0.0062, (0.17 * Math.min(...gaps)) / mean ** 3 / u.egg.value.y);
  };

  /** The waves: the 6j symbols of these spins, or what Ponzano and Regge say of them. */
  const sea = () => {
    table = sixJs(node, level);
    const { ks, ls, all } = table;
    const shown = s.regge
      ? Float64Array.from(all, (_, i) => regge(ks[i % ks.length], ls[Math.floor(i / ks.length)]))
      : all;
    const fine = ks.length > 40 ? 5 : 8;
    const w = water(shown, ks.length, fine);
    u.sea.value?.dispose();
    const t = new DataTexture(
      Uint16Array.from(w.data, DataUtils.toHalfFloat),
      w.width,
      w.height,
      RGBAFormat,
      HalfFloatType,
    );
    t.minFilter = t.magFilter = LinearFilter;
    t.needsUpdate = true;
    u.sea.value = t;
    u.seaAt.value.set(ks[0] - 1, ls[0] - 1, w.width / fine, w.height / fine);
    const most = all.reduce((x, y) => Math.max(x, Math.abs(y)), 0);
    // Water does not stand steeper than this.
    u.swell.value.set(0.62 / (ks.length + 2) / most, mean, most);
  };
  const regge = (k: number, l: number) => {
    const [P, S] = [k, l].map((j) => chord((j + 0.5) / mean, shapes.r));
    return wave(node, k, l, square(P, S, shapes.squares, shapes.e)[0] * mean ** 6, level);
  };
  /** The entry of the table under the point. */
  const under = () => {
    const { ks, ls, all } = table;
    const near = (list: number[], X: number) => {
      const i = Math.round(arc(X, shapes.r) * mean - 0.5 - list[0]);
      return Math.min(list.length - 1, Math.max(0, i));
    };
    const [i, j] = [near(ls, place[1]), near(ks, place[0])];
    return { i, j, k: ks[j], l: ls[i], value: all[i * ks.length + j] };
  };

  /** The point on the egg, its grain, and the quantum state that belongs to it. */
  const point = () => {
    const [low, high] = shapes.ends;
    let p = low + (high - low) * Math.min(0.999, Math.max(0.001, s.shape[0]));
    let turn = s.shape[1];
    place = shapes.place(p, turn);
    if (s.sharp === 'angles' && level === Infinity) {
      // Two sharp angles belong to whole spins: their belts cross above a spark.
      const { k, l } = under();
      const [P, S] = [k, l].map((j) => ((j + 0.5) / mean) ** 2);
      const q = Math.sqrt(Math.max(0, square(P, S, shapes.squares, 0)[0]));
      place = [P, S, Math.sign(turn || 1) * q];
      [p, turn] = shapes.read(place);
    }
    const at = times(plan.toFloor, place[0] - u.middle.value.x, place[1] - u.middle.value.y);
    u.point.value.set(...at, FLOAT + place[2] / u.egg.value.y);
    const g = grain(node.map((j) => j + 0.5) as unknown as Four, p * mean, turn, level);
    closes = g !== null;
    g?.faces.forEach((f, i) => u.faces.value.set(f, 4 * i));
    const far = g ? Math.max(...g.corners.map((c) => Math.hypot(...c))) : 1;
    u.grainSize.value.set(g ? Math.min(0.38 / Math.sqrt(mean), 0.45 / far) : 0, g?.k ?? 0);
  };
  const nearest = (q: number) =>
    levels.reduce((x, y) =>
      Math.abs(volume(y) - volume(q)) < Math.abs(volume(x) - volume(q)) ? y : x,
    );
  const glow = () => {
    const { ks, all } = table;
    u.parts.value = level === Infinity ? ks.length : 0;
    if (level < Infinity) return;
    const { i, j } = under();
    const both = {
      shape: () => [
        amplitudes(ratio(...place, shapes.areas as unknown as Vec4), steps(node, ks.length)),
        [],
      ],
      volume: () => [levelState(node, Math.sign(place[2]) * nearest(size())), []],
      angles: () => [
        ks.map((_, n): Vec2 => [Number(n === j), 0]),
        ks.map((_, n): Vec2 => [all[i * ks.length + n], 0]),
      ],
    }[s.sharp]();
    // Each state is shown as bright as it can be: the scale is its likeliest shape.
    const most = show(node, shapes, both[0], both[1]);
    ladder.forEach((v, n) => u.ladder.value.set(v, 4 * n));
    states.forEach((v, n) => u.states.value.set(v, 4 * n));
    u.white.value = s.sharp === 'shape' ? 0.9 : 0;
    TINTS[s.sharp].forEach((c, m) => u.tints.value[m].set(...c).divideScalar(most[m]));
  };
  /** The height of the point above the shore, in the units of the spins. */
  const size = () => Math.abs(place[2]) * mean ** 3;

  const look = () => {
    const [azimuth] = s.camera;
    const right = new Vector3(-Math.sin(azimuth), Math.cos(azimuth), 0);
    const near = new Vector3(Math.cos(azimuth), Math.sin(azimuth), 0);
    eye.target.copy(right).multiplyScalar(0.36).setZ(0.68);
    eye.turn(s.camera);
    u.facing.value.set(-near.x, -near.y);
    // The grain floats beside the egg, on the right of the eye wherever that is.
    u.grainAt.value.copy(right).multiplyScalar(1.02).addScaledVector(near, 0.3).setZ(0.72);
  };

  /** The place on the egg that is seen at a place of the picture. */
  const touched = (to: Point): Vec3 | null => {
    const way = eye.ray(to);
    const from = eye.place.clone().sub(u.centre.value);
    from.addScaledVector(way, -from.dot(way));
    const [x, y] = times(plan.toShape, from.x, from.y);
    const [P, S] = plan.middle;
    const a: Vec3 = [x + P, y + S, from.z * u.egg.value.y];
    const b: Vec3 = [...times(plan.toShape, way.x, way.y), way.z * u.egg.value.y];
    const [t, end] = pierce(a, b, shapes.squares, shapes.e, u.egg.value.z);
    return t > end ? null : [a[0] + t * b[0], a[1] + t * b[1], a[2] + t * b[2]];
  };

  return {
    look: { curve: 'paint', exposure: 1.1, halo: 0.05 },
    set(state, changed) {
      s = state;
      const has = (...names: (keyof S)[]) => names.some((n) => changed.has(n));
      const spins = has('a', 'b', 'c', 'd', 'lambda');
      if (spins) body();
      if (spins || has('regge')) sea();
      if (spins || has('shape', 'sharp')) point();
      if (spins || has('shape', 'sharp')) glow();
      look();
    },
    draw(frame) {
      u.lens.value.copy(frame.lens);
      pass.draw(stage.renderer, frame.target);
    },
    grab(at) {
      if (!touched(at)) return undefined;
      return (to) => {
        const x = touched(to);
        if (!x) return;
        const [p, turn] = shapes.read(x);
        const [low, high] = shapes.ends;
        store.set({ shape: [(p - low) / (high - low), turn] });
      };
    },
    facts() {
      const { k, l, value } = under();
      const root = Math.sqrt((2 * k + 1) * (2 * l + 1));
      const digits = (x: number) => x.toPrecision(6).replace('-', '−');
      const space = place[2] > 0 ? 'in a sphere' : 'in hyperbolic space';
      const pairs = [
        'Spins of the pairs',
        `${k}, ${l}`,
        'Of faces one and two, and of two and three: the spark nearest to the thread',
      ];
      const list =
        level === Infinity
          ? [
              [
                'Volume of this shape',
                volume(size()).toFixed(4),
                'In units of (8πγ) to the power 3/2 and Planck volumes',
              ],
              [
                'Nearest that is allowed',
                volume(nearest(size())).toFixed(6),
                'An eigenvalue of the volume operator',
              ],
              pairs,
              ['6j symbol there', digits(value / root), 'Computed to 13 digits'],
              ['Ponzano and Regge', digits(regge(k, l) / root), 'Their formula for large spins'],
            ]
          : [
              [
                'Level r',
                String(level),
                'q = exp(iπ/r); the cosmological constant is 12π/r, over 8πγ Planck areas',
              ],
              [
                'This grain',
                closes ? space : 'does not close',
                'The four rotations around its faces decide which',
              ],
              pairs,
            ];
      return list.map(([name, value, hint]) => ({ name, value, hint }));
    },
    words: () =>
      `An egg of green enamel with ${2 * levels.length - Number(levels.at(-1) === 0)} rings of gold floats over a dark sea. It holds all shapes of a tetrahedron whose faces have the spins ${node.join(', ')}; beside it hangs the tetrahedron at its glowing point.`,
    dispose() {
      u.sea.value?.dispose();
      pass.dispose();
    },
  };
}
