import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import * as exact from './fixture';
import { generate } from './generate';
import { js32 } from './js32';

const { code } = generate('src/kernel/fixture.ts');
const single = js32<typeof exact>('src/kernel/fixture.ts');
const relative = (a: number, b: number) => Math.abs(a - b) / (Math.abs(b) + 1);

const kernel = (body: string) => {
  const file = join(mkdtempSync(join(tmpdir(), 'kernel-')), 'k.ts');
  writeFileSync(file, body);
  return generate(file).code;
};

describe('GLSL', () => {
  test('carries what it needs and nothing else', () => {
    expect(code).toContain('float twice(float x)');
    expect(code).not.toContain('thrice');
    expect(code).toContain('uniform vec4 masses[4];');
    expect(code).toContain('struct Step { vec4 m0; vec3 m1; float m2; int m3; };');
  });

  test('defines everything before its use', () => {
    const names = ['twice', 'Step', 'start', 'Pair', 'RATE', 'pow3_'];
    for (const name of names) {
      const first = code.search(new RegExp(`\\b${name}\\b`));
      expect(code.slice(0, first).split('\n').at(-1), name).toMatch(
        /^(float |struct |Step |const float |const int |vec4 )$/,
      );
    }
  });

  test('never prints an integer where a float is meant', () => {
    const numbers = code.match(/(?<![\w.[])\d+(?![\w.\]])/g) ?? [];
    // Those left are Int: of the loops and of the integer part of a tuple.
    expect(new Set(numbers)).toEqual(new Set(['0', '1', '2', '3', '4', '7', '9']));
  });
});

test('32 bits follow 64 bits to rounding', () => {
  exact.masses.push([1, 2, 0.5, 3], [-1, 0, 0.25, 1], [0, -2, 1, 2], [2, 2, 2, 0.5]);
  single.masses.push(...exact.masses);
  for (let i = 0; i < 200; i++) {
    const [x, y] = [Math.sin(7 * i) * 3, Math.cos(11 * i) * 3];
    const pairs = [
      [single.powers(Math.fround(x), Math.fround(y)), exact.powers(Math.fround(x), Math.fround(y))],
      [single.branches(Math.fround(x), i % 14), exact.branches(Math.fround(x), i % 14)],
      [single.tuples(Math.fround(x)), exact.tuples(Math.fround(x))],
      [single.functions(Math.fround(x)), exact.functions(Math.fround(x))],
      [[single.pull(Math.fround(x), 1)], [exact.pull(Math.fround(x), 1)]],
    ];
    for (const [a, b] of pairs)
      a.forEach((v, k) => {
        expect(Math.fround(v)).toBe(v);
        expect(relative(v, b[k])).toBeLessThan(1e-5);
      });
  }
});

describe('what is not in the language is refused, with its place', () => {
  const cases: [string, string, RegExp][] = [
    ['recursion', 'export function f(x: number): number { return f(x); }', /recursive/],
    ['a type left out', 'export function f(x): number { return x; }', /type is missing/],
    [
      'a parameter changed',
      'export function f(x: number): number { x += 1; return x; }',
      /assigned/,
    ],
    [
      'a constant changed',
      'export function f(x: number): number { const y = x; y += 1; return y; }',
      /assigned/,
    ],
    [
      'a quotient of integers',
      'type Int = number; export function f(n: Int): number { return n / 2; }',
      /quotient/,
    ],
    [
      'a word of GLSL',
      'export function f(sample: number): number { return sample; }',
      /GLSL keeps/,
    ],
    [
      'a name that hides a function',
      'export function f(x: number): number { const sin = Math.sin(x); return sin; }',
      /GLSL keeps/,
    ],
    [
      'a power that is not whole',
      'export function f(x: number): number { return x ** 0.5; }',
      /powers/,
    ],
    ['strings', 'export function f(x: number): number { return "a".length; }', /not a number/],
    ['an unknown name', 'export function f(x: number): number { return x + y; }', /unknown name/],
    [
      'too many parts',
      'type Vec2 = readonly [number, number]; export function f(v: Vec2): number { return v[2]; }',
      /indexed/,
    ],
    [
      'a wrong count',
      'function g(x: number): number { return x; } export function f(x: number): number { return g(x, x); }',
      /arguments/,
    ],
    [
      'a choice of tuples',
      'type P = readonly [number, number, number, number, number]; export function f(p: P, q: P): number { const r: P = p[0] > 0 ? p : q; return r[0]; }',
      /only with if/,
    ],
    [
      'side effects at the top',
      'let x = 1; export function f(): number { return 1; }',
      /at the top/,
    ],
  ];
  test.each(cases)('%s', (_, body, why) => {
    expect(() => kernel(body)).toThrow(why);
    expect(() => kernel(body)).toThrow(/k\.ts:1: /);
  });
});

test('long sums are printed in no time', () => {
  const sum = Array.from({ length: 400 }, (_, i) => `x * ${i}`).join(' + ');
  const started = performance.now();
  kernel(`export function f(x: number): number { return ${sum}; }`);
  expect(performance.now() - started).toBeLessThan(20_000);
});
