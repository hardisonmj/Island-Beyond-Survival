// Chapter 1, The Shore (docs/STORYBOARD.md). One game per flow; later tickets extend these tests.
import { test } from '@playwright/test';
import { openGame, qa, state, waitGame, shot, expect } from './game.js';

test('signs of someone else: the footprints are hidden until shown, cost one draw call and can be followed (MIC-136)', async ({ page }, info) => {
  await openGame(page);
  await qa(page, 'scene', 'beach');
  expect((await qa(page, 'prints')).visible, 'hidden at the start').toBe(false);
  await qa(page, 'scene', 'prints'); // stands at the start of the trail and shows it
  await qa(page, 'hour', 9);
  await waitGame(page, 1);
  const on = await state(page);
  const trail = await qa(page, 'prints');
  expect(trail.visible).toBe(true);
  expect(trail.count).toBeGreaterThan(200);
  expect(trail.distance).toBeLessThan(3);
  await shot(page, info, 'footprints');
  await qa(page, 'prints', false);
  await waitGame(page, 0.3);
  expect(on.draws - (await state(page)).draws, 'draw calls added').toBeLessThanOrEqual(1);

  // the far end is on dry land you can stand on, at the foot of the headland slope
  await qa(page, 'teleport', 262, 32, -1.2);
  await waitGame(page, 0.3);
  const end = await state(page);
  expect(end.swimming).toBe(false);
  expect(end.pos.y).toBeGreaterThan(4);
  expect((await qa(page, 'prints')).distance).toBeLessThan(1);
});
