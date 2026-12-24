// The soundscape (MIC-100) is procedural Web Audio. Tests can't listen, so they check what the
// game decided to play: layer levels and counts of birds, crickets and footsteps by surface.
import { test } from '@playwright/test';
import { openGame, qa, state, waitGame, expect } from './game.js';

const audio = (page) => page.evaluate(() => __qa.audio());

/** Walk forward for `secs` of game time and return the footsteps that played, by surface. */
async function walk(page, x, z, yaw, secs = 3) {
  await qa(page, 'teleport', x, z, yaw);
  await waitGame(page, 0.3);
  const before = (await audio(page)).steps;
  await qa(page, 'stick', 0, 1, secs);
  const after = (await audio(page)).steps;
  return Object.fromEntries(Object.keys(after).map((k) => [k, after[k] - before[k]]));
}

test('footsteps follow the ground: sand on the beach, soil in the jungle, splashes in the creek', async ({ page }) => {
  await openGame(page);
  expect((await audio(page)).started).toBe(true);
  const beach = await walk(page, -40, 20, Math.PI / 2);
  expect(beach.sand).toBeGreaterThan(1);
  expect(beach.sand).toBeGreaterThan(beach.soil + beach.rock);
  await qa(page, 'scene', 'jungle');
  const s = await state(page);
  const jungle = await walk(page, s.pos.x, s.pos.z, Math.PI / 2);
  expect(jungle.soil).toBeGreaterThan(1);
  const creek = await walk(page, -127.28, -59.63, 0, 2);
  expect(creek.water).toBeGreaterThan(0);
});

test('birds sing by day under the canopy; insects and crickets take over at night', async ({ page }) => {
  await openGame(page);
  await qa(page, 'scene', 'jungle');
  await qa(page, 'hour', 10);
  // calls are scheduled on the audio clock (real seconds); wait for the first ones
  const b0 = (await audio(page)).birds;
  await expect.poll(async () => (await audio(page)).birds - b0, { timeout: 25_000 }).toBeGreaterThan(0);
  expect((await audio(page)).layers.insects).toBeLessThan(0.01);
  await qa(page, 'hour', 23);
  const c0 = (await audio(page)).crickets;
  await expect.poll(async () => (await audio(page)).crickets - c0, { timeout: 25_000 }).toBeGreaterThan(0);
  expect((await audio(page)).layers.insects).toBeGreaterThan(0.03);
});

test('the storm sounds: beds, thunder, timber, the reef and the plunge, then silence (MIC-138)', async ({ page }) => {
  await openGame(page);
  const storm = () => page.evaluate(() => __qa.storm());
  expect((await storm()).on).toBe(false);
  await page.evaluate(() => { __qa.storm('start'); __qa.storm('thunder'); __qa.storm('crash'); __qa.storm('plunge'); });
  expect(await storm()).toMatchObject({ on: true, thunder: 1, crash: 1, plunge: 1 });
  await expect.poll(async () => (await page.evaluate(() => __qa.storm('update'))).creaks, { timeout: 15_000 }).toBeGreaterThan(0);
  await page.evaluate(() => __qa.storm('stop'));
  expect((await storm()).on).toBe(false);
});

test('the creek babbles only near the creek', async ({ page }) => {
  await openGame(page);
  await qa(page, 'teleport', -127.28, -59.63, 0);
  await waitGame(page, 0.5);
  expect((await audio(page)).layers.creek).toBeGreaterThan(0.1);
  await qa(page, 'scene', 'beach');
  await waitGame(page, 0.5);
  expect((await audio(page)).layers.creek).toBeLessThan(0.02);
});
