import { describe, expect, test } from 'vitest';
import gold from '../../../oracles/radiation.json';
import { filmOf, fourier } from './film';
import { F, law, light, outgoing, ray, temperature, velocity, type Grain } from './kernel';
import { created, missing, modeOf } from './modes';

describe('the waves of one energy', () => {
  test.each(gold.spectrum.values.map((v) => [`${v.kind}, κ = ${v.kappa}`, v] as const))(
    'as many particles at each energy as by the other program: %s',
    (_, { kind, kappa, pairs }) => {
      for (const [q, number] of pairs)
        expect(Math.abs(created(kind as Grain, kappa, q) / number - 1)).toBeLessThan(1e-5);
    },
  );

  test.each(gold.waves.values.map((v) => [v.kind, v] as const))(
    'the plane waves far away are those of the other program: %s',
    (kind, { kappa, omega, out, back, plus, minus }) => {
      const { waves } = modeOf(kind as Grain, kappa, omega, 8);
      [out, back, plus, minus].forEach((w, i) => {
        expect(Math.abs(waves[i].k - w.k)).toBeLessThan(2e-4);
        expect(Math.abs(waves[i].velocity - w.velocity)).toBeLessThan(2e-4);
        expect(waves[i].sign).toBe(w.norm);
      });
    },
  );

  test('the norm that comes in is the norm that leaves, and the errors fall as the grid gets finer', () => {
    for (const grain of ['slow', 'fast'] as const)
      for (const kappa of [0.1, 0.17, 0.24])
        for (const q of [1, 2.3, 4]) expect(Math.abs(missing(grain, kappa, q))).toBeLessThan(2e-5);
    const truth = gold.spectrum.values[1].pairs[0];
    const error = (cells: number) => Math.abs(created('slow', 0.24, truth[0], cells) - truth[1]);
    expect(error(6)).toBeLessThan(error(4) / 5);
  });

  test('for weak gravity the number tends to Hawking’s law, with a correction that falls faster than κ²', () => {
    const miss = (kappa: number) => Math.abs(created('slow', kappa, 2, 6) / law(2) - 1);
    expect(miss(0.12)).toBeLessThan(miss(0.24) / 8);
    expect(miss(0.1)).toBeLessThan(1e-5);
  });

  test('near the horizon the field solves the wave equation', () => {
    // Put into the equation with derivatives by other differences, of fourth order, it leaves next to nothing.
    const [kappa, omega] = [0.16, 1.5 * temperature(0.16)];
    const { f, pi, from } = modeOf('slow', kappa, omega, 8);
    const d = (x: Float64Array, i: number) => (8 * (x[i + 1] - x[i - 1]) - (x[i + 2] - x[i - 2])) * (8 / 12); // prettier-ignore
    const v = (i: number) => velocity(from + i / 8, kappa);
    const flow = pi.map((p) => p.map((x, i) => x * v(i)));
    let worst = 0;
    for (let i = 60; i < 180; i++) {
      // −iω φ = −v φ′ + π and −iω π = −(v π)′ − F² φ.
      const one = omega * f[1][i] + v(i) * d(f[0], i) - pi[0][i];
      const two = omega * pi[1][i] + d(flow[0], i) - (f[0][i + 8] - 2 * f[0][i] + f[0][i - 8]);
      worst = Math.max(worst, Math.abs(one), Math.abs(two));
    }
    expect(worst).toBeLessThan(2e-3);
  });
});

describe('the film', () => {
  test.each(gold.packets.values.map((v) => [`${v.kind}, κ = ${v.kappa}, ${v.q} T`, v] as const))(
    'the packet holds as many particles as by the other program: %s',
    (_, { kind, kappa, q, N, thermal, k0 }) => {
      const packet = { grain: kind as Grain, kappa, q };
      const film = filmOf(packet, 8, 60);
      expect(Math.abs(film.created - N)).toBeLessThan(1e-6);
      expect(Math.abs(film.expected - thermal)).toBeLessThan(1e-8);
      expect(outgoing(q * temperature(kappa), packet.grain)).toBeCloseTo(k0, 10);
    },
  );

  test.each(['slow', 'fast'] as const)('its norm stays the same as long as all of it is seen: %s', (grain) => {
    const film = filmOf({ grain, kappa: 0.16, q: 2.5 }, 40, 1600, 90, 0);
    const norm = (row: number, part: 1 | 2) => {
      let sum = 0;
      for (let c = 0; c < film.columns; c++) sum += film.data[4 * (row * film.columns + c) + part];
      return sum / film.columns;
    };
    for (const row of [10, 14, 18, 22, 26]) expect(Math.abs(norm(row, 1) - norm(row, 2) - 1)).toBeLessThan(0.015);
    // Before it comes to the horizon the blue share is the number of particles; afterwards there is none.
    expect(norm(10, 2)).toBeCloseTo(film.created, 3);
    expect(norm(26, 2)).toBeLessThan(1e-4);
  }); // prettier-ignore

  test('the transform is that of the definition, and the same twice leads back', () => {
    const n = 16;
    const re = Float64Array.from({ length: n }, (_, i) => Math.sin(i * i));
    const im = Float64Array.from({ length: n }, (_, i) => Math.cos(3 * i));
    const [a, b] = [re.slice(), im.slice()];
    fourier(a, b);
    for (const k of [0, 3, 11]) {
      const sum = re.reduce((s, x, i) => s + x * Math.cos((2 * Math.PI * k * i) / n) + im[i] * Math.sin((2 * Math.PI * k * i) / n), 0); // prettier-ignore
      expect(a[k]).toBeCloseTo(sum, 12);
    }
    const back = b.map((x) => -x);
    fourier(a, back);
    re.forEach((x, i) => expect(a[i] / n).toBeCloseTo(x, 12));
  });
});

describe('paths', () => {
  test.each(gold.rays.values.map((v) => [v.kind, v] as const))('the packet follows Hamilton’s equations: %s', (kind, r) => {
    const packet = { grain: kind as Grain, kappa: r.kappa, q: 1.5 };
    const way = ray(packet, r.x, r.k, r.path.map((p) => p[0]));
    r.path.forEach(([, x, k], i) => expect(Math.hypot(way[i][0] - x, way[i][1] - k)).toBeLessThan(1e-7));
    // The energy F(k) + v k stays.
    for (const [x, k] of way) expect(F(k, packet.grain) + velocity(x, r.kappa) * k).toBeCloseTo(r.omega, 8);
  }); // prettier-ignore

  test('without a grain light comes ever closer to the horizon and never reaches it', () => {
    const way = light(0.16, 5, [-20, -60, -100, -140]);
    expect(way.every((x, i) => x > 0 && (i === 0 || x < way[i - 1]))).toBe(true);
    expect(Math.log(way[2] / way[3]) / 40).toBeCloseTo(0.16, 6);
  });
});
