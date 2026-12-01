// Automated QA for ISLAND. Runs the real game in a phone-sized Chromium (same approach as Dino World).
// Local: npm run build && npm test   ·   Against a deploy: BASE_URL=https://… npx playwright test
import { defineConfig } from '@playwright/test';
const BASE = process.env.BASE_URL || 'http://localhost:8765';
export default defineConfig({
  testDir: 'tests',
  // CI's software GPU runs the game slowly; generous timeouts so timing never decides pass/fail.
  // Slowest test on CI is about 50 s, so 120 s keeps 2x headroom while a hung test fails in 2 min, not 5.
  timeout: process.env.CI ? 120_000 : 150_000,
  expect: { timeout: 30_000 },
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  outputDir: 'test-results',
  use: {
    baseURL: BASE,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    screenshot: 'only-on-failure',
    launchOptions: {
      executablePath: process.env.CHROME_PATH || undefined,
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
    },
  },
  webServer: process.env.BASE_URL ? undefined : {
    command: 'npx vite preview --port 8765 --strictPort',
    url: 'http://localhost:8765/index.html',
    reuseExistingServer: !process.env.CI,
  },
});
