import { test } from '@playwright/test';
import { openGame, state, waitGame, shot, expect } from './game.js';

test('title screen loads without errors', async ({ page }, info) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const loaded = [];
  page.on('request', (r) => loaded.push(r.url()));
  await page.goto('/index.html?survivor'); // without ?qa the test figure (MIC-133) is never loaded
  await expect(page.locator('.screen.title')).toBeVisible({ timeout: 90_000 });
  await expect(page.getByText('New game')).toBeVisible();
  await shot(page, info, 'title');
  expect(loaded.filter((u) => u.includes('TestSurvivor'))).toEqual([]);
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
  expect(s.survivor).toBeNull(); // ?qa alone adds no figure
  expect(s.world.by).toBe('worker'); // terrain grids are baked off the main thread (MIC-99)
  await shot(page, info, 'camp');
  expect(errors).toEqual([]);
});

test('scene link at= starts at an exact spot, stats shows the overlay, survivor adds the test figure', async ({ page }, info) => {
  await page.goto('/index.html?qa&at=-127.28,-59.63,-1.5708,-0.4&stats&survivor');
  await page.waitForFunction(() => window.__qa && __qa.state().running, null, { timeout: 90_000 });
  const s = await page.evaluate(() => __qa.state());
  expect(Math.hypot(s.pos.x + 127.28, s.pos.z + 59.63)).toBeLessThan(0.5);
  await expect(page.locator('.perf')).toBeVisible();
  // MIC-133: one animated figure on the player's rig and clips, at most 8k triangles, a few metres ahead
  await page.waitForFunction(() => __qa.state().survivor?.time > 1, null, { timeout: 90_000 });
  const { survivor, pos } = await page.evaluate(() => __qa.state());
  expect(survivor.triangles).toBeLessThanOrEqual(8000);
  expect(survivor.triangles).toBeGreaterThan(6000);
  expect(survivor.clip).toBe('Idle_Loop');
  expect(Math.hypot(survivor.x - pos.x, survivor.z - pos.z)).toBeLessThan(5);
  await shot(page, info, 'survivor');
});
