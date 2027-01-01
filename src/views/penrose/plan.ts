/** A plan of space: a cut through the centre and the line of sight, and the light that reaches the eye in it. */
import type { Figure } from '../../app/view';
import { Axis } from '../../causal/axis';
import { Cosmos } from '../../causal/cosmos';
import { Falling, type Faller } from '../../causal/falling';
import { cross, dot } from '../../causal/motion';
import type { Ray, Space, Traveller } from '../../causal/space';
import { Star } from '../../causal/star';
import { Still } from '../../causal/still';
import type { Vec2, Vec3 } from '../../kernel/types';
import { hex } from './worlds';

const BOX = [226, 158] as const;
/** So many rays arrive from each side. */
const RAYS = 13;
const GOLD = '#e9c46a';
const RED = '#ff8a70';
const WHITE = '#eceef3';
type Lines = Figure['lines'];

const colour = (x: Ray): string =>
  x.fate === 'sky'
    ? hex(x.world)
    : x.fate === 'star'
      ? '#e0a070'
      : x.fate === 'unknown'
        ? '#8b97ab'
        : RED;

/** Horizons, throats and bodies, as circles: their radii and colours. */
function rings(space: Space, m: Traveller): { r: number; colour: string; fill?: string; faint?: boolean }[] {
  if (space instanceof Still) {
    const { inner, throat } = space.plan;
    return [
      ...space.horizons.map((h) => ({ r: space.sphere(h), colour: GOLD })),
      ...(inner === 'singularity' ? [{ r: 0.06, colour: RED, fill: RED }] : []),
      ...(inner === 'through' && !(space instanceof Axis) ? [{ r: throat, colour: '#c3a1ff' }] : []),
    ];
  }
  if (space instanceof Star) {
    const r = space.surface((m as Faller).v);
    return [...(r ? [{ r, colour: '#e0a070', fill: '#e0a07033' }] : []), { r: 2, colour: GOLD }];
  }
  const held = space instanceof Falling ? space.trapped((m as Faller).v) : null;
  return held ? held.map((r) => ({ r, colour: GOLD })) : [];
} // prettier-ignore

export function plan(space: Space, m: Traveller, ahead: Vec3, wide: number): Figure | null {
  if (space instanceof Cosmos) return null;
  const circles = rings(space, m);
  const here = space instanceof Axis ? m.r : space.around(m);
  const size = space instanceof Still ? space.plan.size : 1;
  const reach = Math.max(1.4 * Math.abs(here), 3.2 * size, 1.25 * (circles[0]?.r ?? 0));
  const [cx, cy] = [BOX[0] / 2, BOX[1] / 2];
  const unit = cy / reach;
  const at = (r: number, angle: number): Vec2 => [cx + r * unit * Math.cos(angle), cy + r * unit * Math.sin(angle)]; // prettier-ignore
  const inside = ([x, y]: Vec2) => x > -40 && x < BOX[0] + 40 && y > -40 && y < BOX[1] + 40;
  const rays: Lines = Array.from({ length: RAYS }, (_, i) => (Math.PI * (i + 0.5)) / RAYS).flatMap((psi) => {
    const way: [number, number][] = [];
    const seen = space.look(m, psi, (r, angle) => {
      way.push([space instanceof Still && !(space instanceof Axis) ? space.sphere(r) : r, angle]);
    });
    return [1, -1].map((side) => {
      const points = way.map(([r, angle]) => at(r, side * angle));
      // What is far outside is not drawn: a ray ends where it leaves for good.
      let last = points.length - 1;
      while (last > 1 && !inside(points[last - 1])) last--;
      return { points: points.slice(0, last + 1), colour: colour(seen), faint: seen.fate !== 'singularity' };
    });
  });
  const circle = (r: number) => Array.from({ length: 64 }, (_, i) => at(r, (2 * Math.PI * i) / 64));
  const [x, y] = at(here, 0);
  // The gaze lies above or below the line through the centre: in the plan always above.
  const gaze = Math.atan2(Math.hypot(...cross(m.n, ahead)), dot(m.n, ahead));
  const half = Math.atan(wide);
  const beam = [-1, -0.5, 0, 0.5, 1].map((k): Vec2 => [x + 26 * Math.cos(gaze + k * half), y + 26 * Math.sin(gaze + k * half)]);
  const dot2 = Array.from({ length: 16 }, (_, i): Vec2 => [x + 4 * Math.cos((Math.PI * i) / 8), y + 4 * Math.sin((Math.PI * i) / 8)]);
  return {
    title: 'Space round the centre, cut along your line of sight, and the light that reaches you',
    box: BOX,
    lines: [
      ...rays,
      ...circles.map(({ r, colour, fill, faint }) => ({ points: circle(r), colour, fill, faint, closed: true })),
      { points: [[x, y], ...beam], colour: 'none', fill: '#e9c46a55', closed: true },
      { points: dot2, colour: '#05070b', fill: WHITE, closed: true },
    ],
  };
} // prettier-ignore
