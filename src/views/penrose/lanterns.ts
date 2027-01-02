/**
 * Where the lanterns are seen. One is seen where its line in the diagram meets the light that arrives now: for every
 * direction the light is followed back to where it has gone round the centre by the angle to the lantern, and between two
 * directions in which it is then on different sides of the line lies an image. That holds in every space made of spheres.
 */
import { dot, plus, turned, unit, upright } from '../../causal/motion';
import type { Ray, Space, Traveller } from '../../causal/space';
import { Still } from '../../causal/still';
import type { Stage } from '../../gpu/stage';
import { Overlay } from '../../gpu/overlay';
import type { Frame } from '../../gpu/stage';
import type { Vec2, Vec3 } from '../../kernel/types';
import { blackBody } from '../../look/planck';
import shader from './lanterns.glsl';
import { Swarm, WIDE } from './swarm';

/** Directions in which light is followed while something moves, and for a picture that stays; and places kept of each ray. */
const FEW = 56;
const MANY = 120;
const PLACES = 400;
/** Between two directions from which light has different fates so many more lie, nearer and nearer to where it changes. */
const NEARER = 7;
const MOST = MANY + 2 + 12 * NEARER;
const EDGE = 3e-5;
/** So many rays of their own may images have in a frame while something moves. */
const ROOM = 24;
/** The number of a ray that is followed for one image alone. */
const SPARE = -1;
/** The radius of a lantern, in units of the size of the space, and its heat (K). */
const RADIUS = 0.055;
const HEAT = 3900;
/** The halo goes out to so many radii of an image; an image has at least this radius (pixels of the page). */
const HALO = 7;
const LEAST = 1.2;
/** No image is stretched more than so many times, or larger than this (radians): a longer one would be bent. */
const STRETCH = 7;
const LARGEST = 0.09;
/** The step for a slope in the angle (radians). */
const NEXT = 0.035;
/** One that comes so close (its radius, in radians) fades, so that it does not fly into the eye. */
const CLOSE = 0.07;

/** Light from all directions, followed back. Of each ray, place by place: the angle, T and X, its energy, its rate and the radius. */
export class Sight {
  /** The angle from the direction outwards at which each arrives, in order; where its data are; and what becomes of it. */
  readonly psi: number[] = [];
  readonly rays: Ray[] = [];
  readonly slots: number[] = [];
  readonly counts = new Int32Array(MOST + 1);
  /** Whether it comes from the sky. */
  private readonly open = new Uint8Array(MOST + 1);
  readonly data = new Float64Array((MOST + 1) * PLACES * 6);

  look(space: Space, m: Traveller, many: boolean): void {
    const { psi, rays, slots } = this;
    const n = many ? MANY : FEW;
    psi.length = rays.length = slots.length = 0;
    const world = (x: Ray) => `${x.fate}${x.world}`;
    const add = (at: number, place: number) => {
      if (slots.length === MOST) return;
      const slot = slots.length;
      const ray = this.follow(space, m, slot, at);
      psi.splice(place, 0, at);
      slots.splice(place, 0, slot);
      rays.splice(place, 0, ray);
    };
    // Straight ahead and straight away too, but for a hair: there an angle has no direction.
    for (let j = 0; j < n + 2; j++)
      add(Math.PI * Math.min(1 - EDGE, Math.max(EDGE, (j - 0.5) / n)), j);
    for (let j = 1; j < psi.length; j++) {
      if (world(rays[j - 1]) === world(rays[j])) continue;
      // The place where it changes stays between the two that are next to it.
      let low = j - 1;
      let more = 0;
      for (; more < NEARER; more++) {
        const first = world(rays[low]);
        add((psi[low] + psi[low + 1]) / 2, low + 1);
        if (world(rays[low + 1]) === first) low++;
      }
      j += more;
    }
  }
  /** Follows one more ray, and keeps it as the spare one. */
  spare(space: Space, m: Traveller, psi: number): void {
    this.follow(space, m, MOST, psi);
  }
  /** Follows the ray from a direction, and keeps it in a slot. */
  private follow(space: Space, m: Traveller, slot: number, psi: number): Ray {
    const { data } = this;
    const from = slot * PLACES * 6;
    let n = 0;
    const ray = space.look(m, psi, (r, angle, at, E, p) => {
      if (n === PLACES) return;
      const k = from + 6 * n++;
      data[k] = angle;
      data[k + 1] = at[1];
      data[k + 2] = at[0];
      data[k + 3] = E;
      data[k + 4] = p;
      data[k + 5] = r;
    });
    this.counts[slot] = n;
    this.open[slot] = Number(ray.fate === 'sky' && n < PLACES);
    return ray;
  }
  /**
   * Where the ray j has gone round by an angle: writes T, X, its energy, its rate and the radius. One that comes from the sky
   * and never goes round so far has been there, as it were, at infinity: this is the last place that is known of it.
   */
  at(j: number, angle: number, out: Float64Array): boolean {
    const slot = j === SPARE ? MOST : this.slots[j];
    const [from, count] = [slot * PLACES * 6, this.counts[slot]];
    const last = from + 6 * (count - 1);
    if (!(angle > this.data[last])) return between(this.data, from, count, 6, angle, out);
    if (!this.open[slot]) return false;
    for (let i = 0; i < 5; i++) out[i] = this.data[last + 1 + i];
    return true;
  }
}
/** Among rows of numbers of which the first grows, the others where it has a value. */
function between(rows: Float64Array, from: number, count: number, wide: number, value: number, out: Float64Array): boolean {
  let [low, high] = [0, count - 1];
  if (high < 1 || !(value >= rows[from] && value <= rows[from + wide * high])) return false;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (rows[from + wide * middle] <= value) low = middle;
    else high = middle;
  }
  const [a, b] = [from + wide * low, from + wide * high];
  const t = (value - rows[a]) / (rows[b] - rows[a] || 1);
  for (let i = 1; i < wide; i++) out[i - 1] = rows[a + i] + t * (rows[b + i] - rows[a + i]);
  return true;
} // prettier-ignore

/**
 * Where y = 0 between x[j − 1] and x[j], on the cubic through these and their neighbours: so an image does not waver between
 * the directions in which light is followed. Then how steep it is there, and whether the cubic can be trusted.
 */
export function root(x: readonly number[], y: Float64Array, j: number): [at: number, steep: number, sure: boolean] {
  const [a, b] = [x[j - 1], x[j]];
  const straight = a + ((b - a) * y[j - 1]) / (y[j - 1] - y[j]);
  const own = [j - 2, j - 1, j, j + 1].filter((i) => i >= 0 && i < x.length && !Number.isNaN(y[i]));
  const curve = (at: number) =>
    own.reduce((sum, i) => sum + y[i] * own.reduce((q, k) => (k === i ? q : (q * (at - x[k])) / (x[i] - x[k])), 1), 0);
  let [low, high] = [a, b];
  for (let n = 0; n < 24; n++) {
    const middle = (low + high) / 2;
    if (curve(middle) * y[j - 1] > 0) low = middle;
    else high = middle;
  }
  const found = (low + high) / 2;
  const e = (b - a) / 20;
  const steep = (curve(found + e) - curve(found - e)) / (2 * e);
  const even = (y[j] - y[j - 1]) / (b - a);
  // Where the line bends too much for a cubic, straight is better.
  return Math.abs(found - straight) < 0.35 * (b - a) && steep / even > 0.3 && own.length > 3 ? [found, steep, true] : [straight, even, false];
} // prettier-ignore

/**
 * The frequency of light with the energy E and the rate p for a body (mass 1) with e and q that does not go round, where the
 * light goes round with n, the square of its angular momentum by that of the radius. On a horizon one of the two parts of it is
 * nothing by nothing, and is found from the other.
 */
export function frequency([E, p]: Vec2, [e, q]: Vec2, n: number): number {
  const way = Math.abs(e + q) > Math.abs(e - q) ? 1 : -1;
  const [light, body] = [E + way * p, e + way * q];
  const other = Math.abs(light) > 1e-6 ? (n * body) / light : (E - way * p) / (e - way * q);
  return (light / body + other) / 2;
}

/** In each frame an image that appears gains so much of what it lacks, and one that is gone loses so much of what it has. */
const SOFT = 0.13;

/** What is seen of a lantern. */
export interface Image {
  /** Which image of which lantern it is. */
  key: string;
  /** The way to it, and the two directions at right angles to that in which its size is told: from the centre, and round it. */
  way: Vec3;
  out: Vec3;
  round: Vec3;
  size: Vec2;
  /** The frequency seen of a light that is sent with 1. */
  shift: number;
  part: number;
  /** Where in the diagram it was then. */
  at: Vec2;
}
/** The colour of a lantern whose light is so shifted, and its brightness for the eye, which grows less than the light does. */
const warm = (() => {
  const [low, high, n] = [-4, 3, 160];
  const table = Array.from({ length: n + 1 }, (_, i) => {
    const c = blackBody(Math.max(450, HEAT * Math.exp(low + ((high - low) * i) / n))).map((x) => Math.max(0, x));
    const light = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    return c.map((x) => (x / light) * (light / 0.21) ** 0.42);
  });
  return (shift: number) => table[Math.round(n * Math.min(1, Math.max(0, (Math.log(Math.max(shift, 1e-9)) - low) / (high - low))))];
})(); // prettier-ignore

/** Gas in the way: where it is, from T and X and the radius, and how much light it lets through. */
export interface Gas {
  pole: Vec3;
  inner: number;
  outer: number;
}

export class Lanterns {
  readonly sight = new Sight();
  private swarm!: Swarm;
  private readonly drawn = new Overlay(vertex, shader);
  /** Whether all lanterns are made that may be seen. */
  whole = true;

  constructor(private readonly stage: Stage) {}

  /** None are to be seen, and none of them fades in where it was when they come again. */
  clear(): Image[] {
    this.shown.clear();
    return [];
  }

  open(space: Space): void {
    this.clear();
    this.swarm = new Swarm(space);
  }

  /** How strongly each image of the last frame was seen. */
  private shown = new Map<string, { image: Image; part: number }>();
  /**
   * Images come and go in pairs, or where light ends. While something moves they do so softly: one that is gone stays for
   * some frames where it was. A picture that stays has what there is.
   */
  soften(images: Image[]): Image[] {
    const { shown } = this;
    this.shown = new Map();
    const resting = this.stage.resting;
    const first = !shown.size;
    for (const image of images) {
      const before = shown.get(image.key);
      const was = before?.part ?? 0;
      const part = resting || first ? image.part : was + SOFT * (image.part - was);
      // Its size is known less well than its place, and wavers less if it follows slowly.
      if (before && !resting)
        image.size = image.size.map((x, i) => before.image.size[i] + 2 * SOFT * (x - before.image.size[i])) as unknown as Vec2; // prettier-ignore
      this.shown.set(image.key, { image, part });
    }
    if (!resting)
      for (const [key, { image, part }] of shown)
        if (!this.shown.has(key) && part > 0.02) this.shown.set(key, { image, part: part * (1 - 1.6 * SOFT) });
    return [...this.shown.values()].map(({ image, part }) => ({ ...image, part }));
  } // prettier-ignore

  /** All images, for somebody for whom the light has been followed. */
  see(space: Space, m: Traveller, gas: Gas | null): Image[] {
    const { sight } = this;
    const { psi: angles } = sight;
    const { resting } = this.stage;
    const { lanterns, whole } = this.swarm.near(m, resting);
    let room = ROOM;
    this.whole = whole;
    // Those that are missing come with the next frames.
    if (!whole) this.stage.invalidate();
    const { V } = upright(m, space.around(m) || 1);
    const g = Math.sqrt(1 + dot(V, V));
    const body = RADIUS * (space instanceof Still ? Math.min(3, space.plan.size) : 1);
    const [light, own] = [new Float64Array(5), new Float64Array(4)];
    /** How far beside the line, at the same T, the ray j is when it has gone round by an angle. */
    const beside = (j: number, angle: number, line: Float64Array): number =>
      sight.at(j, angle, light) && between(line, 0, line.length / WIDE, WIDE, light[0], own) ? light[1] - own[0] : NaN;
    const images: Image[] = [];
    const far = new Float64Array(angles.length);
    const now = space.at(m)[1];
    // Close to a singularity all of them crowd round the eye: the last of it is seen without them.
    const end = space instanceof Still && space.plan.inner === 'singularity' && !space.plan.law[2] ? Math.min(1, (m.r / 0.7) ** 2) : 1; // prettier-ignore
    for (const { id, n, line } of lanterns) {
      // What is lit only later is not seen.
      if (!(line[0] < now)) continue;
      const c = Math.min(1, Math.max(-1, dot(m.n, n)));
      const near = Math.acos(c);
      const side = unit(plus(n, m.n, -c));
      for (const [sweep, way] of [[near, side], [2 * Math.PI - near, plus([0, 0, 0], side, -1)]] as const) {
        let order = 0;
        for (let j = 0; j < angles.length; j++) far[j] = beside(j, sweep, line);
        for (let j = 1; j < angles.length; j++) {
          if (!(far[j - 1] * far[j] <= 0) || far[j - 1] === far[j]) continue;
          const [found, grade, sure] = root(angles, far, j);
          let [psi, steep] = [found, grade];
          // In a picture that stays each has rays of its own; while something moves only those straight ahead and behind have
          // them, where the angle changes fastest.
          let honed = false;
          const edge = j < 3 || j > angles.length - 3;
          if (resting || (!sure && edge && room > 0)) {
            let [a, b, ya, yb] = [angles[j - 1], angles[j], far[j - 1], far[j]];
            for (let k = 0; k < (sure ? 2 : 7); k++) {
              sight.spare(space, m, psi);
              room--;
              const y = beside(SPARE, sweep, line);
              honed = !Number.isNaN(y);
              if (!honed || Math.abs(y) < 1e-7) break;
              if (y * ya > 0) [a, ya] = [psi, y];
              else [b, yb] = [psi, y];
              steep = (yb - ya) / (b - a);
              // Now and then in the middle, for where it bends one end of the two would stay for long.
              if (k < (sure ? 1 : 6)) psi = k % 3 === 2 ? (a + b) / 2 : a - ya / steep;
            }
          }
          const t = (psi - angles[j - 1]) / (angles[j] - angles[j - 1]);
          /** Something of the light in this direction: of its own ray, or between two. */
          const here = (of: (ray: number) => number) => (honed ? of(SPARE) : (1 - t) * of(j - 1) + t * of(j));
          const [T, X, E, p, r] = [0, 1, 2, 3, 4].map((i) => here((ray) => (beside(ray, sweep, line), light[i])));
          if (!between(line, 0, line.length / WIDE, WIDE, T, own)) continue;
          // Its own energy and rate, and those of the light, give the frequency with which the light was sent.
          const [x0, e, q, since] = own;
          const sphere = Math.max(Math.abs(space instanceof Still ? space.sphere(r) : r), 0.02);
          const l = (space.around(m) * Math.sin(psi)) / sphere;
          const sent = frequency([E, p], [e, q], l * l);
          // How far the image moves with the lantern: round the centre, and outwards, for which its line is shifted at right
          // angles to its own time. Along the light nothing moves it: so the two together are the size of a ball.
          const round = here((ray) => (beside(ray, sweep + NEXT, line) - beside(ray, sweep - NEXT, line)) / (2 * NEXT)) / sphere;
          const next = [NEXT, -NEXT].some((h) => between(line, 0, line.length / WIDE, WIDE, T + h, own));
          const [fast, aside] = [NEXT, own[0] - x0].map((x) => Math.abs(x / (own[3] - since)));
          const out = next ? (fast * fast - aside * aside) / fast : 0;
          const wide = Math.min(STRETCH / sphere, Math.hypot(round || 0, out) / Math.abs(steep));
          const [cos, sin] = [Math.cos(psi), Math.sin(psi)];
          const d = plus(plus([0, 0, 0], m.n, cos), way, sin);
          const o = plus(plus([0, 0, 0], m.n, -sin), way, cos);
          // To whoever goes round the centre light comes more from ahead, and bluer.
          const s = dot(d, V);
          const w = g + s;
          const seen = body / sphere / w;
          // Redder than this nobody sees it.
          if (w / sent < 0.03) continue;
          images.push({
            key: `${id} ${way === side} ${order++}`,
            way: unit(plus(d, V, 1 + s / (1 + g))),
            out: o,
            round: turned(o, d, Math.PI / 2),
            size: [(body * wide) / w, seen * Math.min(STRETCH, sin / Math.max(Math.abs(Math.sin(sweep)), 1e-3))].map((x) => Math.min(LARGEST, x)) as unknown as Vec2,
            shift: w / sent,
            part: end * this.through(gas, j, m.n, way, sweep) * Math.min(1, (T - line[0]) / 0.04) * Math.min(1, Math.max(0, 2 - seen / CLOSE)),
            at: [X, T],
          });
        }
      }
    }
    return images;
  } // prettier-ignore

  /** What passes the gas that goes round our hole. */
  private through(gas: Gas | null, j: number, n: Vec3, way: Vec3, sweep: number): number {
    if (!gas) return 1;
    const { pole, inner, outer } = gas;
    const place = new Float64Array(5);
    const cut = Math.atan2(-dot(n, pole), dot(way, pole));
    for (let at = cut < 0 ? cut + Math.PI : cut; at < sweep; at += Math.PI) {
      if (!this.sight.at(j, at, place)) continue;
      const [T, X, , , r] = place;
      const ours = Math.floor((T - X) / 2) === 0 && Math.floor((T + X) / 2) === 0;
      if (ours && r > inner && r < 0.8 * outer) return 0.06;
    }
    return 1;
  }

  /** `on` gives for a direction its place in the picture, if it lies ahead; `light` is what the eye makes of it. */
  draw(frame: Frame, images: readonly Image[], on: (way: Vec3) => Vec2 | null, light: number, pixel: number): void {
    const [at, place, tint, halo, triangles]: number[][] = [[], [], [], [], []];
    for (const { way, out, round, size, shift, part } of images) {
      const c = on(way);
      if (!c) continue;
      const axis = (d: Vec3, long: number): Vec2 => {
        const h = Math.min(long, 0.2);
        const p = on(unit(plus(way, d, h))) ?? c;
        return [((p[0] - c[0]) * long) / h, ((p[1] - c[1]) * long) / h];
      };
      let [u, v] = [axis(out, size[0]), axis(round, size[1])];
      // What is smaller than a pixel is drawn as large as one, and as much fainter.
      let strength = part;
      [u, v] = [u, v].map((x): Vec2 => {
        const long = Math.hypot(...x) || 1e-9;
        const most = Math.max(long, LEAST * pixel);
        strength *= Math.sqrt(long / most);
        return long < 1e-8 ? [most, 0] : [(x[0] * most) / long, (x[1] * most) / long];
      }) as [Vec2, Vec2];
      const body = warm(shift);
      // The halo is made by the eye, and grows less than what it sees.
      const wide = Math.sqrt(Math.hypot(...u) * Math.hypot(...v)) / pixel;
      halo.push(...Array.from({ length: 4 }, () => 1 / (1 + wide / 9)));
      const k = light * strength;
      for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        at.push(c[0] + HALO * (x * u[0] + y * v[0]), c[1] + HALO * (x * u[1] + y * v[1]));
        place.push(HALO * x, HALO * y);
        tint.push(...body.map((b) => Math.min(24, k * b)));
      }
      const first = place.length / 2 - 4;
      triangles.push(first, first + 1, first + 2, first + 2, first + 1, first + 3);
    }
    this.drawn.set(triangles, { at: [2, at], place: [2, place], tint: [3, tint], halo: [1, halo] });
    this.drawn.draw(this.stage.renderer, frame);
  } // prettier-ignore

  dispose(): void {
    this.drawn.dispose();
  }
}

const vertex = `
in vec2 at, place;
in vec3 tint;
in float halo;
out float halo_;
out vec2 place_;
out vec3 tint_;
void main() { halo_ = halo; place_ = place; tint_ = tint; gl_Position = placed(at); }`;
