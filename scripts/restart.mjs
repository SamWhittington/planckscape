/**
 * Starts the jobs of a CI run again that GitHub dropped because it had no machine for them, until all have run:
 *
 *     node scripts/restart.mjs <run> [--dry]
 *
 * .github/workflows/restart.yml calls it. With `--dry` it only says what it would do, for which it needs no token.
 */
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

/** A run is tried so often in all. */
const MOST = 4;
/** What GitHub notes at a job for which it found no machine. */
const DROPPED = 'not acquired by Runner';
const FINE = ['success', 'skipped', 'neutral'];

/** Jobs that have not ended well: those that never had a machine, and the others. */
export const unfinished = (jobs) => {
  const bad = jobs.filter((j) => !FINE.includes(j.conclusion));
  return { dropped: bad.filter((j) => !j.runner_name), broken: bad.filter((j) => j.runner_name) };
};

/** Whether a run that has ended is to be started again, and why or why not. `notes`: what GitHub noted at each job. */
export function verdict({ run, jobs, notes, head }) {
  const names = (list) => list.map((j) => j.name).join(', ');
  const { dropped, broken } = unfinished(jobs);
  const no = (why) => ({ again: false, why });
  if (broken.length) return no(`these had a machine and did not pass: ${names(broken)}`);
  if (!dropped.length) return no('every job has run');
  const stopped = dropped.filter((j) => !notes[j.id]?.includes(DROPPED));
  if (stopped.length) return no(`these were stopped, not dropped: ${names(stopped)}`);
  if (run.head_sha !== head) return no('main has moved on, and its own run publishes it');
  if (run.run_attempt >= MOST) return no(`it has been tried ${run.run_attempt} times`);
  return { again: true, why: `GitHub had no machine for: ${names(dropped)}` };
}

async function ask(path, method = 'GET') {
  const { GITHUB_TOKEN: token, GITHUB_REPOSITORY: repository = 'SamWhittington/planckscape' } =
    process.env;
  const answer = await fetch(`https://api.github.com/repos/${repository}/${path}`, {
    method,
    headers: {
      accept: 'application/vnd.github+json',
      ...(token && { authorization: `Bearer ${token}` }),
    },
  });
  if (!answer.ok) throw new Error(`${method} ${path}: ${answer.status} ${await answer.text()}`);
  return method === 'GET' ? answer.json() : undefined;
}

/** Starts a run again for as long as the verdict is to do so. `ask` talks to GitHub, and `pause` waits for a minute. */
export async function restart(id, { ask, pause, say, dry = false }) {
  for (;;) {
    const run = await ask(`actions/runs/${id}`);
    const { jobs } = await ask(`actions/runs/${id}/jobs?per_page=100`);
    const notes = {};
    for (const { id } of unfinished(jobs).dropped)
      notes[id] = (await ask(`check-runs/${id}/annotations`)).map((n) => n.message).join('\n');
    const head = (await ask('commits/main')).sha;
    const { again, why } = verdict({ run, jobs, notes, head });
    say(`Attempt ${run.run_attempt}: ${again ? 'again' : 'done'}, for ${why}.`);
    if (!again || dry) return;
    await ask(`actions/runs/${id}/rerun-failed-jobs`, 'POST');
    // Until the next attempt has begun the run still tells of this one.
    for (let next = run; next.run_attempt === run.run_attempt || next.status !== 'completed';) {
      await pause();
      next = await ask(`actions/runs/${id}`);
    }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [, , id, flag] = process.argv;
  await restart(id, { ask, pause: () => sleep(60_000), say: console.log, dry: flag === '--dry' });
}
