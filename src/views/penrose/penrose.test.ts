import { expect, test } from 'vitest';
import { initial } from '../../app/store';
import type { State } from '../../app/view';
import { spaceOf, type S } from './spaces';
import { mini } from './minis';
import view from './view';

const states = Object.entries(view.scenes).map(
  ([name, scene]) => [name, { ...(initial(view.controls) as State), ...scene } as S] as const,
);

test('the small drawings are those of the spaces', async () => {
  const minis = Object.fromEntries(states.map(([name, s]) => [name, mini(spaceOf(s))]));
  await expect(`${JSON.stringify(minis)}\n`).toMatchFileSnapshot('./minis.json');
});
