import { expect, test } from 'vitest';
import { onStage } from '../../app/onstage';
import { initial } from '../../app/store';
import { closedBetween, curveFrom } from './kernel';
import vases, { spaceOf } from './picture';
import { controls } from './view';

test('the vase in the picture is as wide as its curve', async () => {
  const state = { height: 1.0374341, cut: 0, camera: [-1.1, 0, 40] };
  const { light } = await onStage(vases, controls, state);
  const space = spaceOf(initial(controls));
  const [{ s }] = closedBetween(space, 1.03, 1.04, 2, 1);
  const inside = curveFrom(space, 1.0374341).filter((p) => p.s < s);
  const wide = Math.max(...inside.map((p) => p.P));
  const { Z } = inside.find((p) => p.P === wide)!;
  // From so far away the picture is flat. The thin circle further out is the horizon.
  const unit = 300 / (0.3 * 40);
  const reach = Math.round(1.4 * unit);
  const lit = light(300 - reach, Math.round(300 + Z * unit), 2 * reach)
    .map((x, i) => (x > 0.03 ? i : -1))
    .filter((i) => i >= 0);
  expect(Math.abs((lit.at(-1)! - lit[0] + 1) / 2 / unit - wide)).toBeLessThan(0.05);
});

test('the readings tell the surface, and the button finds the next', async () => {
  const { picture, store } = await onStage(vases, controls);
  await expect.poll(() => picture.facts!().at(-1)!.value, { timeout: 8000 }).toBe('7');
  expect(picture.facts!()[1].value).toBe('with 2 loops');
  picture.act!.next();
  expect(store.get().height).toBeCloseTo(0.6250045, 6);
  expect(picture.facts!()[1].value).toBe('with 3 loops');
});
