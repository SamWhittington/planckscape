/** The small drawings beside the black hole. */
import type { Figure, Point } from '../../app/view';
import { eye, horizon } from '../../light/kerr';
import { lastStable } from '../../light/orbits';
import { path } from '../../light/path';
import { OUTER, WIDE, type S } from './picture';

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
