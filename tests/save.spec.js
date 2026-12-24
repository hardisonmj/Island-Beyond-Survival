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
  await qa(page, 'journal', 'ashore', 2);
  await qa(page, 'journal', 'water', 2); // a repeat adds nothing
  await qa(page, 'journal', undefined, 5);
  await qa(page, 'teleport', -60, 0, 1);
  await waitGame(page, 0.3);
  const before = await state(page), mapped = (await qa(page, 'map')).explored;
  expect(mapped, 'the map has filled in').toBeGreaterThan(20);
  await qa(page, 'save');
  // saves hold world coordinates (v2): the game's local (0, 0) is world (-1888, 1512)
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('ibs_save_slot1')));
  expect(stored.version).toBe(2);
  expect(Math.abs(stored.player.x - (before.pos.x - 1888)) + Math.abs(stored.player.z - (before.pos.z + 1512))).toBeLessThan(1);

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
  expect((await qa(page, 'map')).explored, 'the map survives Continue').toBe(mapped);
  expect(after.journal, 'journal and Roll survive Continue').toEqual({ entries: ['fire', 'ashore', 'water'], found: [2, 5] });
});

test('a v1 save from before world coordinates loads in the right place, and the original is kept', async ({ page }) => {
  // a v1 save made inside Palm Crescent: positions are in the old Wreck Coast frame
  const v1 = {
    version: 1, savedAt: Date.now(), mode: 'realistic', clock: 120, day: 2, hour: 10,
    player: { x: 1100, y: 6, z: 100, yaw: 0, camYaw: 0, camPitch: -0.12, view: 'third', stamina: 80 },
    survival: { health: 90, hunger: 60, thirst: 55, energy: 70 },
    inventory: { stick: 4 }, resources: {},
    structures: [{ id: 1, type: 'campfire', x: 1090, z: 100, rot: 0 }],
    stats: { collected: 3, crafted: 1, built: 1 },
  };
  await page.goto('/index.html?qa');
  await page.evaluate((save) => localStorage.setItem('ibs_save_slot1', JSON.stringify(save)), v1);
  await page.reload();
  await expect(page.getByText('Continue')).toBeVisible({ timeout: 90_000 });
  await page.getByText('Continue').click();
  await page.waitForFunction(() => __qa.state().running);
  await waitGame(page, 0.5);
  const s = await state(page);
  expect(Math.hypot(s.pos.x - 1100, s.pos.z - 100), 'same place').toBeLessThan(1);
  expect(s.inventory.stick).toBe(4);
  expect((await qa(page, 'map')).explored, 'an older save has no map: only the ground around the player is filled in').toBeLessThan(40);
  expect(s.journal, 'an older save has no journal: both start empty').toEqual({ entries: [], found: [] });
  expect(s.story, 'an older save has no story: chapter 1 still open, and only the thirst line has just been said').toEqual({ seen: ['thirst'], chapter: 0 });
  expect(await qa(page, 'prints').then((t) => t.visible), 'it is day two, so the footprints are out').toBe(true);
  expect(s.structures.length).toBe(1);
  expect(Math.hypot(s.structures[0].x - 1090, s.structures[0].z - 100), 'campfire still where it was').toBeLessThan(0.5);
  expect(await qa(page, 'sectors').then((r) => r.loaded), 'Palm Crescent streamed in around the saved spot').toContain('palm-crescent');

  // the next save is v2, and the v1 original is still there
  await qa(page, 'save');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('ibs_save_slot1')));
  expect(stored.version).toBe(2);
  expect(Math.abs(stored.player.x - (1100 - 1888))).toBeLessThan(2);
  const kept = await page.evaluate(() => new Promise((resolve) => {
    const open = indexedDB.open('island-beyond-survival', 1);
    open.onsuccess = () => { const r = open.result.transaction('saves').objectStore('saves').get('slot1-v1'); r.onsuccess = () => resolve(r.result || null); };
  }));
  expect(kept?.version, 'v1 original kept').toBe(1);
  expect(kept.player.x).toBe(1100);
});
