import { expect, test } from 'vitest';
import { Pace, type Cost } from './pace';

/**
 * A machine: what a sample costs its card, and what the page does besides (ms); frames come with the screen.
 * Timed by itself the card seems slower by the factor `idle`.
 */
function run(pace: Pace, cost: Cost, { page = 0, beat = 1000 / 60, frames = 600, idle = 1 } = {}) {
  const log: { scale: number; samples: number; gap: number }[] = [];
  let timed = 0;
  for (let i = 0; i < frames; i++) {
    if (pace.doubtful) {
      pace.measured({ fixed: cost.fixed * idle, area: cost.area * idle });
      timed++;
    }
    const busy = pace.samples * (cost.fixed + cost.area * pace.moving ** 2);
    const gap = beat * Math.max(1, Math.ceil(Math.max(busy, page) / beat - 1e-9));
    log.push({ scale: pace.moving, samples: pace.samples, gap });
    pace.took(gap);
  }
  return { log, timed, last: log.at(-1)! };
}
const started = (ms?: number) => {
  const pace = new Pace();
  pace.calibrate(ms);
  return pace;
};

test('a card that keeps up draws every pixel, and has time for more samples', () => {
  const { log, last } = run(started(), { fixed: 0.2, area: 1.5 });
  expect(log.every(({ scale, gap }) => scale === 1 && gap < 17)).toBe(true);
  expect(last.samples).toBe(4);
  // On a screen that is twice as fast too, no frame is lost for them.
  const quick = run(started(), { fixed: 0.2, area: 1.5 }, { beat: 1000 / 120 });
  expect(quick.log.every(({ gap }) => gap < 9)).toBe(true);
  expect(quick.last.samples).toBe(2);
});

test('what is on time is never made smaller, however slow the card seems when it is timed', () => {
  const { log } = run(started(), { fixed: 1, area: 11 }, { idle: 2.5, frames: 3000 });
  expect(log.every(({ scale, samples }) => scale === 1 && samples === 1)).toBe(true);
});

test('a slow card is found out at once', () => {
  const { log } = run(started(), { fixed: 1, area: 35 });
  expect(log.slice(0, log.findIndex(({ scale }) => scale < 1)).reduce((t, { gap }) => t + gap, 0)).toBeLessThan(700); // prettier-ignore
});

test('where the page is slow and not the card, nothing is blurred', () => {
  const { log, timed } = run(started(), { fixed: 0.2, area: 1.2 }, { page: 45 });
  expect(Math.min(...log.map(({ scale }) => scale))).toBe(1);
  // And it is not asked again and again.
  expect(timed).toBeLessThan(7);
});

test('a slow card draws fewer pixels, at once, and then holds its rate', () => {
  const { log, last } = run(started(), { fixed: 1, area: 24 });
  expect(last).toMatchObject({ scale: 0.71, samples: 1 });
  expect(last.gap).toBeLessThan(17);
  expect(log.findIndex(({ scale }) => scale < 1)).toBeLessThan(50);
  // No going to and fro.
  expect(new Set(log.map(({ scale }) => scale)).size).toBe(2);
});

test('a picture that is much too costly becomes slower before it becomes blurred', () => {
  expect(run(started(), { fixed: 2, area: 60 }).last.scale).toBe(0.64);
  expect(run(started(), { fixed: 2, area: 110 }).last.scale).toBe(0.5);
  // What costs as much at any size is not made small for nothing.
  expect(run(started(), { fixed: 40, area: 20 }).last.scale).toBe(0.64);
  expect(run(started(), { fixed: 2, area: 2000 }).last.scale).toBe(0.22);
});

test('when the picture becomes cheap again, its pixels come back', () => {
  const pace = started();
  run(pace, { fixed: 1, area: 60 });
  expect(pace.moving).toBe(0.64);
  const { log, last } = run(pace, { fixed: 1, area: 3 }, { frames: 1400 });
  expect(last.scale).toBe(1);
  expect(log.findIndex(({ scale }) => scale === 1)).toBeLessThan(700);
});

test('without a card the small frame that is timed sets both resolutions', () => {
  const pace = started(4);
  // 4 ms at 0.22 are 83 ms at full size.
  expect(pace.still).toBe(1);
  expect(pace.moving).toBe(0.57);
  pace.calibrate(60);
  expect(pace.still).toBe(0.4);
  expect(pace.moving).toBe(0.22);
  // At rest it stays as it is, and a picture that moves is never finer.
  run(pace, { fixed: 0, area: 1 }, { frames: 2000 });
  expect(pace.still).toBe(0.4);
  expect(pace.moving).toBe(0.4);
});
