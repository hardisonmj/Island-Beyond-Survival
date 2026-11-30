import { test } from '@playwright/test';
import { openGame, state, waitGame, shot, expect } from './game.js';

test('touch controls are visible and the joystick moves the player', async ({ page }, info) => {
  await openGame(page);
  await expect(page.locator('.act.jump')).toBeVisible();
  await expect(page.locator('.act.use')).toBeVisible();
  const a = await state(page);
  // drag on the left side of the screen like a thumb on the stick
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  await touch('touchStart', 90, 650);
  for (let i = 1; i <= 6; i++) await touch('touchMove', 90, 650 - i * 10);
  await waitGame(page, 1.5);
  await touch('touchEnd', 90, 590);
  const b = await state(page);
  expect(Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z)).toBeGreaterThan(1);
  await shot(page, info, 'touch-move');
});

test('view switch button toggles first/third person', async ({ page }) => {
  await openGame(page);
  const btn = page.locator('.topright .icon-btn').first();
  await btn.tap();
  await waitGame(page, 0.6);
  expect((await state(page)).view).toBe('first');
  await btn.tap();
  await waitGame(page, 0.6);
  expect((await state(page)).view).toBe('third');
});
