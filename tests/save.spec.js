import { test } from '@playwright/test';
import { openGame, qa, state, waitGame, expect } from './game.js';

test('save and reload restores position, items, buildings, mode and time', async ({ page }) => {
  await openGame(page);
  await qa(page, 'give', 'stick', 7);
  await qa(page, 'give', 'campfire_kit', 1);
  await qa(page, 'teleport', 15, 5, 0);
  await qa(page, 'use', 'campfire_kit');
  await waitGame(page, 0.4);
  await qa(page, 'place');
  await qa(page, 'mode', 'family');
  await qa(page, 'hour', 17);
  await qa(page, 'view', 'first');
  await qa(page, 'teleport', -60, 0, 1);
  await waitGame(page, 0.3);
  const before = await state(page);
  await qa(page, 'save');

  // reload the page and press Continue like a player
  await page.goto('/index.html?qa');
  await expect(page.getByText('Continue')).toBeVisible({ timeout: 90_000 });
  await page.getByText('Continue').click();
  await page.waitForFunction(() => __qa.state().running);
  await waitGame(page, 0.5);
  const after = await state(page);
  expect(Math.hypot(after.pos.x - before.pos.x, after.pos.z - before.pos.z)).toBeLessThan(1);
  expect(after.inventory.stick).toBe(7);
  expect(after.structures.length).toBe(1);
  expect(after.structures[0].type).toBe('campfire');
  expect(after.mode).toBe('family');
  expect(Math.abs(after.hour - before.hour)).toBeLessThan(0.3);
  expect(after.view).toBe('first');
});
