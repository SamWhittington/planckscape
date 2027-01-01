import { describe, expect, test } from 'vitest';
import { restart, verdict } from './restart.mjs';

const NOTE = 'The job was not acquired by Runner of type hosted even after multiple attempts';
const passed = { id: 1, name: 'check', conclusion: 'success', runner_name: 'GitHub Actions 7' };
const dropped = { id: 2, name: 'browsers (firefox)', conclusion: 'cancelled', runner_name: '' };
const waiting = { id: 3, name: 'deploy', conclusion: 'skipped', runner_name: '' };
const failed = { id: 4, name: 'card', conclusion: 'failure', runner_name: 'GitHub Actions 8' };
/** As it was on 1 January 2027: some jobs never had a machine, and so nothing was published. */
const seen = {
  run: { run_attempt: 1, head_sha: 'abc' },
  jobs: [passed, dropped, waiting],
  notes: { 2: NOTE },
  head: 'abc',
};

describe('a run is started again', () => {
  test('if all that is missing are jobs without a machine', () => {
    expect(verdict(seen)).toEqual({ again: true, why: 'GitHub had no machine for: browsers (firefox)' });
    expect(verdict({ ...seen, run: { ...seen.run, run_attempt: 3 } }).again).toBe(true);
  }); // prettier-ignore

  test.each([
    ['everything has run', { jobs: [passed, waiting] }, 'every job has run'],
    ['a test has failed as well', { jobs: [passed, dropped, failed] }, 'did not pass: card'],
    ['somebody has stopped it', { notes: { 2: 'The run was canceled by @someone.' } }, 'stopped'],
    ['some were dropped and the rest was stopped', { jobs: [dropped, { ...dropped, id: 5, name: 'x' }] }, 'stopped, not dropped: x'],
    ['there is a newer commit', { head: 'def' }, 'moved on'],
    ['it has been tried four times', { run: { run_attempt: 4, head_sha: 'abc' } }, 'tried 4 times'],
  ])('but not if %s', (_, change, why) => {
    const answer = verdict({ ...seen, ...change });
    expect(answer.again).toBe(false);
    expect(answer.why).toContain(why);
  }); // prettier-ignore
});

/** A GitHub in which each attempt ends as the list says: with a dropped job, with a failed one, or well. */
function github(ends) {
  const asked = [];
  let [attempt, left] = [1, 0];
  const jobs = { dropped: [passed, dropped], failed: [passed, failed], well: [passed] };
  const ask = async (path, method = 'GET') => {
    if (method === 'POST') {
      asked.push(path);
      // It takes a while until the next attempt shows, and until it has ended.
      left = 3;
      return undefined;
    }
    if (path.startsWith('check-runs/2/')) return [{ message: NOTE }];
    if (path === 'commits/main') return { sha: 'abc' };
    if (path.includes('/jobs')) return { jobs: jobs[ends[attempt - 1]] };
    if (left === 2) attempt++;
    if (left) left--;
    return { run_attempt: attempt, head_sha: 'abc', status: left ? 'queued' : 'completed' };
  };
  return { ask, asked };
}

describe('the restart', () => {
  test.each([
    ['goes on until all jobs have run', ['dropped', 'dropped', 'well'], 2, 'Attempt 3: done, for every job has run.'],
    ['stops when a test fails', ['dropped', 'failed'], 1, 'Attempt 2: done, for these had a machine and did not pass: card.'],
    ['gives up after four attempts', ['dropped', 'dropped', 'dropped', 'dropped'], 3, 'Attempt 4: done, for it has been tried 4 times.'],
    ['does nothing if nothing is missing', ['well'], 0, 'Attempt 1: done, for every job has run.'],
  ])('%s', async (_, ends, times, last) => {
    const { ask, asked } = github(ends);
    const said = [];
    await restart(7, { ask, pause: async () => {}, say: (text) => said.push(text) });
    expect(asked).toEqual(Array(times).fill('actions/runs/7/rerun-failed-jobs'));
    expect(said.at(-1)).toBe(last);
  }); // prettier-ignore

  test('only says what it would do when it is asked to', async () => {
    const { ask, asked } = github(['dropped']);
    const said = [];
    await restart(7, { ask, pause: async () => {}, say: (text) => said.push(text), dry: true });
    expect([asked, said[0]]).toEqual([[], expect.stringContaining('Attempt 1: again')]);
  });
});
