import { useSyncExternalStore } from 'react';
import type { Drawing } from './show';
import type { Figure } from './view';

/** The small drawing, if its place is here: whether it moves with the picture may decide that. */
export default function Inset({
  drawing,
  here,
}: {
  drawing: Drawing;
  here: (live: boolean) => boolean;
}) {
  const now = useSyncExternalStore(drawing.subscribe, drawing.get);
  return now && here(now.live) && <Drawn figure={now.figure} />;
}

function Drawn({ figure }: { figure: Figure }) {
  const [w, h] = figure.box;
  const path = (points: Figure['lines'][number]['points'], closed?: boolean) =>
    points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${(h - y).toFixed(2)}`).join('') +
    (closed ? 'Z' : '');
  return (
    <figure className="inset">
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={figure.title}>
        {figure.lines.map((l, i) => (
          <path
            key={i}
            d={path(l.points, l.closed)}
            stroke={l.colour}
            fill={l.fill ?? 'none'}
            opacity={l.faint ? 0.35 : 1}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {figure.words?.map((t) => (
          <text key={t.text} x={t.at[0]} y={h - t.at[1]} fill={t.colour}>
            {t.text}
          </text>
        ))}
      </svg>
      <figcaption>{figure.title}</figcaption>
    </figure>
  );
}
