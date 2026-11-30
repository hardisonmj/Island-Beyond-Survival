// Shared helpers: open the game with QA hooks, read state, wait on game time.
import { expect } from '@playwright/test';

export async function openGame(page, query = 'autostart') {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/index.html?qa' + (query ? '&' + query : ''));
  try {
    await page.waitForFunction(() => window.__qa && window.__qa.state().running, null, { timeout: 90_000 });
  } catch (e) {
    throw new Error('The game did not finish loading. Page errors: ' + (errors.join(' | ') || 'none') + '\n' + e.message);
  }
  await page.evaluate(() => __qa.closePopups());
  return errors;
}
export const qa = (page, fn, ...args) => page.evaluate(([f, a]) => __qa[f](...a), [fn, args]);
export const state = (page) => page.evaluate(() => __qa.state());

/** Game time runs slower than real time on a software GPU, so wait on the game's own clock. */
export async function waitGame(page, secs) {
  const t0 = (await state(page)).time;
  await page.waitForFunction((t) => __qa.state().time >= t, t0 + secs, { timeout: 120_000, polling: 200 });
}
export async function shot(page, testInfo, name) {
  await testInfo.attach(name, { body: await page.screenshot(), contentType: 'image/png' });
}
export { expect };
