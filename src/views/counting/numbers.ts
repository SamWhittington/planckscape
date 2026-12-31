/** Numbers on tiles, each as large as its tile allows, and left out where it could not be read. */
import type { Vec2 } from '../../kernel/types';
import type { Chart } from '../../maths/hyperbolic';
import { CAPITAL, type Word } from '../../look/letters';
import { across, middle, pair, type Tile } from './tiles';

/** A circle that a wall follows, and whether the tile is outside it. */
interface Arc {
  at: Vec2;
  radius: number;
  outside: boolean;
}
/** A straight wall is a circle as large as this. */
const STRAIGHT = 1e6;

export function arcs(chart: Chart, tile: Tile): Arc[] {
  const inside = chart.to(middle(tile));
  const { disc, ground } = chart;
  return [0, 1, 2].map((k) => {
    const { ends } = pair(tile, k);
    const [a, b] = ends.map((c) => chart.edge(c));
    let at: Vec2 = [(a[0] + b[0]) / 2, -ground];
    let radius = Math.abs(a[0] - b[0]) / 2;
    if (disc) {
      // The centre lies where the tangents of the rim at both ends meet; for a diameter, far away.
      const sum: Vec2 = [a[0] + b[0], a[1] + b[1]];
      const s = 1 + (a[0] * b[0] + a[1] * b[1]) / disc ** 2;
      const way: Vec2 = Math.hypot(...sum) > 1e-9 ? sum : [-a[1], a[0]];
      const far = Math.min(1 / Math.max(s, 1e-12), STRAIGHT / Math.hypot(...way));
      at = [way[0] * far, way[1] * far];
      radius = Math.sqrt(at[0] ** 2 + at[1] ** 2 - disc ** 2);
    } else if (ends.some(([, q]) => q === 0)) {
      const x = ends[0][1] ? a[0] : b[0];
      at = [x + Math.sign(inside[0] - x) * STRAIGHT, -ground];
      radius = STRAIGHT;
    }
    return { at, radius, outside: Math.hypot(inside[0] - at[0], inside[1] - at[1]) > radius };
  });
}

/** The largest factor by which a box of this width and height, about a point, still fits. */
function scale(walls: readonly Arc[], [x, y]: Vec2, width: number, height: number): number {
  const fits = (s: number) =>
    walls.every(({ at, radius, outside }) => {
      const [dx, dy] = [Math.abs(at[0] - x), Math.abs(at[1] - y)];
      const [w, h] = [(s * width) / 2, (s * height) / 2];
      return outside
        ? Math.hypot(Math.max(0, dx - w), Math.max(0, dy - h)) > radius
        : Math.hypot(dx + w, dy + h) < radius;
    });
  let [low, high] = [0, 3 / width];
  for (let i = 0; i < 14; i++) {
    const s = (low + high) / 2;
    if (fits(s)) low = s;
    else high = s;
  }
  return low;
}

/** The best place between walls for a box of these proportions, and how large it can be there. */
export function room(walls: readonly Arc[], from: Vec2, width: number, height: number) {
  let best = { at: from, size: scale(walls, from, width, height) };
  for (let step = best.size * height; step > 0.02 * best.size * height; step /= 2)
    for (let better = true; better;) {
      better = false;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        // prettier-ignore
        const at: Vec2 = [best.at[0] + dx * step, best.at[1] + dy * step];
        const size = scale(walls, at, width, height);
        if (size > best.size * 1.001) [best, better] = [{ at, size }, true];
      }
    }
  return best;
}

/** The heights of numerals (pixels of the page) that can just be read, clearly, and with ease. */
const [LEAST, CLEAR, EASY] = [10, 13, 17];
/** The largest numerals, in the picture, and the distance of lines. */
const MOST = 0.1;
const LINE = 0.98;
/** How strongly numerals of this size appear, so that none jumps into the picture. */
const strength = (size: number, pixel: number) =>
  Math.max(0, Math.min(1, (size / pixel - LEAST) / (CLEAR - LEAST)));

/** A number in as few lines as can be read with ease, or else in those that let it be largest. */
function set(text: string, walls: Arc[], from: Vec2, pixel: number, width: (t: string) => number) {
  const groups = text.split('\u202f');
  let best = { size: 0, rows: [''], at: from };
  // One line more has to make the numerals clearly larger.
  const worth = (size: number, lines: number) => size / (1 + 0.2 * lines);
  for (let n = 1; n <= Math.min(groups.length, 12) && best.size < EASY * pixel; n++) {
    const per = Math.ceil(groups.length / n);
    if (Math.ceil(groups.length / per) < n) continue;
    const rows = Array.from({ length: n }, (_, i) =>
      groups.slice(i * per, (i + 1) * per).join(' '),
    );
    const box = [Math.max(...rows.map(width)) + 0.7, (n - 1) * LINE + CAPITAL + 0.6] as const;
    const found = room(walls, from, ...box);
    if (worth(found.size, n) > worth(best.size, best.rows.length)) best = { rows, ...found };
  }
  const size = Math.min(best.size, MOST);
  const top = best.at[1] + ((best.rows.length - 1) * LINE * size) / 2;
  const light = strength(size, pixel);
  return best.rows.map((row, i): Word => ({
    text: row,
    at: [best.at[0], top - i * LINE * size],
    size,
    light,
  }));
}

/** The place, or if the stone covers it, one below. */
const clear = (at: Vec2, { at: [x, y], radius }: Arc): Vec2 =>
  Math.hypot(at[0] - x, at[1] - y) < 2 * radius ? [at[0], y - 2 * radius] : at;

/**
 * What stands on the tiles round the first one, as far as the window [left, right, low, high] shows them.
 * Numbers keep clear of a stone that lies on the map.
 */
export function typeset(
  chart: Chart,
  start: Tile,
  window: readonly [number, number, number, number],
  pixel: number,
  width: (text: string) => number,
  stone: Arc,
  write: (tile: Tile) => { text: string; light: number } | null,
): Word[] {
  const words: Word[] = [];
  const visit = (tile: Tile, from: number) => {
    const walls = arcs(chart, tile);
    // A tile inside the circle of one of its walls lies in the box round that circle.
    const [left, right, low, high] = walls.reduce(
      ([a, b, c, d], { at: [x, y], radius: r, outside }) =>
        outside ? [a, b, c, d] : [Math.max(a, x - r), Math.min(b, x + r), Math.max(c, y - r), Math.min(d, y + r)], // prettier-ignore
      window,
    );
    if (Math.min(right - left, high - low) < 2 * LEAST * pixel) return;
    const said = write(tile);
    if (said)
      for (const word of set(
        said.text,
        [...walls, stone],
        clear(chart.to(middle(tile)), stone),
        pixel,
        width,
      ))
        if (word.light > 0) words.push({ ...word, light: word.light * said.light });
    for (const k of [0, 1, 2]) if (k !== from) visit(across(tile, k), k);
  };
  visit(start, -1);
  return words;
}

const divisor = (a: number, b: number): number => (b ? divisor(b, a % b) : a);
/** The cusps by name along the edge, the larger the nearer they are to the middle of the map. */
export function dial(chart: Chart, pixel: number): Word[] {
  const words: Word[] = [];
  const reach = Math.ceil(5 * chart.y);
  for (let q = chart.disc ? 0 : 1; q <= 6; q++)
    for (
      let p = q ? Math.floor(q * chart.x) - reach * q : 1;
      p <= (q ? q * chart.x + reach * q : 1);
      p++
    ) {
      if (divisor(Math.abs(p), q) !== 1) continue;
      const near = ((q * chart.x - p) ** 2 + (q * chart.y) ** 2) / chart.y;
      const size = Math.min(0.062, 0.075 / Math.sqrt(near));
      const light = 0.62 * strength(size, pixel);
      if (light === 0) continue;
      const [x, y] = chart.edge([p, q]);
      const k = 1 + 0.062 / chart.disc;
      const text = q ? `${p < 0 ? '−' : ''}${Math.abs(p)}${q > 1 ? `/${q}` : ''}` : '∞';
      words.push({ text, at: chart.disc ? [x * k, y * k] : [x, y - 0.075], size, light });
    }
  return words;
}
