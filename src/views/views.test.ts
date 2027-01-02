import * as fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { fromAddress, readState, toAddress } from '../app/address';
import { allowed, initial, keeper } from '../app/store';
import { WINGS, type Card, type Control, type State, type View } from '../app/view';
import { WALKS } from '../app/walks';

const cards = import.meta.glob<Card>('./*/card.ts', { eager: true, import: 'default' });
const views = import.meta.glob<View>('./*/view.ts', { eager: true, import: 'default' });
/** Any value that a control allows, the ends of its range more often than others. */
const any = (c: Control): fc.Arbitrary<State[string]> => {
  const between = (low: number, high: number) =>
    fc.oneof(fc.constantFrom(low, high), fc.double({ min: low, max: high, noNaN: true }));
  if (c.kind === 'slider') {
    const steps = Math.round((c.max - c.min) / c.step);
    return fc
      .oneof(fc.constantFrom(0, steps), fc.integer({ min: 0, max: steps }))
      .map((n) => Number(Math.min(c.max, c.min + n * c.step).toFixed(9)));
  }
  if (c.kind === 'toggle') return fc.boolean();
  if (c.kind === 'choice') return fc.constantFrom(...Object.keys(c.options));
  const limits = (i: number) => c.limits[Math.min(i, c.limits.length - 1)];
  return fc
    .integer({ min: c.count[0], max: c.count[1] })
    .chain((n) =>
      fc.tuple(
        ...Array.from({ length: n }, (_, i) =>
          between(Math.max(-20, limits(i)[0]), Math.min(20, limits(i)[1])),
        ),
      ),
    );
};
/** By how much two states differ at most; 1 if they are not of the same kind. */
const apart = (a: State, b: State) =>
  Math.max(
    ...Object.keys(a).map((k) => {
      const [x, y] = [a[k], b[k]].map((v) => (typeof v === 'object' ? v : [v]));
      if (x.length !== y.length) return 1;
      return Math.max(
        0,
        ...x.map(
          (u, i) =>
          typeof u === 'number' ? Math.abs(u - Number(y[i])) / (1 + Math.abs(u)) : u === y[i] ? 0 : 1, // prettier-ignore
        ),
      );
    }),
  );
/** What a reader sees of a text. */
const plain = (html: string) =>
  html.replace(/<annotation[^]*?<\/annotation>/g, '').replace(/<[^>]+>/g, '');

/** Plain British English, without praise. */
const readable = (text: string) => {
  expect(text).not.toMatch(/!(?!=)|\b(simply|just click|stunning|amazing|beautiful)\b|\u2014/i);
  // American spellings slip in easily.
  expect(text).not.toMatch(/\b(color|center|behavior|gray|analyz|visualiz|neighbor)/i);
};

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
    // Where scenes are shown in families, each is in one.
    if (view.families)
      expect(Object.values(view.families).flat().sort()).toEqual(Object.keys(view.scenes).sort());
  });

  test('whatever its controls allow is put right once, stays allowed, and comes back from its address', async () => {
    const { controls } = view;
    const states = fc.record(Object.fromEntries(Object.entries(controls).map(([k, c]) => [k, any(c)]))); // prettier-ignore
    const pause = () => new Promise((next) => setTimeout(next));
    const until = performance.now() + 2500;
    await fc.assert(
      fc.asyncProperty(states, async (asked) => {
        if (performance.now() > until) return;
        const store = keeper(view, initial(controls));
        store.set(asked as never);
        const state = store.get() as State;
        for (const [k, c] of Object.entries(controls)) {
          const value = allowed(c, state[k]);
          expect(value, `${k} = ${state[k]}`).toBeDefined();
          expect(apart({ [k]: state[k] }, { [k]: value! }), `${k} = ${state[k]}`).toBeLessThan(1e-9); // prettier-ignore
        }
        const again = (view.repair ?? ((s) => s))(state as never) as State;
        expect(apart(state, again), 'put right twice').toBeLessThan(5e-4);
        const { query } = fromAddress(toAddress('x', controls, state));
        const back = keeper(view, readState(controls, query) as never).get() as State;
        expect(apart(state, back), 'from its address').toBeLessThan(5e-4);
        await pause();
      }),
      { numRuns: 150 },
    );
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
    all.forEach(readable);
  });

  test.runIf(view.chapter)(
    'each of its chapters does so too, and each scene has a small drawing',
    () => {
      const states = Object.values(view.scenes).map((s) => ({ ...initial(view.controls), ...s }));
      const chapters = [...new Set(states.map((s) => view.chapter!(s as never)))];
      expect(chapters.length).toBeGreaterThan(1);
      expect(new Set(chapters.map((c) => c.name)).size).toBe(chapters.length);
      for (const { name, by, line, about, cheats, standing, claims } of chapters) {
        expect(by, name).toMatch(/\S/);
        expect(line.length, name).toBeLessThan(170);
        expect(plain(about).length, name).toBeGreaterThan(200);
        expect(plain(about).length + plain(view.about).length, name).toBeLessThan(2600);
        expect(claims.length, name).toBeGreaterThan(0);
        for (const c of claims) expect(c.source, plain(c.text)).toMatch(/href="https:|\d{4}/);
        [
          name,
          by,
          line,
          ...[about, cheats, standing, ...claims.map((c) => c.text)].map(plain),
        ].forEach(readable);
      }
      for (const name of Object.keys(view.scenes))
        expect(view.minis?.[name]?.length, name).toBeGreaterThan(0);
    },
  );
});
