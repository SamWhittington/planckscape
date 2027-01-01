import { CanvasTexture, DataTexture, FloatType, LinearMipmapLinearFilter } from 'three';
import { NearestFilter, RGBAFormat, Vector2, Vector3 } from 'three';
import type { Store } from '../../app/store';
import type { Point, StateOf, ViewPicture } from '../../app/view';
import { Eye } from '../../gpu/eye';
import { Pass } from '../../gpu/pass';
import type { Stage } from '../../gpu/stage';
import { bud, build, change, type Built, type Seed } from '../../polytope/foam';
import { holding, lay, type Laid } from '../../polytope/tables';
import { light, shown, type Universe } from '../../polytope/universe';
import { plumbing } from '../../recoupling/surgery';
import { remote } from '../../worker/remote';
import shader from './picture.glsl';
import { soapUniforms } from '../../look/soap';
import { UNIVERSES } from './universes';
import type { controls } from './view';
import type { solve } from './worker';

type S = StateOf<typeof controls>;

/** Seconds of one flight round the universe, and between two choices of spins. */
const LAP = 150;
const CHOICE = 2.6;
/** A new bubble grows in this time (s) from nothing to this part of its room. */
const GROWTH = 1.2;
const ROOM = 0.5;
/** Texels in a row of the table of sides, and its rows. */
const ROW = 1024;
const ROWS = 24;
/** The colours of the spins 0, 1/2, 1 … in linear light. */
const TINTS = [
  [0.5, 0.6, 0.75],
  [0.1, 0.5, 1],
  [0.1, 0.85, 0.45],
  [1, 0.62, 0.12],
  [1, 0.28, 0.16],
  [0.72, 0.36, 1],
  [1, 0.9, 0.3],
  [1, 1, 1],
];

const table = (width: number, height: number) => {
  const data = new Float32Array(4 * width * height);
  const t = new DataTexture(data, width, height, RGBAFormat, FloatType);
  t.minFilter = t.magFilter = NearestFilter;
  return { t, data };
};

export default function foam(stage: Stage, store: Store<S>): ViewPicture<S> {
  const eye = new Eye(0.45);
  const [bubbles, sides] = [table(ROW, 2), table(ROW, ROWS)];
  const pass = new Pass(shader, {
    lens: { value: new Vector3() },
    ...eye.uniforms,
    ...soapUniforms(),
    facing: { value: new Vector2() },
    bubbles: { value: bubbles.t },
    sides: { value: sides.t },
    start: { value: 0 },
    outer: { value: 0 },
    held: { value: -1 },
    curled: { value: false },
    clock: { value: 0 },
    thickness: { value: 300 },
    thread: { value: 0.008 },
    sheet: { value: 1e9 },
    spins: { value: false },
    digits: { value: digits() },
    tints: { value: TINTS.map((c) => new Vector3(...c)) },
  });
  const u = pass.uniforms;
  const work = remote<{ solve: typeof solve }>(
    new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
  );
  let s = store.get();
  let universe: Universe = UNIVERSES[s.universe].make();
  let seeds: Seed[] = [];
  let built: Built | null = null;
  let laid: Laid = { near: [], middles: [] };
  /** The answer of the sum, to which level it belongs, and the colours of the films. */
  let sum = { total: NaN, level: 0, colours: [] as number[] };
  let draws = 0;
  let waited = 0;
  let moves = { count: 0, last: '' };
  let flying = false;
  let growing: { i: number; to: number } | null = null;
  /** Whether a change of the state comes from here. */
  let own = false;
  const tell = (patch: Partial<S>) => {
    own = true;
    store.set(patch);
    own = false;
  };
  const write = (list: Seed[]) => tell({ seeds: list.flatMap(({ at, size }) => [...at, size]) });

  /** The foam of the seeds, if they make one; and what has changed. */
  const grow = (anew: boolean): boolean => {
    const width = universe.dimensions + 1;
    const list = Array.from({ length: Math.floor(s.seeds.length / width) }, (_, i): Seed => {
      const x = s.seeds.slice(i * width, i * width + width);
      return { at: universe.tidy(x.slice(0, -1)), size: x[width - 1] };
    });
    const found = build(universe, list);
    if (!found) return false;
    if (anew || !built) moves = { count: 0, last: '' };
    else {
      const [gone, made] = change(built, found);
      const single = gone + made === 5 && gone > 0 && made > 0;
      const last = single ? `${gone} → ${made}` : 'several at once';
      if (gone + made) moves = { count: moves.count + 1, last };
    }
    seeds = list;
    built = found;
    return true;
  };
  const ask = () => {
    const { cells: c, films, borders, corners } = built!;
    const level = s.level;
    void work.ask('solve', { cells: c, films, borders, corners }, level, draws).then((x) => {
      sum = { ...x, level };
      draw();
      stage.invalidate();
    });
  };

  const draw = () => {
    if (!built) return;
    const scale = ([x, y, z]: readonly number[]) =>
      u.curled.value ? Math.hypot(x, y, z) : (1 + x * x + y * y + z * z) / 2;
    const { colours } = sum;
    laid = lay(universe, seeds, built, s.flight, colours, scale, bubbles.data, sides.data);
    bubbles.t.needsUpdate = sides.t.needsUpdate = true;
  };

  const look = () => {
    eye.turn(s.camera);
    u.facing.value.set(-Math.cos(s.camera[0]), -Math.sin(s.camera[0]));
    u.start.value = holding(laid.near, light(eye.place.toArray()));
    u.outer.value = holding(laid.near, [1, 0, 0, 0, 0]);
  };

  /** A new bubble at a corner; which one, a place of the picture decides, or chance. */
  const blow = (at?: Point) => {
    if (!built || seeds.length >= UNIVERSES[s.universe].most) return;
    const places = [...built.meetings.values()].flatMap((x) =>
      Array.from({ length: universe.copies }, (_, g) => universe.copy(g, x)),
    );
    const points = places.map(
      (x) => new Vector3(...shown(universe.show(universe.fly(x, s.flight)))),
    );
    const found = at ? eye.nearest(at, points, 0.5) : Math.floor(Math.random() * places.length);
    if (found < 0) return;
    const x = places[found];
    const least = bud(universe, seeds, x);
    const to = least + (1 - least) * ROOM;
    growing = stage.playing ? { i: seeds.length, to } : null;
    write([...seeds, { at: x, size: growing ? least + 0.02 * (1 - least) : to }]);
  };

  return {
    get look() {
      // Within the foam light comes from everywhere, and the eye adapts.
      const out = Math.min(1, s.camera[2] / (2 * UNIVERSES[s.universe].reach));
      return { curve: 'light' as const, exposure: 0.42 + 0.58 * out * out, halo: 0.07 };
    },
    set(state, changed) {
      const before = s;
      s = state;
      const fresh = changed.has('universe');
      if (!own) {
        if (changed.has('flight')) flying = false;
        growing = null;
      }
      if (fresh) {
        universe = UNIVERSES[s.universe].make();
        u.curled.value = s.universe === 'ring';
      }
      const other = fresh || changed.has('seeds');
      if (other && !grow(!own)) {
        // Seeds that make no foam are not taken: the last ones stay.
        s = { ...before, seeds: before.seeds };
        return;
      }
      if (other || changed.has('level')) ask();
      if (other || changed.has('flight')) draw();
      u.sheet.value = s.sheet > 0 ? (2 * s.sheet - 1) * UNIVERSES[s.universe].reach : 1e9;
      u.spins.value = s.spins;
      look();
    },
    step(dt) {
      u.clock.value += dt;
      if (flying) tell({ flight: (s.flight + dt / LAP) % 1 });
      if (growing) {
        const { i, to } = growing;
        const size = Math.min(to, seeds[i].size + ((to * ROOM) / GROWTH) * dt * 0.5);
        if (size >= to) growing = null;
        write(seeds.map((x, k) => (k === i ? { ...x, size } : x)));
      }
      waited += dt;
      if (s.spins && waited > CHOICE && !work.busy) {
        waited = 0;
        draws++;
        ask();
      }
      return true;
    },
    draw(frame) {
      u.lens.value.copy(frame.lens);
      pass.draw(stage.renderer, frame.target);
    },
    grab(at) {
      const c = eye.nearest(at, laid.middles, 0.07);
      if (c < 0) return undefined;
      u.held.value = c;
      const [i, g] = [Math.floor(c / universe.copies), c % universe.copies];
      // In one plane all the way: one through where the bubble is now would move with it.
      const from = laid.middles[c];
      return (to) => {
        const x = universe.find(light(eye.onto(to, from).toArray()));
        const home = universe.fly(universe.copy(universe.inverse(g), x), -s.flight);
        write(seeds.map((seed, k) => (k === i ? { ...seed, at: home } : seed)));
      };
    },
    tap(at) {
      u.held.value = -1;
      blow(at);
    },
    act: {
      blow: () => blow(),
      fly: () => (flying = !flying),
    },
    facts() {
      const ready = sum.level === s.level;
      const digits_ = (x: number) =>
        Number.isNaN(x)
          ? 'too many terms'
          : x.toFixed(12).replace('-0.000000000000', '0.000000000000');
      return [
        {
          name: 'Sum over all spins',
          value: ready ? digits_(sum.total) : '…',
          hint: 'Turaev and Viro: every choice of spins on the films, weighted by 6j symbols',
        },
        {
          name: 'From surgery',
          value: digits_(plumbing(UNIVERSES[s.universe].surgery, s.level)),
          hint: 'The absolute square of the sum of Chern-Simons theory, which knows nothing of the foam',
        },
        {
          name: 'Bubbles, films',
          value: built ? `${built.cells}, ${built.films}` : '–',
          hint: 'Every copy of a thing counts once',
        },
        {
          name: 'Borders, corners',
          value: built ? `${built.borders.length}, ${built.corners.length}` : '–',
        },
        {
          name: 'Moves',
          value: moves.count ? `${moves.count}, the last ${moves.last}` : 'none yet',
          hint: 'So many corners have become so many',
        },
      ];
    },
    words: () =>
      `A foam of ${built?.cells} soap bubbles that fills ${UNIVERSES[s.universe].name}, seen against the dark, with a small lamp in every bubble${s.sheet > 0 ? ' and a sheet of light through its films' : ''}.`,
    dispose() {
      work.dispose();
      for (const t of [u.bubbles, u.sides, u.newton, u.swirl, u.digits]) t.value.dispose();
      pass.dispose();
    },
  };
}

/** How the spins 0, 1/2, 1 … are written, one beside the other. */
function digits(): CanvasTexture {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [1024, 128];
  const c = canvas.getContext('2d')!;
  [c.fillStyle, c.textAlign, c.textBaseline] = ['#fff', 'center', 'middle'];
  ['0', '½', '1', '3/2', '2', '5/2', '3', '7/2'].forEach((x, i) => {
    c.font = `500 ${x.length > 1 ? 60 : 100}px 'Newsreader Variable', Georgia, serif`;
    c.fillText(x, 128 * i + 64, 70);
  });
  const t = new CanvasTexture(canvas);
  t.minFilter = LinearMipmapLinearFilter;
  return t;
}
