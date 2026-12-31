import type { Vec4 } from '../../kernel/types';
import { phase, power } from './kernel';
import { LENGTH, type Place } from './loop';

const dot = (p: Place, q: Place) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];

/** Power in the harmonic m and the direction (longitude, latitude), in units of G mu^2: as waves.glsl does it. */
export function towards(
  a: readonly Place[],
  b: readonly Place[],
  m: number,
  lon: number,
  lat: number,
): number {
  const n: Place = [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
  const e: Place = [-Math.sin(lon), Math.cos(lon), 0];
  const f: Place = [-Math.sin(lat) * Math.cos(lon), -Math.sin(lat) * Math.sin(lon), Math.cos(lat)];
  // The wave of a runs the other way: u = s - t, and its integral is that of a run through backwards.
  const [U, V] = [[...a].reverse(), b].map((p) => {
    const sum = [0, 0, 0, 0];
    const d = 1 / (p.length - 1);
    for (let i = 0; i + 1 < p.length; i++) {
      const r = [0, 1, 2].map((k) => (p[i + 1][k] - p[i][k]) / (LENGTH * d)) as Place;
      const [c, s] = phase(
        m,
        (i + 0.5) * d,
        (dot(n, p[i]) + dot(n, p[i + 1])) / (2 * LENGTH),
        dot(n, r),
        d,
      );
      const [x, y] = [dot(e, r), dot(f, r)];
      sum[0] += x * c;
      sum[1] += x * s;
      sum[2] += y * c;
      sum[3] += y * s;
    }
    return sum as unknown as Vec4;
  });
  return power(m, U, V);
}

/** The same in all directions together. */
export function radiated(a: readonly Place[], b: readonly Place[], m: number, rows = 40): number {
  let sum = 0;
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < 2 * rows; j++) {
      // Even steps in the height z, as Archimedes would have them.
      const z = (2 * i + 1) / rows - 1;
      sum += towards(a, b, m, ((j + 0.5) * Math.PI) / rows, Math.asin(z));
    }
  return (sum * 4 * Math.PI) / (2 * rows * rows);
}

/** Two circles: with the sense 1 a circle that collapses and opens again, with -1 a doubled rod that turns. */
export function circles(sense: number, n: number): [Place[], Place[]] {
  const round = (sense: number) =>
    Array.from({ length: n + 1 }, (_, i): Place => {
      const u = (LENGTH * i) / n;
      return [Math.cos(u), sense * Math.sin(u), 0];
    });
  return [round(1), round(sense)];
}

/** The string of Allen, Casper and Ottewill: a runs up and down a line, b round a circle. */
export function lineAndCircle(n: number): [Place[], Place[]] {
  const at = (i: number) => (LENGTH * i) / n;
  return [
    Array.from({ length: n + 1 }, (_, i) => [0, 0, Math.min(at(i), LENGTH - at(i))] as Place),
    Array.from({ length: n + 1 }, (_, i) => [Math.sin(at(i)), -Math.cos(at(i)), 0] as Place),
  ];
}
