import { test } from '@playwright/test';
import { openGame, state, waitGame, shot, expect } from './game.js';

test('title screen loads without errors', async ({ page }, info) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/index.html');
  await expect(page.locator('.screen.title')).toBeVisible({ timeout: 90_000 });
  await expect(page.getByText('New game')).toBeVisible();
  await shot(page, info, 'title');
  expect(errors).toEqual([]);
});

test('game starts on the Wreck Coast with the island rendered', async ({ page }, info) => {
  const errors = await openGame(page);
  await waitGame(page, 1);
  const s = await state(page);
  expect(s.running).toBe(true);
  expect(Math.hypot(s.pos.x + 34, s.pos.z - 22)).toBeLessThan(3); // crash camp
  expect(s.draws).toBeGreaterThan(20);
  expect(s.triangles).toBeGreaterThan(10_000);
  expect(s.vegetation.palm0).toBeGreaterThan(50);
  expect(s.vegetation.jungle0).toBeGreaterThan(200);
  await shot(page, info, 'camp');
  expect(errors).toEqual([]);
});
