import { test } from '@playwright/test';
import { openGame, qa, state, waitGame, shot, expect } from './game.js';

test('gather → craft cordage → craft and place lean-to → rest', async ({ page }, info) => {
  await openGame(page);
  // walk up to real resources and pick them up with the interact action, like a player
  let picked = 0;
  for (const kind of ['stick', 'stone', 'coconut']) {
    const n = await qa(page, 'nearestResource', kind);
    expect(n).not.toBeNull();
    await qa(page, 'teleport', n.x, n.z + 1.6, 0); // stand just south, facing north at it
    await qa(page, 'look', 0, -0.4);
    await waitGame(page, 0.3);
    const s0 = await state(page);
    expect(s0.interaction?.kind).toBe('pickup');
    await qa(page, 'interact');
    await waitGame(page, 0.3);
    const s1 = await state(page);
    if ((s1.inventory[kind] ?? 0) > (s0.inventory[kind] ?? 0)) picked++;
    // the castaway kneels to gather (once the production model has loaded; the fallback body has no clips)
    if (kind === 'stick' && s1.character.kind === 'glb') expect(s1.character.clip).toBe('Fixing_Kneeling');
  }
  expect(picked).toBe(3);

  // crafting consumes inputs (realistic costs)
  await qa(page, 'give', 'fiber', 6);
  await qa(page, 'give', 'stick', 8);
  await qa(page, 'give', 'frond', 6);
  expect(await qa(page, 'craft', 'rope')).toBe(null);
  expect(await qa(page, 'craft', 'rope')).toBe(null);
  let s = await state(page);
  expect(s.inventory.rope).toBe(2);
  expect(s.inventory.fiber ?? 0).toBe(0);
  expect(await qa(page, 'craft', 'leanto')).toBe(null);
  s = await state(page);
  expect(s.inventory.leanto_kit).toBe(1);
  expect(s.inventory.rope ?? 0).toBe(0);

  // place it on open sand
  await qa(page, 'teleport', 20, 10, 0);
  await qa(page, 'look', 0, -0.2);
  await qa(page, 'use', 'leanto_kit');
  await waitGame(page, 0.5);
  await qa(page, 'place');
  await waitGame(page, 0.3);
  s = await state(page);
  expect(s.structures.length).toBe(1);
  expect(s.inventory.leanto_kit ?? 0).toBe(0);
  await shot(page, info, 'shelter');

  // walk into it and rest at night
  const st = s.structures[0];
  await qa(page, 'teleport', st.x, st.z, 0);
  await qa(page, 'hour', 22);
  await waitGame(page, 0.4);
  s = await state(page);
  expect(s.interaction?.label).toMatch(/Sleep/);
  await qa(page, 'interact');
  // the screen fades first; the night only passes once it is dark
  await waitGame(page, 0.3);
  const fade = page.locator('.fade');
  expect((await state(page)).hour).toBeLessThan(23);
  expect(Number(await fade.evaluate((e) => getComputedStyle(e).opacity))).toBeGreaterThan(0);
  await expect(fade).toHaveCSS('pointer-events', 'none');
  await waitGame(page, 1.8);
  await expect(fade).toHaveCSS('opacity', '0');
  s = await state(page);
  expect(s.hour).toBeGreaterThan(5.9);
  expect(s.hour).toBeLessThan(7);
  expect(s.survival.energy).toBeGreaterThan(90);
});

test('family mode makes recipes cheaper without touching progress', async ({ page }) => {
  await openGame(page);
  await qa(page, 'give', 'stick', 10);
  await qa(page, 'mode', 'family');
  const s = await state(page);
  expect(s.mode).toBe('family');
  expect(s.inventory.stick).toBe(10);
  await qa(page, 'give', 'fiber', 2); // family: 3 × 0.6 → 2 fiber per cordage
  expect(await qa(page, 'craft', 'rope')).toBe(null);
});

test('creek water is drinkable, the sea is not', async ({ page }) => {
  await openGame(page);
  // walk up Kahu Creek; somewhere without a stone underfoot, drinking must be offered
  let s;
  let drinkable = false;
  for (const z of [-60, -100, -140, -180, -220]) {
    await qa(page, 'teleport', -130, z, 0);
    await waitGame(page, 0.3);
    s = await state(page);
    if (s.interaction?.kind === 'drink') { drinkable = true; break; }
  }
  expect(drinkable).toBe(true);
  const thirstBefore = s.survival.thirst;
  await qa(page, 'survival', { thirst: 40 });
  await qa(page, 'interact');
  await waitGame(page, 0.3);
  expect((await state(page)).survival.thirst).toBeGreaterThan(60);
  void thirstBefore;
  await qa(page, 'teleport', 30, 42, Math.PI);
  await waitGame(page, 0.4);
  s = await state(page);
  expect(s.interaction?.label ?? '').not.toMatch(/fresh/);
});

test('in the creek next to a stone, both Pick up and Drink are offered (MIC-101)', async ({ page }, info) => {
  await openGame(page);
  let found = null;
  // Find a drinkable creek spot, then stand beside the nearest stone and face it.
  for (const z of [-40, -60, -80, -100, -120, -140, -160, -180, -200, -220]) {
    await qa(page, 'teleport', -130, z, 0);
    await waitGame(page, 0.2);
    if ((await state(page)).interaction?.kind !== 'drink') continue;
    const stone = await qa(page, 'nearestResource', 'stone');
    if (!stone || stone.d > 8) continue;
    const yaw = Math.atan2(-1, -0); // game yaw convention: atan2(-dx, -dz); this faces +x, toward the stone
    await qa(page, 'teleport', stone.x - 1, stone.z, yaw);
    await qa(page, 'look', yaw, -0.4);
    await waitGame(page, 0.3);
    const s = await state(page);
    if (s.interaction?.kind === 'pickup' && s.interaction.secondary?.kind === 'drink') { found = s; break; }
  }
  expect(found, 'a creek spot with a stone in reach and drinkable water').not.toBeNull();
  await expect(page.locator('.act.alt')).toBeVisible();
  // Drink via the second action: thirst goes up, the stone stays.
  await qa(page, 'survival', { thirst: 40 });
  const stonesBefore = found.inventory.stone ?? 0;
  await qa(page, 'interact2');
  await waitGame(page, 0.3);
  let s = await state(page);
  expect(s.survival.thirst).toBeGreaterThan(60);
  expect(s.inventory.stone ?? 0).toBe(stonesBefore);
  // Pick up still works with the main action.
  await qa(page, 'interact');
  await waitGame(page, 0.3);
  s = await state(page);
  expect(s.inventory.stone ?? 0).toBe(stonesBefore + 1);
  await shot(page, info, 'creek-pickup-and-drink');
});
