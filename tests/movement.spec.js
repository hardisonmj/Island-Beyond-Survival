import { test } from '@playwright/test';
import { openGame, qa, state, waitGame, shot, expect } from './game.js';

test('stick moves the player and both views share one position', async ({ page }, info) => {
  await openGame(page);
  await qa(page, 'look', 0, -0.1); // face north, up the beach
  const a = await state(page);
  await qa(page, 'stick', 0, 1, 2);
  const b = await state(page);
  expect(b.pos.z).toBeLessThan(a.pos.z - 2); // moved north
  await qa(page, 'view', 'first');
  await waitGame(page, 0.6);
  const c = await state(page);
  expect(c.firstPerson).toBe(true);
  expect(Math.hypot(c.pos.x - b.pos.x, c.pos.z - b.pos.z)).toBeLessThan(0.5); // switching never moves you
  await shot(page, info, 'first-person');
  await qa(page, 'stick', 0, 1, 1.5);
  const d = await state(page);
  expect(d.pos.z).toBeLessThan(c.pos.z - 1);
  expect(d.character.kind).toBe('glb'); // production castaway model is the one being animated
  await qa(page, 'view', 'third');
  await waitGame(page, 0.6);
  const e = await state(page);
  expect(e.firstPerson).toBe(false);
  const camDist = Math.hypot(e.camera.x - e.pos.x, e.camera.z - e.pos.z);
  expect(camDist).toBeGreaterThan(0.8);
});

test('third-person camera pulls in instead of going through a tree', async ({ page }) => {
  await openGame(page, 'scene=jungle');
  // look back along a line through tree trunks many times; camera must never be inside a trunk collider
  for (let i = 0; i < 8; i++) {
    await qa(page, 'look', (i / 8) * Math.PI * 2, -0.2);
    await waitGame(page, 0.4);
    const inside = await page.evaluate(() => {
      const s = __qa.state();
      return s.camera.y < s.pos.y - 5; // fell under terrain = broken
    });
    expect(inside).toBe(false);
  }
});

test('cannot walk or swim up the Black Rock cliffs', async ({ page }) => {
  await openGame(page);
  // in the water at the foot of the 24 m basalt cliffs, facing them (north-east)
  await qa(page, 'teleport', 330, 240, -0.6);
  await qa(page, 'look', -0.6, -0.1);
  await waitGame(page, 1);
  await qa(page, 'stick', 0, 1, 14); // long enough to reach the rock face and keep pushing
  const b = await state(page);
  expect(b.swimming).toBe(false); // reached the rocks at the waterline
  expect(b.pos.y).toBeLessThan(4); // …and never got onto the clifftop
});

test('wading into deep water switches to swimming', async ({ page }) => {
  await openGame(page);
  await qa(page, 'teleport', 40, 120, Math.PI);
  await waitGame(page, 1);
  const s = await state(page);
  expect(s.swimming).toBe(true);
  // the production castaway swims with the swim clips (falls back to the procedural body until the GLB loads)
  await expect.poll(async () => (await state(page)).character.kind, { timeout: 20_000 }).toBe('glb');
  await waitGame(page, 0.5);
  expect((await state(page)).character.clip).toMatch(/^Swim/);
});
