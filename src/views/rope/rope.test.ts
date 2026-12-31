import { expect, test } from 'vitest';
import { airy } from './airy';
import { exponent, slope } from './kernel';
import { exact, integral, LAID, lay, passes, slide, swing, type Way } from './rope';

test('Airy functions to nearly all digits', () => {
  // mpmath, 22 digits.
  for (const [z, Ai, Bi] of [
    [0, 0.3550280538878172, 0.6149266274460007],
    [1, 0.13529241631288141, 1.2074235949528713],
    [5, 0.00010834442813607442, 657.7920441711711],
    [8, 4.6922076160992e-8, 1199586.00412445993],
    [-2, 0.22740742820168558, -0.4123025879563985],
    [-10, 0.04024123848644319, -0.3146798296438386],
    [-30, -0.08796818845684216, -0.22444694220056632],
  ]) {
    expect(airy(z).Ai / Ai).toBeCloseTo(1, 11);
    expect(airy(z).Bi / Bi).toBeCloseTo(1, 11);
  }
});

test('the integral is that of Airy, as the notes of 1703.02076 give it, and does not change while the rope slides', () => {
  for (const [way, q, re, im] of [
    ['half', 5, 0.00546225871306883, 0.00390605983922558],
    ['half', 2, -0.00947749235179695, 0.0000355894880934511],
    ['above', 5, 0.0109245174261377, 0],
    ['below', 5, 0, 30.439706460843],
    ['below', 2, 0, -52.8087163707923],
  ] as [Way, number, number, number][]) {
    const world = { q, h: 10 };
    const far = Math.hypot(re, im);
    const miss = ([a, b]: readonly [number, number]) => Math.hypot(a - re, b - im) / far;
    expect(miss(exact(way, world)), `${way} ${q}`).toBeLessThan(1e-12);
    let rope = lay(way, LAID[way]);
    expect(miss(integral(rope, world)), `${way} ${q} laid`).toBeLessThan(1e-9);
    const before = swing(rope, world);
    for (let i = 0; i < 700; i++) rope = slide(rope, world);
    expect(miss(integral(rope, world)), `${way} ${q} slid`).toBeLessThan(1e-9);
    expect(swing(rope, world)).toBeLessThan(0.4 * before);
  }
});

test('the rope comes to hang over the right passes, and falls apart at the abyss', () => {
  const world = { q: 5, h: 10 };
  const near = (rope: ReturnType<typeof lay>) =>
    passes(world).map(
      ([a, b]) =>
        Math.min(
          ...rope.flatMap(({ x, y }) => Array.from(x, (u, i) => Math.hypot(u - a, y[i] - b))),
        ) < 0.05,
    );
  const settled = (way: Way) => {
    let rope = lay(way, LAID[way]);
    for (let i = 0; i < 1200; i++) rope = slide(rope, world);
    return rope;
  };
  expect(near(settled('half'))).toEqual([true, false, false, false]);
  const above = settled('above');
  expect(near(above)).toEqual([true, true, false, false]);
  expect(above.length).toBe(2);
  expect(near(settled('below'))).toEqual([true, true, true, true]);
});

test('slopes and passes', () => {
  for (const q of [0.4, 2, 6])
    for (const [x, y] of passes({ q, h: 7 }))
      expect(Math.hypot(...slope(x, y, q, 7))).toBeLessThan(1e-12);
  const [x, y, d] = [1.3, -0.7, 1e-6];
  const [a, b] = [exponent(x + d, y, 3, 7), exponent(x - d, y, 3, 7)];
  slope(x, y, 3, 7).forEach((s, k) => expect((a[k] - b[k]) / (2 * d)).toBeCloseTo(s, 6));
  // The weights of the passes: exp(-+ 4 pi^2 / h).
  expect(exponent(2, 1, 5, 10)[0]).toBeCloseTo((-4 * Math.PI ** 2) / 10, 12);
});
