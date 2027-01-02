/** The small drawings beside the black hole. */
import type { Figure, Point } from '../../app/view';
import { eye, horizon } from '../../light/kerr';
import { fallTime, lastStable } from '../../light/orbits';
import { path } from '../../light/path';
import { floor, inner, OUTER, radiusOf, WIDE, type S } from './picture';

/** The way of the light that is seen at a place of the picture, from the side. */
export function way(at: Point, s: S): Figure {
  const [a, q2, r] = [s.spin, s.charge ** 2, s.camera[2]];
  const [x, y] = [at.x * WIDE, at.y * WIDE];
  const m = Math.hypot(1, x, y);
  const ray = eye(r, Math.PI / 2 - s.camera[1], a, q2, [-1 / m, -y / m, x / m], false);
  const places = path(ray, a, q2, 60);
  // Seen from 35 degrees above the disc, with the eye far to the right.
  const [up, side, size, half] = [0.6, -1.25, 6.4, 112];
  const look = ([px, py, pz]: readonly number[]) => {
    const [u, v] = [
      px * Math.cos(side) - py * Math.sin(side),
      px * Math.sin(side) + py * Math.cos(side),
    ];
    return {
      at: [half + size * -v, 92 + size * (pz * Math.cos(up) - u * Math.sin(up))] as const,
      near: u * Math.cos(up) + pz * Math.sin(up),
    };
  };
  const ball = 1 / horizon(a, q2);
  const circle = (R: number) =>
    Array.from(
      { length: 73 },
      (_, i) => look([R * Math.cos((i * Math.PI) / 36), R * Math.sin((i * Math.PI) / 36), 0]).at,
    );
  const seen = places.map(look);
  const hidden = (p: (typeof seen)[number]) =>
    p.near < 0 && Math.hypot(p.at[0] - half, p.at[1] - 92) < size * ball;
  // The way in pieces: what is behind the hole is faint.
  const pieces: { points: (readonly [number, number])[]; faint: boolean }[] = [];
  seen.forEach((p) => {
    const faint = hidden(p);
    const last = pieces.at(-1);
    if (last?.faint === faint) last.points.push(p.at);
    else pieces.push({ points: [...(last ? [last.points.at(-1)!] : []), p.at], faint });
  });
  const round = Array.from({ length: 49 }, (_, i): [number, number] => [
    half + size * ball * Math.cos((i * Math.PI) / 24),
    92 + size * ball * Math.sin((i * Math.PI) / 24),
  ]);
  const dark = Math.hypot(...places.at(-1)!) < 2 * ball;
  return {
    title: dark
      ? 'This light would have to come out of the hole: dark'
      : 'The way of the light to your eye, from the side',
    box: [226, 168],
    lines: [
      { points: circle(lastStable(a, q2)), colour: '#8a6a3a', faint: true },
      { points: circle(OUTER), colour: '#8a6a3a', faint: true },
      { points: round, colour: '#5b6577', fill: '#000', closed: true },
      ...pieces.map((p) => ({ ...p, colour: '#e9c46a' })),
    ],
  };
}

/** The clock of one who falls from rest far away: how much is left on it at each radius, evenly in the square root of that. */
const POINTS = 1200;
const FAR = 280;
let known = { key: '', end: 0, left: new Float64Array(0) };
function clock(a: number, q2: number, th: number) {
  const key = [a, q2, th.toFixed(3)].join();
  if (key !== known.key) {
    const end = floor(a, q2);
    const left = new Float64Array(POINTS + 1);
    const step = (Math.sqrt(FAR) - Math.sqrt(end)) / POINTS;
    const at = (i: number) => (Math.sqrt(end) + i * step) ** 2;
    for (let i = 1; i <= POINTS; i++) left[i] = left[i - 1] + fallTime(at(i), at(i - 1), th, a, q2, 2); // prettier-ignore
    known = { key, end, left };
  }
  const { end, left } = known;
  const step = (Math.sqrt(FAR) - Math.sqrt(end)) / POINTS;
  return (r: number): number => {
    const x = Math.min(POINTS, Math.max(0, (Math.sqrt(r) - Math.sqrt(end)) / step));
    const i = Math.min(POINTS - 1, Math.floor(x));
    return left[i] + (x - i) * (left[i + 1] - left[i]);
  };
}

/** The drawing: its box, the place of the centre in it, and how far it reaches to the right and up. */
const [WIDTH, HEIGHT, LEFT, BASE, LONG, HIGH] = [226, 172, 12, 30, 164, 130];
/** So much of the way out is seen above the place where one is; deep down the drawing no longer grows. */
const ABOVE = 1.35;
const DEEP = 4;

/**
 * Where one is: the radius against the clock of one who falls, with the horizons and the centre. What is past is bright, and
 * what is to come faint. It is drawn the larger the deeper one is.
 */
export function course(s: S): Figure {
  const [a, q2, th, r] = [s.spin, s.charge ** 2, Math.PI / 2 - s.camera[1], radiusOf(s)];
  const falls = s.observer === 'falls';
  const [end, outer, last] = [floor(a, q2), 1 / horizon(a, q2), inner(a, q2)];
  const top = Math.max(DEEP, ABOVE * r);
  const left = clock(a, q2, th);
  const at = (r: number): [number, number] => [LEFT + LONG * (1 - left(r) / left(top)), BASE + (HIGH * r) / top]; // prettier-ignore
  const level = (r: number, colour: string, faint = true) => ({
    points: [
      [LEFT, at(r)[1]],
      [LEFT + LONG + 5, at(r)[1]],
    ] as const,
    colour,
    faint,
  });
  const way = (from: number, to: number) =>
    Array.from({ length: 41 }, (_, i) => at(to + (from - to) * (1 - i / 40) ** 2));
  const [x, y] = at(r);
  const dot = Array.from({ length: 17 }, (_, i): [number, number] => [
    x + 3.4 * Math.cos((i * Math.PI) / 8),
    y + 3.4 * Math.sin((i * Math.PI) / 8),
  ]);
  const over = falls && s.depth === 1;
  const arrives = end < last + 0.01 * (outer - last);
  // Names stand where they have room: that of the centre below its line, the others above theirs.
  const roomy = (from: number, to: number) => at(to)[1] - at(from)[1] > 13;
  const stable = lastStable(a, q2);
  // Too near to the horizon, its line would run through the name of that.
  const apart = top > stable && roomy(outer, stable);
  const word = (r: number, text: string) => ({ at: [LEFT + 2, at(r)[1] + 4] as const, text });
  return {
    title: over
      ? arrives
        ? 'The end of your fall. What a real inner horizon is like, nobody knows'
        : 'The end of your fall, just before the centre, where the theory ends too'
      : !falls
        ? 'You hover here. Faint: the fall of one who passes you from rest far away'
        : r < outer
          ? 'Within the horizon: whatever you do, the radius becomes less'
          : 'You fall: the radius against your clock, and faint what is to come',
    box: [WIDTH, HEIGHT],
    lines: [
      // All that lies within the horizon.
      {
        points: [[LEFT, BASE], [LEFT + LONG + 5, BASE], [LEFT + LONG + 5, at(outer)[1]], [LEFT, at(outer)[1]]], // prettier-ignore
        colour: 'none',
        fill: '#3d5a8f',
        closed: true,
        faint: true,
      },
      level(0, '#ff8a70', false),
      level(outer, '#9fb4d8', false),
      ...(arrives ? [level(last, '#c3a1ff')] : []),
      ...(apart ? [level(stable, '#c79a55')] : []),
      { points: way(r, end), colour: '#e9c46a', faint: true },
      { points: falls ? way(top, r) : [[LEFT, y], [x, y]], colour: '#e9c46a' }, // prettier-ignore
      { points: dot, colour: '#fff3d6', fill: '#e9c46a', closed: true },
    ],
    words: [
      { at: [LEFT + 2, BASE - 12], text: a ? 'singularity, a ring' : 'singularity' },
      word(outer, 'horizon'),
      ...(arrives && roomy(0, last) && roomy(last, outer) ? [word(last, 'inner horizon')] : []),
      ...(apart ? [word(stable, 'last stable circle')] : []),
      { at: [x + 8, y + 5], text: `${r.toFixed(r < 10 ? 2 : 1)} M` },
      { at: [WIDTH - 82, 3], text: falls ? 'your clock →' : 'their clock →' },
    ],
  };
}
