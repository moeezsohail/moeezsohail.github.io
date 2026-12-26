import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://127.0.0.1:4317',
    // Set PW_CHANNEL=chrome to use an installed Chrome instead of downloading one.
    channel: process.env.PW_CHANNEL
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } }
  ],
  // Tests run against the static export, so build first.
  webServer: {
    command: 'node scripts/serve-out.mjs',
    url: 'http://127.0.0.1:4317',
    reuseExistingServer: false
  }
});
