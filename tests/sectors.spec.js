// Sector streaming (MIC-99): Palm Crescent (east) and Elder Grove (north) load as the player nears Wreck Coast's edge,
// share their border sample for sample, build a few milliseconds per frame, and are released when the player leaves.
import { test } from '@playwright/test';
import { openGame, qa, state, expect } from './game.js';

const sectors = (page) => qa(page, 'sectors');
const built = (page, n) => page.waitForFunction((n) => { const s = __qa.sectors(); return s.pending === 0 && s.terrain.length === n && s.vegetation.length === n; }, n);

test('Palm Crescent streams in beside Wreck Coast, matches its edge, and is released when far away', async ({ page }) => {
  await openGame(page);

  // Start: only the sector we stand in exists, and its ground is exactly what it was before streaming (heights from the previous build).
  let s = await sectors(page);
  expect(s.loaded).toEqual(['wreck-coast']);
  expect(s.chunks).toBe(64);
  for (const [x, z, h] of [[-400, -290, 34.84352], [0, -100, 7.93545], [400, 185, 26.02554], [-80, 280, -4.0536], [160, 90, -1.01363], [-240, -480, 72.00507]]) {
    expect(await qa(page, 'height', x, z), `ground at ${x},${z}`).toBeCloseTo(h, 3);
  }

  // Walking within 450 m of the edge starts the load; the build then finishes in small slices without a loading screen.
  await qa(page, 'teleport', 100, 100);
  await qa(page, 'settle');
  await built(page, 2);
  s = await sectors(page);
  expect(s.loaded).toEqual(['wreck-coast', 'palm-crescent']);
  expect(s.chunks).toBe(128);
  expect(s.longestStepMs, 'longest streaming step (software GPU browser)').toBeLessThan(250);

  // Shared edge: no step in the ground between the sectors (the steepest face here is the 24 m Black Rock cliff).
  for (let z = -480; z <= 470; z += 38) {
    const a = await qa(page, 'height', 511.99, z), b = await qa(page, 'height', 512.01, z);
    expect(Math.abs(a - b), `seam at z=${z}`).toBeLessThan(0.15);
  }

  // Far away, the sector is released: meshes, plants, colliders and resource nodes go with it.
  await qa(page, 'teleport', 1300, 150);
  await page.waitForFunction(() => __qa.sectors().loaded.length === 1);
  s = await sectors(page);
  expect(s.loaded).toEqual(['palm-crescent']);
  expect(s.chunks).toBe(64);
  expect(s.terrain).toEqual(['palm-crescent']);
});

test('player crosses into Palm Crescent on foot; it has its own palms, resources and beach', async ({ page }) => {
  await openGame(page);
  await qa(page, 'teleport', 488, 100, -Math.PI / 2);
  await qa(page, 'look', -Math.PI / 2, -0.1);
  await qa(page, 'settle');
  await built(page, 2);
  const y0 = (await state(page)).pos.y;
  await qa(page, 'stick', 0, 1, 8); // walk east over the border
  const crossed = await state(page);
  expect(crossed.pos.x, 'walked past the sector border').toBeGreaterThan(515);
  expect(Math.abs(crossed.pos.y - y0), 'no drop or jump at the border').toBeLessThan(3);

  // Palm Crescent on its own (Wreck Coast is released from here): palm fringe, gatherables, white beach.
  await qa(page, 'scene', 'crescent');
  await page.waitForFunction(() => __qa.sectors().loaded.length === 1);
  await qa(page, 'settle');
  await built(page, 1);
  const s = await state(page);
  expect(s.vegetation.palm0 + s.vegetation.palm1, 'palms planted').toBeGreaterThan(300);
  expect(s.vegetation.jungle0 + s.vegetation.jungle1, 'rainforest behind the beach').toBeGreaterThan(100);
  for (const kind of ['stick', 'stone', 'frond', 'coconut']) expect(s.resources[kind], `${kind} nodes`).toBeGreaterThan(5);
  const near = await qa(page, 'nearestResource');
  expect(near, 'something to gather in Palm Crescent').not.toBeNull();
  expect(near.id, 'Palm Crescent node ids are their own block').toBeGreaterThanOrEqual(1_000_000);
  expect(s.pos.y, 'standing on the beach, just above sea level').toBeGreaterThan(0.3);
  expect(s.pos.y).toBeLessThan(6);
});

test('walking north from Wreck Coast reaches Elder Grove: same ground at the border, Kahu Creek continues, giant trees', async ({ page }) => {
  await openGame(page);
  await qa(page, 'teleport', -60, -495, 0); // facing north, 17 m short of the border
  await qa(page, 'settle');
  await built(page, 2);
  expect((await sectors(page)).loaded).toEqual(['wreck-coast', 'elder-grove']);

  // Shared edge: heights match sample for sample, and Kahu Creek's valley carries on across it
  for (let x = -480; x <= 480; x += 40) {
    const a = await qa(page, 'height', x, -511.99), b = await qa(page, 'height', x, -512.01);
    expect(Math.abs(a - b), `seam at x=${x}`).toBeLessThan(0.15);
  }
  const valley = await qa(page, 'height', -153, -700), bank = await qa(page, 'height', -60, -700);
  expect(bank - valley, 'creek valley continues north of the border').toBeGreaterThan(8);

  const y0 = (await state(page)).pos.y;
  await qa(page, 'stick', 0, 1, 8); // walk north over the border
  const crossed = await state(page);
  expect(crossed.pos.z, 'walked past the sector border').toBeLessThan(-516);
  expect(Math.abs(crossed.pos.y - (await qa(page, 'height', crossed.pos.x, crossed.pos.z))), 'standing on the ground').toBeLessThan(0.6);
  expect(Math.abs(crossed.pos.y - y0), 'no drop or jump at the border').toBeLessThan(12);

  // Elder Grove on its own (Wreck Coast is released from here): giant trees, forest, gatherables, its own resource ids
  await qa(page, 'scene', 'spring');
  await page.waitForFunction(() => __qa.sectors().loaded.length === 1);
  await qa(page, 'settle');
  await built(page, 1);
  const s = await state(page);
  expect((await sectors(page)).loaded).toEqual(['elder-grove']);
  expect(s.vegetation.giant, 'giant trees (8 authored round the Grandfather Fig)').toBeGreaterThan(30);
  expect(s.vegetation.palm0 + s.vegetation.palm1, 'no palms this far inland').toBe(0);
  expect(s.vegetation.jungle0 + s.vegetation.jungle1, 'forest').toBeGreaterThan(300);
  for (const kind of ['stick', 'stone', 'fiber']) expect(s.resources[kind], `${kind} nodes`).toBeGreaterThan(5);
  const near = await qa(page, 'nearestResource');
  expect(near, 'something to gather at Kahu Spring').not.toBeNull();
  expect(near.id, 'Elder Grove node ids are their own block').toBeGreaterThanOrEqual(2_000_000);
});
