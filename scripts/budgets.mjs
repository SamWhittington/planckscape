/** Holds the size of what is loaded (kB, compressed) to its budget: run by `npm run build`. */
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

/**
 * The start: the frame with the way to the door, three.js, the first view, and the name and line of every view. The zlib of one
 * machine makes half a per cent more of it than that of another.
 */
const START = 234;
const NAMED = 0.3;
const EACH = 60;
/** One view tells of twenty-one spacetimes, each with a text and a drawing of its own. */
const MORE = { penrose: 70 };

const manifest = JSON.parse(readFileSync('dist/.vite/manifest.json', 'utf8'));
const size = (file) => gzipSync(readFileSync(`dist/${file}`)).length / 1000;
/** An entry with everything that it loads at once. */
const all = (key, seen = new Set()) => {
  if (seen.has(key)) return seen;
  seen.add(key);
  for (const k of manifest[key].imports ?? []) all(k, seen);
  return seen;
};
const total = (keys) =>
  [...keys].reduce(
    (sum, k) =>
      sum + size(manifest[k].file) + (manifest[k].css ?? []).reduce((s, c) => s + size(c), 0),
    0,
  );

const shared = all('index.html');
const views = Object.keys(manifest).filter((k) => /^src\/views\/[^/]+\/view\.ts$/.test(k));
let good = true;
const report = (name, kB, most) => {
  good &&= kB <= most;
  console.log(
    `${kB <= most ? ' ' : '!'} ${name.padEnd(14)} ${kB.toFixed(1).padStart(6)} kB of ${most}`,
  );
};
const costs = views.map((v) => {
  const own = all(v);
  for (const k of manifest[v].dynamicImports ?? []) all(k, own);
  return [v.split('/')[2], total([...own].filter((k) => !shared.has(k)))];
});
const first = costs.find(([name]) => name === 'black-hole')[1];
report('start', total(shared) + first, START + NAMED * views.length);
for (const [name, kB] of costs) report(name, kB, MORE[name] ?? EACH);
process.exit(good ? 0 : 1);
