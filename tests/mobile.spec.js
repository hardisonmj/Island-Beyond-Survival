import { test } from '@playwright/test';
import { openGame, qa, state, waitGame, shot, expect } from './game.js';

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

test('family-mode objective tracker does not overlap the toast area', async ({ page }, info) => {
  await openGame(page, 'autostart&mode=family');
  const objective = page.locator('.objective');
  await expect(objective).toBeVisible();
  // Worst case: force a long objective so it wraps to three lines.
  await page.evaluate(() => { document.querySelector('.objective').textContent = '▸ Gather sticks, palm fronds and vine fiber from the jungle edge near camp'; });
  const o = await objective.boundingBox();
  const t = await page.locator('.toasts').boundingBox();
  expect(t.y).toBeGreaterThanOrEqual(o.y + o.height + 4);
  await shot(page, info, 'family-objective');
});

test('view button works from a real tap, a bare click and the keyboard', async ({ page }) => {
  await openGame(page);
  const btn = page.locator('.topright .icon-btn').first();
  // real touch tap, both directions
  await btn.tap();
  await waitGame(page, 0.6);
  expect((await state(page)).view).toBe('first');
  await btn.tap();
  await waitGame(page, 0.6);
  expect((await state(page)).view).toBe('third');
  // element.click() sends only a click event, with no pointerdown before it (VoiceOver, automation).
  await btn.evaluate((el) => el.click());
  await waitGame(page, 0.6);
  expect((await state(page)).view).toBe('first');
  // keyboard: Enter on the focused button
  await btn.focus();
  await page.keyboard.press('Enter');
  await waitGame(page, 0.6);
  expect((await state(page)).view).toBe('third');
});

test('a real tap fires a button once, and does not press the next screen', async ({ page }) => {
  // Title screen: tapping New game opens the mode cards; the tap's follow-up click
  // must not choose a mode by itself.
  await page.goto('/index.html?qa');
  const newGame = page.locator('.title .btn', { hasText: 'New game' });
  await newGame.waitFor({ timeout: 90_000 });
  await newGame.tap();
  await expect(page.locator('.mode-card').first()).toBeVisible();
  // Let the browser deliver the tap's follow-up click: wait two rendered frames (they adapt to a slow CI GPU)
  // instead of sleeping on the wall clock. A fake clock would run the title scene's render loop 60 times and be slower.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await expect(page.locator('.mode-card').first()).toBeVisible();
  expect(await page.evaluate(() => window.__qa ? __qa.state().running : false)).toBeFalsy();
});

test('bag, craft and journal screens: SVG icons (MIC-102), the Roll and entries (MIC-151)', async ({ page }, info) => {
  await openGame(page);
  await page.evaluate(() => { __qa.give('stick', 3); __qa.give('fiber', 3); });
  await page.locator('.act.bag').tap();
  await expect(page.locator('.item .ic svg').first()).toBeVisible();
  expect(await page.locator('.item .ic svg').count()).toBe(2);
  await page.locator('button', { hasText: 'Craft' }).first().tap();
  expect(await page.locator('.recipe .ic svg').count()).toBeGreaterThanOrEqual(3);

  // Journal: opens from the bag, starts with only your line, and goes back to the tab it came from
  await page.locator('.tab', { hasText: 'Journal' }).tap();
  await expect(page.locator('.roll li')).toHaveCount(13);
  await expect(page.locator('.roll li.found')).toHaveText(['1YouDeckhand']);
  await expect(page.getByText('Nothing written yet.')).toBeVisible();
  await page.getByText('Back to bag').tap();
  await expect(page.locator('.recipe').first()).toBeVisible();

  await page.evaluate(() => { __qa.mode('family'); __qa.journal('ashore', 2); __qa.journal('water'); });
  await page.locator('.tab', { hasText: 'Journal' }).tap();
  await expect(page.locator('.roll li.found')).toHaveText(['1YouDeckhand', '2Rosa IbarraCook']);
  await expect(page.locator('.roll .blank')).toHaveCount(11);
  await expect(page.locator('.entry b')).toHaveText(['Ashore', 'Water']);
  await expect(page.locator('.entry p').first()).toContainText('They may be fine.');
  await shot(page, info, 'journal');
  await page.locator('.modal-head .icon-btn').tap();
  await expect(page.locator('.modal')).toHaveCount(0);
  expect((await state(page)).paused).toBe(false);
});

test('map: a tap opens it, it fills in as you explore, drag, pinch and buttons work, Family sees further (MIC-176)', async ({ page }, info) => {
  await openGame(page);
  await waitGame(page, 0.3);
  const map = () => qa(page, 'map');
  const drawn = () => page.waitForFunction(() => __qa.map().painting === 0);
  await page.locator('.map-btn').tap();
  await expect(page.locator('.modal.map canvas')).toBeVisible();
  expect((await state(page)).paused, 'the game waits while you read').toBe(true);
  await drawn();
  const first = await map(), me = (await state(page)).pos;
  expect(first.names, 'only camp and the wreck are known at the start').toEqual(['Crash Camp', 'Wreck of the Meridian']);
  expect(Math.hypot(first.x - me.x, first.z - me.z), 'centred on the player').toBeLessThan(1);
  await shot(page, info, 'map-start');

  // one finger drags the paper with it, two fingers pinch
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  await touch('touchStart', [200, 400]);
  await touch('touchMove', [140, 400]);
  await touch('touchEnd');
  await expect.poll(async () => (await map()).x, { message: 'dragging left looks further east' }).toBeCloseTo(first.x + 60 / first.scale, 0);
  await touch('touchStart', [170, 400], [230, 400]);
  await touch('touchMove', [140, 400], [260, 400]);
  await touch('touchEnd');
  await expect.poll(async () => (await map()).scale, { message: 'fingers twice as far apart, twice the size' }).toBeCloseTo(first.scale * 2, 1);
  await page.getByLabel('Zoom out').tap();
  expect((await map()).scale).toBeLessThan(first.scale * 1.5);
  await page.getByLabel('Centre on me').tap();
  expect(Math.abs((await map()).x - me.x)).toBeLessThan(1);
  await page.locator('.modal-head .icon-btn').tap();
  await expect(page.locator('.modal.map')).toHaveCount(0);
  expect((await state(page)).paused).toBe(false);

  // reaching a place draws it and names it
  await qa(page, 'scene', 'fig');
  await waitGame(page, 0.3);
  await page.keyboard.press('m');
  await expect(page.locator('.modal.map')).toBeVisible();
  await drawn();
  await expect.poll(async () => (await map()).names).toContain('The Old Fig');
  expect((await map()).names).not.toContain('Turtle Lagoon');
  expect((await map()).explored).toBeGreaterThan(first.explored);
  await shot(page, info, 'map-fig');
  await page.keyboard.press('m');
  await expect(page.locator('.modal.map')).toHaveCount(0);

  // a new Family game starts blank again but sees further
  await qa(page, 'start', 'family');
  await waitGame(page, 0.3);
  const family = (await map()).explored;
  expect(family).toBeGreaterThan(first.explored);
  expect(family).toBeLessThan(100);
});
