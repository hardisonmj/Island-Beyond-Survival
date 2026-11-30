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
  await waitGame(page, 0.4);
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
