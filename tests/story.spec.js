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
