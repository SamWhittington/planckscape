import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

test('the workflow asks for no more Macs than GitHub gives at once, and leaves no share of a browser out', () => {
  const text = readFileSync('.github/workflows/ci.yml', 'utf8');
  const shares = [...text.matchAll(/project: (\w+), shard: (\d)\/(\d)/g)].map(([, name, k, n]) => ({ name, k: Number(k), n: Number(n) })); // prettier-ignore
  const macs = (text.match(/runs-on: macos/g) ?? []).length;
  expect(macs + shares.filter((s) => s.name !== 'phone').length).toBeLessThanOrEqual(5);
  for (const name of ['chromium', 'firefox', 'webkit', 'phone']) {
    const own = shares.filter((s) => s.name === name);
    expect(
      own.map((s) => s.k),
      name,
    ).toEqual(Array.from({ length: own[0].n }, (_, i) => i + 1));
  }
});
