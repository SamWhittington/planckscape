import { describe, expect, test } from 'vitest';
import gold from '../../oracles/kerr.json';
import type { Vec3, Vec4 } from '../kernel/types';
import { js32 } from '../kernel/js32';
import * as kerr from './kerr';

const { eye, trace } = kerr;
const angle = (a: readonly number[], b: readonly number[]) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const turn = (x: number) => Math.abs(Math.atan2(Math.sin(x), Math.cos(x)));
/** Follows a ray of the reference: everything between the horizon and far away counts as disc. */
const follow = (c: (typeof gold)[number], fine: number, k = kerr) =>
  k.trace(
    k.eye(c.r, c.th, c.a, c.q2, c.look as never, c.fall),
    c.a,
    c.q2,
    1 / k.horizon(c.a, c.q2),
    1e9,
    false,
    c.fall,
    fine,
    4000,
  );

/** The passages in the order in which the ray, going back, makes them. */
const passagesOf = ([radii, angles]: kerr.Light) =>
  radii.flatMap((r, i) => (r > 0 ? [[r, angles[i]]] : [])).reverse();

describe('the observer', () => {
  /** The inverse metric on two covariant momenta (t, r, theta, phi), Boyer-Lindquist. */
  const dot = (p: number[], q: number[], r: number, th: number, a: number, q2: number) => {
    const s2 = Math.sin(th) ** 2;
    const S = r * r + a * a * (1 - s2);
    const D = r * r - 2 * r + a * a + q2;
    const P = (x: number[]) => (r * r + a * a) * x[0] + a * x[3];
    const W = (x: number[]) => a * s2 * x[0] + x[3];
    return ((-P(p) * P(q)) / D + D * p[1] * q[1] + p[2] * q[2] + (W(p) * W(q)) / s2) / S;
  };

  test.each([
    ['hovers', false, 5],
    ['falls, outside', true, 5],
    ['falls, inside', true, 1.1],
  ])('who %s sees light in a frame of right angles', (_, fall, r) => {
    const [a, q2, th] = [0.8, 0.1, 1.1];
    const D = r * r - 2 * r + a * a + q2;
    const looks: Vec3[] = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
      [0.6, 0, -0.8],
      [-0.36, 0.48, 0.8],
    ];
    const momenta = looks.map((look) => {
      const [[s, , c], [x, , z, w], [E, L]] = eye(r, th, a, q2, look, fall);
      // Mino time runs backwards, so that p_theta = -d theta, p_r = w' r^2 / Delta.
      return [-E, (w * r * r) / D, z * s - x * c, L];
    });
    looks.forEach((m, i) =>
      looks.forEach((n, j) => {
        const cos = m[0] * n[0] + m[1] * n[1] + m[2] * n[2];
        expect(dot(momenta[i], momenta[j], r, th, a, q2)).toBeCloseTo(cos - 1, 9);
      }),
    );
  });

  test('who falls sees more of the light ahead shifted than who hovers', () => {
    const ahead = (fall: boolean) => eye(4, 1.2, 0, 0, [-1, 0, 0], fall)[2][0];
    expect(ahead(false)).toBeCloseTo(Math.sqrt(0.5), 12);
    expect(ahead(true)).toBeCloseTo(1 - Math.sqrt(0.5), 12);
  });
});

describe('against an integration that knows only the metric (oracles/kerr.py)', () => {
  test('rays end where they should', () => {
    for (const c of gold) {
      const [, , [x, y, z, fate]] = follow(c, 8);
      expect(fate, JSON.stringify(c)).toBe(c.far ? 1 : 0);
      if (c.far) expect(angle([x, y, z], c.far)).toBeLessThan(2e-7);
    }
  });

  test('and cross the equator where they should', () => {
    let passages = 0;
    for (const c of gold) {
      const found = passagesOf(follow(c, 8));
      expect(found.length).toBe(c.passages.length);
      c.passages.forEach(([r, phi], i) => {
        passages++;
        expect(Math.abs(found[i][0] / r - 1), JSON.stringify(c)).toBeLessThan(2e-7);
        expect(turn(found[i][1] - phi), JSON.stringify(c)).toBeLessThan(1e-6);
      });
    }
    expect(passages).toBeGreaterThan(70);
  });

  test('the usual step errs by less than a tenth of a pixel, in 32 bits too', () => {
    const single = js32<typeof kerr>('src/light/kerr.ts');
    for (const k of [kerr, single]) {
      const errors = gold.flatMap((c) => {
        const [, , out] = follow(c, 1, k);
        expect(out[3]).toBe(c.far ? 1 : 0);
        return c.far ? [angle(out, c.far)] : [];
      });
      errors.sort((a, b) => a - b);
      expect(errors[errors.length >> 1]).toBeLessThan(2e-5);
      expect(errors.at(-1)).toBeLessThan(2e-3);
    }
  });

  test('halving the step divides the error by about sixteen', () => {
    const c = gold.find((x) => x.far && x.a === 0.94 && !x.fall)!;
    const e = [1, 2, 4].map((fine) => angle(follow(c, fine)[2], c.far!));
    expect(e[0] / e[1]).toBeGreaterThan(10);
    expect(e[1] / e[2]).toBeGreaterThan(10);
  });
});

/** Light seen from very far away, at the place (x, y) on the sky, by an observer at the angle th. */
const distant = (x: number, y: number, th: number, a: number): kerr.Ray => {
  const [s, c] = [Math.sin(th), Math.cos(th)];
  const L = -x * s;
  const n: Vec4 = [s, 0, c, 0];
  const v: Vec4 = [-y * c, x, y * s, 1];
  return [n, v, [1, L, y * y + (a * s - L / s) ** 2]];
};

describe('published numbers', () => {
  test('the lensing bands of a hole without spin (Gralla, Holz and Wald, 1906.00873)', () => {
    const passes = (b: number) => {
      const th = 1e-4;
      return passagesOf(trace(distant(b, 0, th, 0), 0, 0, 2, 1e9, false, false, 4, 4000)).length;
    };
    const edge = (lo: number, hi: number, n: number) => {
      const up = passes(hi) >= n;
      for (let i = 0; i < 40; i++) {
        const b = (lo + hi) / 2;
        if (passes(b) >= n === up) hi = b;
        else lo = b;
      }
      return (lo + hi) / 2;
    };
    // Between these impact parameters light passes the plane twice, and three times.
    expect(edge(4, 5.15, 2)).toBeCloseTo(5.0151355, 4);
    expect(edge(5.21, 7, 2)).toBeCloseTo(6.1675668, 4);
    expect(edge(5.1, 5.194, 3)).toBeCloseTo(5.1878082, 4);
    expect(edge(5.2, 5.4, 3)).toBeCloseTo(5.2279386, 4);
  });

  test('two passages through the disc of a hole of spin 0.94, to ten digits', () => {
    const ray = distant(3.1, 4.3, (17 * Math.PI) / 180, 0.94);
    const light = trace(ray, 0.94, 0, 1.4, 1e9, false, false, 40, 40000);
    const [[first], [second]] = passagesOf(light);
    expect(first).toBeCloseTo(3.91084446300337, 9);
    expect(second).toBeCloseTo(3.21129597574709, 9);
    expect(light[3]).toBe(2);
    expect(light[2][3]).toBe(1);
  });
});

test('from deep inside every ray arrives in the 240 steps that the picture allows it', () => {
  for (const [a, q2, r] of [
    [0, 0, 0.045],
    [0.1, 0, 0.045],
    [0.3, 0, 0.0537],
    [0.5, 0.25, 0.2985],
    [0.94, 0, 0.6616],
  ]) {
    let other = 0;
    for (let i = 0; i < 300; i++) {
      const z = 1 - (2 * i + 1) / 300;
      const s = Math.sqrt(1 - z * z);
      const look: Vec3 = [z, s * Math.cos(2.4 * i), s * Math.sin(2.4 * i)];
      const fate = (fine: number, steps: number) =>
        trace(eye(r, 1.4, a, q2, look, true), a, q2, 1e9, 1e9, false, true, fine, steps)[2][3];
      if (fate(1, 240) !== fate(4, 4000)) other++;
    }
    // Only rays at the very edge of the dark, which circle for long.
    expect(other, `spin ${a}, radius ${r}`).toBeLessThan(6);
  }
});

test('inside the hole no fate depends on the step, and nothing shines in the dark ahead', () => {
  let other = 0;
  for (const [a, depth] of [
    [0.8, 1.565],
    [0.94, 1.2],
    [0.5, 1.4],
  ]) {
    const inner = 1 - Math.sqrt(1 - a * a);
    for (let i = 0; i < 400; i++) {
      const z = 1 - (2 * i + 1) / 400;
      const s = Math.sqrt(1 - z * z);
      const ray = eye(
        Math.max(depth, 1.2 * inner),
        1.5,
        a,
        0,
        [z, s * Math.cos(2.4 * i), s * Math.sin(2.4 * i)],
        true,
      );
      const fate = (fine: number) =>
        trace(ray, a, 0, 1e9, 1e9, false, true, fine, 400 * fine)[2][3];
      if (fate(1) !== fate(8)) other++;
    }
  }
  expect(other).toBeLessThan(4);
  // Rays that turn hardly outside the horizon once came back through the hole as light.
  for (let j = -15; j <= 15; j++)
    for (let i = -30; i <= 10; i++) {
      const m = Math.hypot(1, i / 200, j / 200);
      const ray = eye(1.565, 1.51, 0.8, 0, [-1 / m, -j / 200 / m, i / 200 / m], true);
      expect(trace(ray, 0.8, 0, 1e9, 1e9, false, true, 1, 400)[2][3]).not.toBe(1);
    }
});
