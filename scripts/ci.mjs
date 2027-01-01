/**
 * Runs on this machine what GitHub runs on a push, so that a failure shows before the push:
 *
 *     npm run test:ci                every command of the workflow
 *     npm run test:ci -- browsers    those of one job: check, card or browsers; or of one browser: firefox
 *
 * The commands are read from .github/workflows/ci.yml. They run on a clean checkout of the last
 * commit, so that a file which was never committed is missed here too.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const JOBS = ['check', 'card', 'browsers'];
const fail = (message) => {
  console.error(message.trim());
  process.exit(1);
};
const git = (...command) => {
  const { status, stdout, stderr } = spawnSync('git', command, { encoding: 'utf8' });
  return status === 0 ? stdout.trim() : fail(stderr);
};
process.chdir(git('rev-parse', '--show-toplevel'));

/** What these jobs run, each command once and whole for every project of the matrix: they share one checkout. */
const workflow = readFileSync('.github/workflows/ci.yml', 'utf8');
const projects = [...new Set([...workflow.matchAll(/project: (\w+)/g)].map((m) => m[1]))];
const wanted = process.argv.slice(2);
const unknown = wanted.filter((a) => ![...JOBS, ...projects].includes(a));
if (unknown.length)
  fail(`Nothing is called ${unknown}: choose from ${[...JOBS, ...projects].join(', ')}.`);
/** A browser that is named stands for its share of the job. */
const named = projects.filter((p) => wanted.includes(p));
const jobs = JOBS.filter((j) => wanted.includes(j) || (j === 'browsers' && named.length));
const planned = new Set(
  (jobs.length ? jobs : JOBS).flatMap((job) => {
    const text = new RegExp(`^  ${job}:\\n((?: {4}.*\\n|\\n)+)`, 'm').exec(workflow)?.[1] ?? '';
    const runs = [...text.matchAll(/^ {6}- run: (.+)$/gm)].map((m) => m[1]);
    // A step of another shape would be left out without a word.
    if (!runs.length || runs.length !== text.match(/\brun:/g).length)
      fail(`The commands of the job ${job} could not be read from the workflow.`);
    // System packages are the runner's own affair.
    return runs.flatMap((run) =>
      run.includes('matrix')
        ? (named.length ? named : projects).map((p) =>
            run.replace('${{ matrix.project }}', p).replace(/ --shard .+$/, ''),
          )
        : run.replaceAll(' --with-deps', ''),
    );
  }),
);

const left = git('status', '--porcelain');
console.log(`Testing ${git('log', '-1', '--format=%h %s')}`);
if (left) console.log(`Not committed, and so not tested:\n${left}`);
const folder = realpathSync(mkdtempSync(join(tmpdir(), 'planckscape-ci-')));
const port = await new Promise((resolve) => {
  const server = createServer().listen(0, () => {
    const { port } = server.address();
    server.close(() => resolve(port));
  });
});
const results = [];
// Ctrl-C ends the command that runs, and this script once it has cleaned up.
process.on('SIGINT', () => {});
git('worktree', 'add', '--quiet', '--detach', folder, 'HEAD');
try {
  for (const command of planned) {
    console.log(`\n$ ${command}`);
    const started = Date.now();
    const { status, signal } = spawnSync(command, {
      cwd: folder,
      env: { ...process.env, CI: 'true', PORT: String(port) },
      shell: true,
      stdio: 'inherit',
    });
    results.push(
      `${status === 0 ? '✓' : '✗'} ${command} (${Math.round((Date.now() - started) / 1000)} s)`,
    );
    if (signal === 'SIGINT' || status === 130) break;
    // Without its packages nothing else can run; the other commands do not need one another.
    if (status !== 0 && command === 'npm ci') break;
  }
} finally {
  git('worktree', 'remove', '--force', folder);
  rmSync(folder, { recursive: true, force: true });
}
console.log(`\n${results.join('\n')}`);
const good = results.length === planned.size && results.every((r) => r.startsWith('✓'));
console.log(good ? '\nAll passed.' : '\nNot ready to push.');
process.exit(good ? 0 : 1);
