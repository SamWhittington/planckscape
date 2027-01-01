/** The small drawings of the scenes, as minis.json holds them: `npx vitest run src/views/penrose -u` makes them anew. */
import type { Mini } from '../../app/view';
import type { Vec2 } from '../../kernel/types';
import type { Line, Space } from '../../causal/space';
import { zigzag } from './chart';

const [WIDE, HIGH] = [84, 62];
const SHOWN = new Set([
  'horizon',
  'infinity',
  'wall',
  'ages',
  'singularity',
  'centre',
  'star',
  'edge',
]);

export function mini(space: Space): Mini {
  const { box, endless, lines } = space.draw();
  const size = [box[1] - box[0], box[3] - box[2]];
  // Of what goes on for ever, the part round our universe.
  const part = endless ? [size[0] > 1.5 ? [-2.6, 1.6] : [-0.1, 1.1], size[1] > 2.3 && size[0] > 1.5 ? [-0.8, 3] : [0, 2]] : [[box[0], box[1]], [box[2], box[3]]]; // prettier-ignore
  const scale = Math.min((WIDE - 6) / (part[0][1] - part[0][0]), (HIGH - 6) / (part[1][1] - part[1][0]));
  const middle = part.map(([a, b]) => (a + b) / 2);
  const more = 2 / scale;
  const inside = ([x, y]: Vec2) => x >= part[0][0] - more && x <= part[0][1] + more && y >= part[1][0] - more && y <= part[1][1] + more; // prettier-ignore
  const out = new Map<string, string>();
  const draw = ({ kind, points }: Line) => {
    const fine = kind === 'singularity' ? zigzag(points, 3.4 / scale, 1.1 / scale) : thin(points, 0.4 / scale);
    // Only what lies within the part, in pieces.
    let text = '';
    let pen = false;
    for (const p of endless ? dense(fine, 1.5 / scale) : fine) {
      if (!inside(p)) {
        pen = false;
        continue;
      }
      const [x, y] = [WIDE / 2 + (p[0] - middle[0]) * scale, HIGH / 2 - (p[1] - middle[1]) * scale];
      text += `${pen ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
      pen = true;
    }
    if (text.includes('L')) out.set(kind, (out.get(kind) ?? '') + text);
  };
  lines.filter((l) => SHOWN.has(l.kind)).forEach(draw);
  return [...out];
} // prettier-ignore

/** Without the points that a straight line would pass as well. */
function thin(points: readonly Vec2[], miss: number): Vec2[] {
  if (points.length < 3) return [...points];
  const [a, b] = [points[0], points.at(-1)!];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const long = Math.hypot(dx, dy) || 1;
  let [worst, at] = [0, 0];
  points.forEach(([x, y], i) => {
    const off = Math.abs((x - a[0]) * dy - (y - a[1]) * dx) / long;
    if (off > worst) [worst, at] = [off, i];
  });
  if (worst < miss) return [a, b];
  return [...thin(points.slice(0, at + 1), miss).slice(0, -1), ...thin(points.slice(at), miss)];
}
/** With points at least so close. */
const dense = (points: readonly Vec2[], step: number): Vec2[] =>
  points.flatMap((p, i) => {
    if (!i) return [p];
    const a = points[i - 1];
    const n = Math.ceil(Math.hypot(p[0] - a[0], p[1] - a[1]) / step);
    return Array.from({ length: n }, (_, k): Vec2 => [
      a[0] + ((p[0] - a[0]) * (k + 1)) / n,
      a[1] + ((p[1] - a[1]) * (k + 1)) / n,
    ]);
  });
