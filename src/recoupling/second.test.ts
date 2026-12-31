import { expect, test } from 'vitest';
import { amplitudes, steps } from './coherent';
import { grain } from './grain';
import { ratio } from './likeness';
import { heights, quantum, sixJs, volume, type Four } from './node';
import { racah } from './racah';
import { wave } from './regge';
import { square } from './shapes';
import { chord, Shapes } from './space';

/** Numbers of a second program, which somebody wrote from the papers alone, without having seen this code. */

test('volumes of the grain with which the view opens, and of a small one', () => {
  const list = (js: Four) => heights(js).map(volume);
  [
    12.235148801495, 11.027494636895, 9.7435151426801, 8.3431198312441, 6.7461311375097,
    4.7373475156833, 0,
  ].forEach((v, i) => expect(list([7, 9, 14, 10])[i]).toBeCloseTo(v, 10));
  [2.6073487161763, 1.926418902381, 1.0718766025871].forEach((v, i) =>
    expect(list([2.5, 4, 3.5, 3])[i]).toBeCloseTo(v, 11),
  );
});

test('6j symbols, the formula of Ponzano and Regge, and a symbol of the quantum group', () => {
  const list: [Four, number, number, number, number][] = [
    [[7, 9, 14, 10], 9, 16, 0.014744006859853, 0.014714005592431],
    [[28, 24, 30, 22], 17, 24, -0.00065486624288175, -0.00052179986560232],
    [[10, 10, 10, 10], 11, 16, 0.015996253631613, 0.016624843050861],
  ];
  for (const [[a, b, c, d], k, l, exact, regge] of list) {
    expect(racah(a, b, k, c, d, l)).toBeCloseTo(exact, 14);
    const squares = [a, b, c, d].map((j) => (j + 0.5) ** 2) as never;
    const q2 = square((k + 0.5) ** 2, (l + 0.5) ** 2, squares, 0)[0];
    expect(wave([a, b, c, d], k, l, q2) / Math.sqrt((2 * k + 1) * (2 * l + 1))).toBeCloseTo(
      regge,
      13,
    );
  }
  const { ks, ls, all } = sixJs([7, 9, 14, 10], 116);
  const size = Math.sqrt(quantum(21, 116) * quantum(27, 116));
  expect(all[ls.indexOf(13) * ks.length + ks.indexOf(10)] / size).toBeCloseTo(0.00062811785698, 13);
});

test('how alike two coherent states are', () => {
  const areas: Four = [6.5, 6.5, 6.5, 7.5];
  const shapes = new Shapes(areas);
  const state = (P: number, S: number) =>
    amplitudes(
      ratio(P, S, Math.sqrt(square(P, S, shapes.squares, 0)[0]), areas),
      steps([6, 6, 6, 7], 12),
    );
  const [one, two] = [state(64, 55), state(25, 100)];
  const [x, y] = one.reduce(
    ([s, t], [a, b], i) => [s + a * two[i][0] + b * two[i][1], t + a * two[i][1] - b * two[i][0]],
    [0, 0],
  );
  expect(x * x + y * y).toBeCloseTo(0.304051141389, 11);
});

test('one grain in a sphere and one in hyperbolic space, with the same angles but two', () => {
  const [r, areas] = [116, [7.5, 9.5, 14.5, 10.5] as Four];
  const shapes = new Shapes(areas, r);
  const [P, S] = [chord(10.5, r), chord(13.5, r)];
  const q = Math.sqrt(square(P, S, shapes.squares, shapes.e)[0]);
  // Cosines between the normals of the faces 12, 13, 14, 23, 24 and 34.
  const gold = {
    1: [-0.22071974, -0.01902864, 0.13934355, -0.37013955, 0.29652073, -0.64803135],
    [-1]: [-0.22071974, -0.74178856, 0.13934355, -0.37013955, -0.46538662, -0.64803135],
  };
  for (const sign of [1, -1] as const) {
    const [p, turn] = shapes.read([P, S, sign * q]);
    const g = grain(areas, p, turn, r)!;
    expect(Math.sign(g.k)).toBe(sign);
    // Face (n, h) is a unit vector (n, 2 h sqrt|k|) of four dimensions, whose last sign is that of k.
    const found = [
      [0, 1],
      [0, 2],
      [0, 3],
      [1, 2],
      [1, 3],
      [2, 3],
    ].map(([i, j]) => {
      const [a, b] = [g.faces[i], g.faces[j]];
      return a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + 4 * g.k * a[3] * b[3];
    });
    gold[sign].forEach((v, i) => expect(found[i]).toBeCloseTo(v, 7));
  }
});
