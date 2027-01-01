import {
  AdditiveBlending,
  BufferAttribute,
  GLSL3,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  RawShaderMaterial,
  Scene,
  Vector2,
  Vector3,
  type IUniform,
} from 'three';
import { sure } from '../../app/format';
import type { Store } from '../../app/store';
import type { Figure, Point, StateOf, ViewPicture } from '../../app/view';
import { Eye } from '../../gpu/eye';
import { Pass } from '../../gpu/pass';
import type { Frame, Stage } from '../../gpu/stage';
import backdrop from '../../look/backdrop.glsl';
import beadShader from './bead.glsl';
import beadVertex from './bead.vert.glsl';
import { before, empty, lattice, links, seen, thrown, type Atom } from './cloud';
import lineShader from './line.glsl';
import lineVertex from './line.vert.glsl';
import { ATOMS, FREEZE, Order } from './order';
import type { controls } from './view';

type S = StateOf<typeof controls>;
/** The diamonds reach so far in u and v; drawn, their corners lie at the distance 1 from the middle. */
const SIZE = 11;
/** Attempts to change the order: all of them, and as many in one frame. */
export const ALL = 480_000;
const MOST = 1500;
/** Without a card a frame costs so much that attempts go on for this long before the next one (ms). */
const LONG = 250;
const SECONDS = 9;
const AREA = 3;
/** Kinds of beads: any, chosen, after and before it; then the layers of an order. */
const PAINTS = [
  [0.62, 0.6, 0.56],
  [1, 0.62, 0.16],
  [0.95, 0.42, 0.1],
  [0.08, 0.26, 0.8],
].map((c) => new Vector3(...c));
const LAYERS = [
  [0.06, 0.2, 0.72],
  [0.1, 0.5, 0.62],
  [0.62, 0.6, 0.56],
  [0.9, 0.55, 0.16],
  [0.82, 0.2, 0.08],
  [0.45, 0.06, 0.12],
].map((c) => new Vector3(...c));
const GOLD = [0.5, 0.33, 0.09];

/** On the glass time runs away from the eye, and light at 45 degrees. */
const place = ([u, v]: Atom, size: number): [number, number] => [
  (u - v) / (2 * size),
  (u + v) / (2 * size),
];

export default function atoms(stage: Stage, store: Store<S>): ViewPicture<S> {
  const eye = new Eye(0.3);
  const night = new Pass(backdrop, { lens: { value: new Vector3() } });
  const quad = new BufferAttribute(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2);
  const geometry = (names: string[]) => {
    const g = new InstancedBufferGeometry();
    g.setAttribute('corner', quad);
    g.setIndex([0, 1, 2, 1, 3, 2]);
    for (const n of names)
      g.setAttribute(n, new InstancedBufferAttribute(new Float32Array(4 * 2600), 4));
    return g;
  };
  const scene = new Scene();
  const paints = { value: PAINTS.concat(PAINTS.slice(0, 2)) };
  const below = { value: 1 };
  const pixel = { value: new Vector2() };
  const add = (
    g: InstancedBufferGeometry,
    vertexShader: string,
    fragmentShader: string,
    uniforms: Record<string, IUniform>,
    glow: boolean,
  ) => {
    const mesh = new Mesh(
      g,
      new RawShaderMaterial({
        glslVersion: GLSL3,
        vertexShader,
        fragmentShader,
        uniforms,
        side: 2,
        ...(glow && { blending: AdditiveBlending, depthWrite: false, transparent: true }),
      }),
    );
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  };
  const beads = add(geometry(['atom']), beadVertex, beadShader, { paints, below }, false);
  const lines = add(geometry(['ends', 'ink']), lineVertex, lineShader, { pixel }, true);

  let s = store.get();
  let order: Order | null = null;
  let running = false;
  let own = false;
  let shown: { x: number; y: number }[] = [];
  let read = { lattice: 0, cloud: 0, linked: [0, 0] };
  /** The two diamonds of the first room, side by side or one above the other. */
  let apart: Point = { x: 1, y: 0 };

  const fill = (g: InstancedBufferGeometry, lists: Record<string, number[][]>) => {
    for (const [name, rows] of Object.entries(lists)) {
      const a = g.getAttribute(name) as InstancedBufferAttribute;
      rows.slice(0, 2600).forEach((r, i) => (a.array as Float32Array).set(r, 4 * i));
      a.needsUpdate = true;
      g.instanceCount = Math.min(2600, rows.length);
    }
  };
  const frame = (x: number, y: number, wide = 0.006) => {
    const c = [
      [x, y - 1],
      [x + 1, y],
      [x, y + 1],
      [x - 1, y],
    ];
    return c.map((p, i) => ({ ends: [...p, ...c[(i + 1) % 4]], ink: [...GOLD, wide] }));
  };

  const boosted = () => {
    const rows: number[][] = [];
    const drawn: { ends: number[]; ink: number[] }[] = [];
    const f = Math.exp(s.rapidity);
    [lattice, thrown(s.seed[0])].forEach((atoms, k) => {
      const all = seen(atoms, s.rapidity, SIZE);
      const [ox, oy] = [(k ? 1 : -1) * 1.06 * apart.x, (k ? -1 : 1) * 1.06 * apart.y];
      // The atom that lies nearest to the chosen place, as it is for whom they are at rest.
      const [cu, cv] = [s.chosen[0] * f, s.chosen[1] / f];
      const mine = all.reduce(
        (a, b) => (Math.hypot(b[0] - cu, b[1] - cv) < Math.hypot(a[0] - cu, a[1] - cv) ? b : a),
        all[0],
      );
      const near = links(mine, all);
      read.linked[k] = near.length;
      for (const p of all) {
        const [x, y] = place(p, SIZE);
        // Those that come and go at the rim grow and shrink.
        const rim = Math.min(1, (SIZE - Math.max(Math.abs(p[0]), Math.abs(p[1]))) / 0.7);
        const kind = p === mine ? 1 : before(mine, p) ? 2 : before(p, mine) ? 3 : 0;
        rows.push([x + ox, y + oy, (p === mine ? 0.03 : 0.0165) * rim, kind]);
      }
      const [mx, my] = place(mine, SIZE);
      for (const q of near) {
        const [x, y] = place(q, SIZE);
        drawn.push({
          ends: [mx + ox, my + oy, x + ox, y + oy],
          ink: [...(before(mine, q) ? [0.75, 0.3, 0.06] : [0.08, 0.25, 0.8]), 0.0045],
        });
      }
      drawn.push(...frame(ox, oy));
    });
    paints.value = PAINTS.concat(PAINTS.slice(0, 2));
    fill(beads.geometry, { atom: rows });
    fill(lines.geometry, { ends: drawn.map((l) => l.ends), ink: drawn.map((l) => l.ink) });
  };

  const cooled = (still: boolean) => {
    if (!order) return;
    const { u, v, n } = order;
    const layer = order.layers();
    const goal = Array.from(u, (a, i) => {
      const [x, y] = place([(2 * (a + 0.5)) / n - 1, (2 * (v[i] + 0.5)) / n - 1], 1);
      return { x: 1.25 * x, y: 1.25 * y };
    });
    // While time runs the beads glide to their new places.
    shown =
      still || shown.length !== n
        ? goal
        : shown.map((p, i) => ({
            x: p.x + 0.12 * (goal[i].x - p.x),
            y: p.y + 0.12 * (goal[i].y - p.y),
          }));
    const drawn = frame(0, 0).map((l) => ({ ends: l.ends.map((x) => 1.25 * x), ink: l.ink }));
    const all = Array.from(u, (a, i): Atom => [a, v[i]]);
    all.forEach((p, i) => {
      const later = all.map((q, j) => ({ q, j })).filter(({ q }) => before(p, q));
      for (const { q, j } of later)
        if (!later.some(({ q: r }) => before(r, q)))
          drawn.push({
            ends: [shown[i].x, shown[i].y, shown[j].x, shown[j].y],
            ink: [0.05, 0.13, 0.34, 0.0032],
          });
    });
    paints.value = LAYERS;
    fill(beads.geometry, {
      atom: shown.map((p, i) => [p.x, p.y, 0.034, Math.min(5, layer[i] - 1)]),
    });
    fill(lines.geometry, { ends: drawn.map((l) => l.ends), ink: drawn.map((l) => l.ink) });
  };
  const goalOf = () => Math.round((s.age * ALL) / 100) * 100;

  return {
    look: { curve: 'paint', exposure: 1.3, halo: 0.09 },
    bodies: true,
    get urged() {
      return running;
    },
    get busy() {
      return s.room === 'cool' && order?.moves !== goalOf();
    },
    set(state, changed) {
      s = state;
      if (!own && [...changed].some((k) => k !== 'camera')) running = false;
      if (s.room === 'boost') {
        if (['rapidity', 'room', 'seed'].some((k) => changed.has(k as keyof S)))
          read = {
            ...read,
            lattice: empty(lattice, s.rapidity, AREA, 1500),
            cloud: empty(thrown(s.seed[0]), s.rapidity, AREA, 1500),
          };
        order = null;
        boosted();
      } else if (!order || changed.has('cold') || changed.has('seed')) {
        order = new Order(s.seed[0], s.cold * FREEZE);
        shown = [];
      }
    },
    step(dt) {
      if (running && s.room === 'cool' && order?.moves === goalOf()) {
        const age = Math.min(1, s.age + dt / SECONDS);
        running = age < 1;
        own = true;
        store.set({ age });
        own = false;
      }
      if (running && s.room === 'boost') {
        // To the fastest and back, and still again.
        const next = s.rapidity + dt * 0.7;
        running = next < 3.6;
        own = true;
        store.set({ rapidity: Math.min(3.6, next) });
        own = false;
      }
      return running;
    },
    draw(f) {
      if (s.room === 'cool' && order) {
        const goal = goalOf();
        if (goal < order.moves) order = new Order(s.seed[0], s.cold * FREEZE);
        const until = performance.now() + (stage.software ? LONG : 0);
        do order.move(Math.min(MOST, goal - order.moves));
        while (order.moves < goal && performance.now() < until);
        if (order.moves < goal) stage.invalidate();
        cooled(!running && order.moves === goal);
      }
      arrange(f);
      const { renderer } = stage;
      night.uniforms.lens.value = f.lens;
      night.draw(renderer, f.target);
      const camera = eye.camera(f);
      // Mirror images first, then the glass is wiped clean of their depth, and the things themselves stand on it.
      lines.visible = false;
      below.value = -1;
      renderer.render(scene, camera);
      renderer.clearDepth();
      lines.visible = beads.visible = true;
      below.value = 1;
      renderer.render(scene, camera);
    },
    grab(at) {
      if (s.room !== 'boost' || at.y < -0.9) return undefined;
      const from = s.rapidity;
      // Sideways the hand flies; upwards it turns the eye as ever.
      let turning = false;
      const camera = [...s.camera];
      return (near, to = near) => {
        const [dx, dy] = [to.x - at.x, to.y - at.y];
        if (!turning && Math.abs(dy) > 0.12 && Math.abs(dy) > 2 * Math.abs(dx)) turning = true;
        if (turning)
          store.set({
            camera: [camera[0], Math.min(1.5, Math.max(0.3, camera[1] - dy)), camera[2]],
          });
        else store.set({ rapidity: Math.max(-3.6, Math.min(3.6, from + 1.6 * dx)) });
      };
    },
    tap(at) {
      if (s.room !== 'boost') return;
      const p = eye.onto(at, [0, 0, 0], new Vector3(0, 0, 1));
      const f = Math.exp(s.rapidity);
      for (const k of [-1, 1]) {
        const [x, y] = [p.x - k * 1.06 * apart.x, p.y + k * 1.06 * apart.y];
        if (Math.abs(x) + Math.abs(y) < 1)
          store.set({
            chosen: [
              Number((((y + x) * SIZE) / f).toPrecision(5)),
              Number(((y - x) * SIZE * f).toPrecision(5)),
            ],
          });
      }
    },
    act: {
      play() {
        if (s.room === 'cool' && s.age >= 1) store.set({ age: 0 });
        if (s.room === 'boost') store.set({ rapidity: 0 });
        running = true;
      },
      again() {
        store.set({ seed: [(s.seed[0] % 9999) + 1] });
      },
    },
    facts() {
      if (s.room === 'boost') {
        const share = (x: number) => `${(100 * x).toFixed(1)} %`;
        return [
          {
            name: 'You fly with',
            value: `${sure(Math.tanh(s.rapidity), 5e-4)} c`,
            hint: 'To the right, against the frame in which the rows of the lattice are at rest',
          },
          {
            name: 'Empty diamonds, lattice',
            value: share(read.lattice),
            hint: 'Of all diamonds with room for three atoms on average, upright for you',
          },
          {
            name: 'Empty diamonds, cloud',
            value: share(read.cloud),
            hint: 'For the cloud it is always e⁻³ = 5.0 %, but for the noise of the count',
          },
          {
            name: 'Links of the golden atom',
            value: `${read.linked[0]} and ${read.linked[1]}`,
            hint: 'In the lattice and in the cloud, as far as the picture reaches',
          },
        ];
      }
      if (!order) return [];
      return [
        {
          name: 'Longest chain',
          value: String(Math.max(...order.layers())),
          hint: 'Atoms one after the other: how long this universe lasts',
        },
        {
          name: 'Pairs that are ordered',
          value: `${(100 * order.related()).toFixed(0)} %`,
          hint: 'Half of all for a flat piece of spacetime',
        },
        {
          name: 'Action',
          value: order.action.toFixed(1).replace('-', '−'),
          hint: 'Of Benincasa and Dowker, smeared over a few atoms',
        },
      ];
    },
    figure: () => (s.room === 'cool' && order ? drawing(order.layers()) : null),
    words: () =>
      s.room === 'boost'
        ? `Two diamonds of beads on dark glass: a lattice and a random cloud, as one sees them who flies with ${Math.tanh(s.rapidity).toFixed(2)} of the speed of light.`
        : `${ATOMS} beads on dark glass, joined by thin lines where one comes next after another, in ${order ? Math.max(...order.layers()) : 'several'} layers.`,
    dispose() {
      for (const m of [beads, lines]) {
        m.geometry.dispose();
        m.material.dispose();
      }
      night.dispose();
    },
  };

  /** Fits the picture into the space that is free, and tells the lines how wide a unit is. */
  function arrange({ lens, width, height, half: [w, h] }: Frame): void {
    const beside = w > h;
    if (beside !== apart.x > 0) {
      apart = beside ? { x: 1, y: 0 } : { x: 0, y: 1 };
      if (s.room === 'boost') boosted();
    }
    const [a, e, d] = s.camera;
    const long = s.room === 'boost' ? 2.12 : 1.3;
    eye.turn([a, e, d * Math.max(long / Math.max(w, h), s.room === 'boost' ? 1.12 : 1.3)]);
    pixel.value.set(2 / (lens.z * width), 2 / (lens.z * height));
  }
}

/** How many atoms stand in each layer. */
function drawing(layers: Int32Array): Figure {
  const [W, H] = [210, 96];
  const count: number[] = [];
  for (const l of layers) count[l - 1] = (count[l - 1] ?? 0) + 1;
  const wide = Math.min(16, (W - 20) / count.length);
  const scale = (H - 16) / Math.max(24, ...count);
  const from = (W - wide * count.length) / 2;
  return {
    title: 'Atoms in each layer, the earliest at the left. Cold: a few thick layers',
    box: [W, H],
    lines: count.map((c, i) => {
      const [x, y] = [from + i * wide, 8 + scale * c];
      return {
        points: [
          [x + 1, 8],
          [x + wide - 1, 8],
          [x + wide - 1, y],
          [x + 1, y],
        ],
        colour: '#e9c46a',
        fill: 'rgba(233, 196, 106, 0.55)',
        closed: true,
      };
    }),
  };
}
