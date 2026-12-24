// Chapter 1, The Shore (docs/STORYBOARD.md). One game per flow; later tickets extend these tests.
import { test } from '@playwright/test';
import { openGame, qa, state, waitGame, shot, expect } from './game.js';

/** Average brightness (0-255) of the open sky just above the headland, right of centre, where the smoke stands. */
async function skyPatch(page) {
  const png = await page.screenshot({ clip: { x: 195, y: 330, width: 60, height: 60 } });
  return page.evaluate(async (b64) => {
    const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
    const c = new OffscreenCanvas(img.width, img.height), g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, img.width, img.height).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += (d[i] + d[i + 1] + d[i + 2]) / 3;
    return sum / (d.length / 4);
  }, png.toString('base64'));
}

test('signs of someone else: the footprints are hidden until shown, cost one draw call and can be followed (MIC-136); smoke shows from camp (MIC-137)', async ({ page }, info) => {
  await openGame(page);
  await qa(page, 'scene', 'beach');
  expect((await qa(page, 'prints')).visible, 'hidden at the start').toBe(false);
  await qa(page, 'scene', 'prints'); // stands at the start of the trail and shows it
  await qa(page, 'hour', 9);
  await waitGame(page, 1);
  const on = await state(page);
  const trail = await qa(page, 'prints');
  expect(trail.visible).toBe(true);
  expect(trail.count).toBeGreaterThan(200);
  expect(trail.distance).toBeLessThan(3);
  await shot(page, info, 'footprints');
  await qa(page, 'prints', false);
  await waitGame(page, 0.3);
  expect(on.draws - (await state(page)).draws, 'draw calls added').toBeLessThanOrEqual(1);

  // the far end is on dry land you can stand on, at the foot of the headland slope
  await qa(page, 'teleport', 262, 32, -1.2);
  await waitGame(page, 0.3);
  const end = await state(page);
  expect(end.swimming).toBe(false);
  expect(end.pos.y).toBeGreaterThan(4);
  expect((await qa(page, 'prints')).distance).toBeLessThan(1);

  // the smoke beyond the headland shows from camp on the lowest preset with its own sector not loaded, for one draw call
  await qa(page, 'quality', 'low');
  await qa(page, 'scene', 'camp');
  await qa(page, 'hour', 9);
  await qa(page, 'look', -1.6, 0.08);
  expect(await qa(page, 'smoke', false)).toBe(false);
  await waitGame(page, 1);
  const off = await state(page), before = await skyPatch(page);
  await qa(page, 'smoke', true);
  await waitGame(page, 0.5);
  const lit = await state(page);
  expect(lit.draws - off.draws, 'draw calls added by the smoke').toBeLessThanOrEqual(1);
  expect((await skyPatch(page)), 'the smoke darkens the sky above the headland').toBeLessThan(before - 1);
  expect((await qa(page, 'sectors')).terrain).not.toContain('palm-crescent');
  await shot(page, info, 'smoke');
});

test('New Game starts at 06:30 facing the wreck, rises to its feet, and the first pickup writes Ashore (MIC-147)', async ({ page }, info) => {
  await openGame(page);
  // the last view used is where New Game starts, also after a reload
  await qa(page, 'view', 'first');
  await page.reload();
  await page.waitForFunction(() => window.__qa && __qa.state().running, null, { timeout: 90_000 });
  expect((await state(page)).view).toBe('first');
  await page.evaluate(() => { __qa.start('family'); });
  await waitGame(page, 0.1);
  const lying = await state(page);
  expect(lying.day).toBe(1);
  expect(lying.hour).toBeGreaterThanOrEqual(6.5);
  expect(lying.hour).toBeLessThan(6.6);
  await waitGame(page, 2.2);
  const up = await state(page);
  expect(up.camera.y - lying.camera.y, 'eyes rise').toBeGreaterThan(0.6);
  await shot(page, info, 'dawn');
  // the wreck of the Meridian is straight ahead (camera yaw 0 looks north, so forward is (-sin, -cos))
  const wreck = (await qa(page, 'landmarks')).find((l) => l.id === 'wreck');
  const yaw = await page.evaluate(() => __qa.yaw());
  const d = Math.hypot(wreck.x - up.pos.x, wreck.z - up.pos.z);
  expect((-Math.sin(yaw) * (wreck.x - up.pos.x) - Math.cos(yaw) * (wreck.z - up.pos.z)) / d).toBeGreaterThan(0.98);

  // a second start, cut short by one still tap: standing at once
  await page.evaluate(() => { __qa.start('family'); });
  await page.touchscreen.tap(300, 420);
  await waitGame(page, 0.3);
  expect((await state(page)).camera.y - lying.camera.y).toBeGreaterThan(0.6);

  // picking something up writes the first entry, once
  expect((await state(page)).journal.entries).toEqual([]);
  for (const kind of ['stick', 'coconut']) {
    const n = await qa(page, 'nearestResource', kind);
    await qa(page, 'teleport', n.x, n.z + 1.6, 0);
    await qa(page, 'look', 0, -0.4);
    await waitGame(page, 0.3);
    await qa(page, 'interact');
    await waitGame(page, 0.3);
  }
  expect((await state(page)).journal.entries).toEqual(['ashore']);
});

test('water, roof and fire: each line and journal entry comes once per save, with Family wording (MIC-148)', async ({ page }, info) => {
  await openGame(page);
  await page.evaluate(() => { // keep every message, because they fade
    window.said = [];
    new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => window.said.push(n.textContent)))).observe(document.querySelector('.toasts'), { childList: true });
  });
  const said = (text) => page.evaluate((t) => window.said.filter((x) => x.includes(t)).length, text);

  // thirst: said once when it first drops below 65
  expect(await said('Your mouth is dry')).toBe(0);
  await qa(page, 'survival', { thirst: 60 });
  await waitGame(page, 0.5);
  expect(await said('Your mouth is dry')).toBe(1);

  // the first creek drink writes Water; a second adds nothing
  for (const z of [-60, -100, -140, -180, -220]) {
    await qa(page, 'teleport', -130, z, 0);
    await waitGame(page, 0.3);
    if ((await state(page)).interaction?.kind === 'drink') break;
  }
  for (let i = 0; i < 2; i++) { await qa(page, 'interact'); await waitGame(page, 0.3); }
  expect((await state(page)).journal.entries).toEqual(['water']);
  expect(await said('Journal: Water')).toBe(1);

  // 16:30 on day one without a roof
  await qa(page, 'hour', 16.4);
  await waitGame(page, 0.2);
  expect(await said('The light is going')).toBe(0);
  await qa(page, 'hour', 16.6);
  await waitGame(page, 0.3);
  expect(await said('The light is going')).toBe(1);

  // Family mode: the tracker moves on past water, a roof and a fire write their entries, and the fire has its own line
  await qa(page, 'mode', 'family');
  await qa(page, 'give', 'rope', 1);
  await qa(page, 'give', 'leanto_kit', 1);
  await qa(page, 'give', 'campfire_kit', 1);
  await qa(page, 'give', 'stick', 6);
  await qa(page, 'teleport', 20, 10, 0);
  await expect(page.locator('.objective')).toContainText('lean-to');
  await qa(page, 'use', 'leanto_kit');
  await waitGame(page, 0.5);
  await qa(page, 'place');
  await waitGame(page, 0.3);
  await expect(page.locator('.objective')).toContainText('campfire');
  await qa(page, 'teleport', 32, 8, 0);
  await qa(page, 'use', 'campfire_kit');
  await waitGame(page, 0.5);
  await qa(page, 'place');
  await waitGame(page, 0.3);
  const s = await state(page);
  expect(s.structures.length).toBe(2);
  expect(s.journal.entries).toEqual(['water', 'roof', 'fire']);
  expect(await said('You are safe by the fire.')).toBe(1);
  await expect(page.locator('.objective')).toContainText('Rest');
  await shot(page, info, 'fire');

  // Continue remembers what was said
  await qa(page, 'save');
  await page.goto('/index.html?qa');
  await page.getByText('Continue').click({ timeout: 90_000 });
  await page.waitForFunction(() => __qa.state().running);
  await waitGame(page, 0.5);
  const after = await state(page);
  expect(after.story.seen.sort()).toEqual(['dusk', 'safe', 'thirst']);
  expect(after.journal.entries).toEqual(['water', 'roof', 'fire']);
});

test('chapter 1 ends: the second dawn brings the prints and smoke, reaching them is saved (MIC-149)', async ({ page }, info) => {
  await openGame(page, 'autostart&mode=family');
  const signs = async () => [(await qa(page, 'prints')).visible, await qa(page, 'smoke')];
  // day one: standing on the route finds nothing
  await qa(page, 'teleport', 85, 34, -1.6);
  await qa(page, 'hour', 23.9);
  await waitGame(page, 0.5);
  expect(await signs()).toEqual([false, false]);
  expect((await state(page)).story.chapter).toBe(0);

  // awake past midnight: nothing until dawn, then both signs, and Family mode points the way
  await qa(page, 'teleport', -34, 22, 0);
  await qa(page, 'hour', 23.995);
  await page.waitForFunction(() => __qa.state().day === 2);
  await waitGame(page, 0.3);
  expect(await signs()).toEqual([false, false]);
  await qa(page, 'hour', 6);
  await waitGame(page, 0.3);
  expect(await signs()).toEqual([true, true]);
  expect((await state(page)).story.chapter, 'seen from camp is not found').toBe(0);
  await expect(page.locator('.objective')).toContainText('Follow the footprints');

  // walk onto them
  await qa(page, 'teleport', 85, 34, -1.6);
  await waitGame(page, 0.4);
  const s = await state(page);
  expect(s.journal.entries).toEqual(['footprints']);
  expect(s.story).toEqual({ seen: ['alive'], chapter: 1 });
  await expect(page.locator('.toast', { hasText: 'Someone else is alive.' })).toBeVisible();
  await expect(page.locator('.objective')).not.toContainText('footprints');
  await expect(page.locator('.objective'), 'never sent back to resting after day one').not.toContainText('Rest');
  await shot(page, info, 'found');

  // saved without being asked, and still there after Continue
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('ibs_save_slot1') || '{}').story?.chapter === 1);
  await page.goto('/index.html?qa');
  await page.getByText('Continue').click({ timeout: 90_000 });
  await page.waitForFunction(() => __qa.state().running);
  await waitGame(page, 0.5);
  expect((await state(page)).story).toEqual({ seen: ['alive'], chapter: 1 });
  expect(await signs()).toEqual([true, true]);
  // New Game starts the chapter over
  await page.evaluate(() => { __qa.start(); });
  await waitGame(page, 0.3);
  expect((await state(page)).story).toEqual({ seen: [], chapter: 0 });
  expect(await signs()).toEqual([false, false]);
});

/** From the title menu, like a player: New game, then a mode. */
async function newGameFromMenu(page, mode) {
  await page.goto('/index.html?qa');
  await page.locator('.title .btn', { hasText: 'New game' }).tap({ timeout: 90_000 });
  await page.locator(`.mode-card.${mode}`).tap();
  await page.waitForFunction(() => __qa.prologue().playing);
}
const prologueAt = (page, t) => page.waitForFunction((x) => __qa.prologue().t >= x || !__qa.prologue().playing, t, { timeout: 120_000 }).then(() => qa(page, 'prologue'));

test('prologue: the roll call plays over the storm, then the beach at 06:30, and its effects are freed (MIC-139, MIC-150)', async ({ page }, info) => {
  await newGameFromMenu(page, 'realistic');
  const first = await prologueAt(page, 1.5);
  expect(first.line).toBe('Orrin has the wheel.');
  await expect(page.locator('.prologue p')).toHaveText('Orrin has the wheel.');
  expect((await state(page)).running, 'nothing to save yet').toBe(false);
  await page.waitForFunction(() => __qa.prologue().flash > 0.1); // lightning
  await shot(page, info, 'storm');
  expect((await prologueAt(page, 11)).line).toBe('Reef!');
  await page.waitForFunction(() => __qa.state().running, null, { timeout: 120_000 }); // runs out by itself
  await waitGame(page, 0.3);
  const s = await state(page), after = await qa(page, 'prologue');
  expect(after.storm).toMatchObject({ on: false, thunder: 3, crash: 1, plunge: 1 });
  expect(after.playing).toBe(false);
  expect(after.flash).toBe(0);
  expect(s.day).toBe(1);
  expect(s.hour).toBeGreaterThanOrEqual(6.5);
  expect(s.hour).toBeLessThan(6.7);
  await expect(page.locator('.prologue')).toHaveCount(0);
  expect(await page.evaluate(() => !!__qa.find('storm-shot')), 'storm removed from the scene').toBe(false);

  // Continue never plays it
  await qa(page, 'save');
  await page.goto('/index.html?qa');
  await page.getByText('Continue').tap({ timeout: 90_000 });
  await page.waitForFunction(() => __qa.state().running);
  expect((await qa(page, 'prologue')).playing).toBe(false);
});

test('prologue: one tap skips it; Family is gentler; reduced motion has no lightning (MIC-150)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await newGameFromMenu(page, 'family');
  const p = await prologueAt(page, 3); // the first strike is at 2.6 s
  expect(p.storm.thunder).toBe(1);
  expect(p.flash, 'steady light, no flash').toBeCloseTo(0.22, 2);
  await page.locator('.prologue').tap();
  await page.waitForFunction(() => __qa.state().running);
  const s = await state(page);
  expect(s.mode).toBe('family');
  expect(s.hour).toBeLessThan(6.6);
  expect(s.paused).toBe(false);
  expect(await page.evaluate(() => __qa.prologue().storm.crash), 'no splintering hull in Family').toBe(0);
  await expect(page.locator('.objective')).toContainText('Gather');
});
