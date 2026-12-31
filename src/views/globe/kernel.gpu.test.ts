import { expect, test } from 'vitest';
import gold from '../../../oracles/globe.json';
import { onCard } from '../../gpu/compute';
import kernels from './kernel.ts?glsl';
import { DAMP, frequency, MODES, PLACES, respond, WAVES } from './wave';

const gl = document.createElement('canvas').getContext('webgl2')!;

test('the card gives the responses of the separate program', () => {
  const input = gold.answer.flatMap(({ hole, l, w }) => [...w, l, hole]);
  const out = onCard(gl, kernels, 'vec4(response(x(0).z, x(0).xy, x(0).w), 0, 0)', input);
  gold.answer.forEach(({ hole, l, w, G }, i) => {
    const miss = Math.hypot(out[4 * i] - G[0], out[4 * i + 1] - G[1]);
    expect(miss / (w[0] ** 3 + l ** 3), `hole ${hole}, l ${l}, w ${w}`).toBeLessThan(1e-4);
  });
});

test('and those without a hole', () => {
  const input = gold.empty.flatMap(({ l, w }) => [...w, l, 0]);
  const out = onCard(gl, kernels, 'vec4(empty(int(x(0).z), x(0).xy), 0, 0)', input);
  gold.empty.forEach(({ l, G }, i) => {
    const miss = Math.hypot(out[4 * i] - G[0], out[4 * i + 1] - G[1]);
    expect(miss / Math.hypot(...G), `l ${l}`).toBeLessThan(1e-4);
  });
});

test('the wave summed from the answers of the card, at late times too', () => {
  const { hole, pitch, angles, at } = gold.waves;
  const input = Array.from({ length: MODES * WAVES }, (_, i) => [
    frequency(i % WAVES, pitch),
    DAMP,
    Math.floor(i / WAVES),
    hole,
  ]);
  const answers = onCard(
    gl,
    kernels,
    'vec4(response(x(0).z, x(0).xy, x(0).w), 0, 0)',
    input.flat(),
  );
  const field = new Float32Array(2 * PLACES);
  for (const { time, mean, wave } of at) {
    respond(answers, pitch, time, field);
    angles.forEach((angle, i) => {
      const place = (angle / Math.PI) * (PLACES - 1);
      const [k, part] = [Math.floor(place), place % 1];
      const miss = [0, 1].map(
        (m) => (field[2 * k + m] * (1 - part) + field[2 * k + 2 + m] * part) / mean - wave[i][m],
      );
      // Early on, before the light comes out, there is a hundredth of the later wave.
      const share = Math.min(1, mean / 1.5e7);
      expect(Math.hypot(...miss) * share, `time ${time}, angle ${angle}`).toBeLessThan(0.005);
    });
  }
});
