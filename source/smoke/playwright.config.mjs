import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testMatch: '*.spec.mjs',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  retries: 0,
  forbidOnly: true,
  reporter: 'list',
  use: { ...devices['Desktop Chrome'], locale: 'en-GB', trace: 'off', video: 'off', screenshot: 'only-on-failure' },
});
