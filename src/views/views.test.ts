import { describe, expect, test } from 'vitest';
import { WINGS, type Card, type View } from '../app/view';
import { WALKS } from '../app/walks';

const cards = import.meta.glob<Card>('./*/card.ts', { eager: true, import: 'default' });
const views = import.meta.glob<View>('./*/view.ts', { eager: true, import: 'default' });
/** What a reader sees of a text. */
const plain = (html: string) =>
  html.replace(/<annotation[^]*?<\/annotation>/g, '').replace(/<[^>]+>/g, '');

test('every view has a card and a place of its own', () => {
  expect(Object.keys(cards).map((k) => k.replace('card', 'view'))).toEqual(Object.keys(views));
  const orders = Object.values(cards).map((c) => c.order);
  expect(new Set(orders).size).toBe(orders.length);
});

test('every thread and every walk leads to a view', () => {
  const names = Object.keys(views).map((path) => path.split('/')[1]);
  for (const [path, { threads }] of Object.entries(views)) {
    expect(threads.length, path).toBeGreaterThan(1);
    for (const [to] of threads) {
      expect(names, path).toContain(to);
      expect(path).not.toContain(`/${to}/`);
    }
  }
  for (const { name, stops } of WALKS) for (const [to] of stops) expect(names, name).toContain(to);
  // Each view can be reached by a thread from another.
  const led = new Set(Object.values(views).flatMap((v) => v.threads.map(([to]) => to)));
  expect(names.filter((n) => !led.has(n))).toEqual([]);
});

describe.each(Object.entries(views))('%s', (path, view) => {
  const card = cards[path.replace('view', 'card')];

  test('the numbers of its drawer agree', async () => {
    expect(view.oracles.length).toBeGreaterThan(2);
    for (const o of view.oracles) {
      const started = performance.now();
      const value = await o.run();
      expect(
        Math.abs(value - o.expected),
        `${o.name}: ${value}, not ${o.expected}`,
      ).toBeLessThanOrEqual(o.tolerance);
      // A visitor waits for it: two seconds on a good machine, more on a slow or a busy one.
      expect(performance.now() - started, `${o.name} is slow`).toBeLessThan(12_000);
    }
  });

  test('its scenes and controls belong together', () => {
    const names = Object.keys(view.controls);
    for (const [scene, state] of [
      ...Object.entries(view.scenes),
      ['compare', view.compare?.with ?? {}] as const,
    ])
      for (const [k, v] of Object.entries(state)) {
        const c = view.controls[k];
        expect(names, scene).toContain(k);
        if (c.kind === 'choice') expect(Object.keys(c.options), `${scene}: ${k}`).toContain(v);
        if (c.kind === 'slider') {
          expect(Number(v), `${scene}: ${k}`).toBeGreaterThanOrEqual(c.min);
          expect(Number(v), `${scene}: ${k}`).toBeLessThanOrEqual(c.max);
        }
      }
    expect(Object.keys(view.scenes).length).toBeGreaterThan(1);
  });

  test('its texts say enough, plainly, and with sources', () => {
    expect(Object.keys(WINGS)).toContain(card.wing);
    expect(card.line.length).toBeLessThan(170);
    for (const c of view.claims) expect(c.source, plain(c.text)).toMatch(/href="https:|\d{4}/);
    expect(view.claims.length).toBeGreaterThan(2);
    const about = plain(view.about);
    expect(about.length).toBeGreaterThan(500);
    expect(about.length).toBeLessThan(2600);
    const all = [
      card.name,
      card.line,
      about,
      ...[view.cheats, view.standing, ...view.claims.map((c) => c.text)].map(plain),
    ];
    for (const text of all) {
      expect(text).not.toMatch(/!(?!=)|\b(simply|just click|stunning|amazing|beautiful)\b|\u2014/i);
      // American spellings slip in easily.
      expect(text).not.toMatch(/\b(color|center|behavior|gray|analyz|visualiz|neighbor)/i);
    }
  });
});
