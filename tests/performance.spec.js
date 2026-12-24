// Triangle budgets per graphics preset (docs/PERFORMANCE_REPORT.md). Triangle and draw counts are the
// same on any GPU, so they are checked here even though frame times in this software-GPU browser aren't.
import { test } from '@playwright/test';
import { openGame, qa, state, waitGame, expect } from './game.js';

const BUDGET = { low: 300_000, medium: 600_000 };

for (const [preset, max] of Object.entries(BUDGET)) {
  test(`${preset} preset stays within ${max / 1000}k triangles at camp, beach, jungle, Palm Crescent and Elder Grove`, async ({ page }) => {
    await openGame(page);
    await qa(page, 'quality', preset);
    for (const scene of ['camp', 'beach', 'jungle', 'palmbeach', 'plateau', 'grove']) {
      await qa(page, 'scene', scene);
      await qa(page, 'settle'); // Palm Crescent and Elder Grove stream in; wait for it so the budget covers it
      await qa(page, 'hour', 10);
      await waitGame(page, 1.5);
      const s = await state(page);
      expect(s.triangles, `${preset} @ ${scene}`).toBeLessThanOrEqual(max);
      expect(s.draws, `${preset} @ ${scene} draw calls`).toBeLessThanOrEqual(150);
    }
  });
}

test('far jungle trees are impostors and nearby ones are real models', async ({ page }) => {
  await openGame(page);
  await qa(page, 'quality', 'medium');
  await qa(page, 'scene', 'jungle');
  await waitGame(page, 1);
  const v = (await state(page)).vegetation;
  expect(v.jungle0_near + v.jungle1_near).toBeGreaterThan(10);
  expect(v.floor_near, 'leaves and seedlings cover the ground nearby (MIC-177)').toBeGreaterThan(80);
  expect(v.jungle0_mid + v.jungle1_mid).toBeGreaterThan(10);
});
