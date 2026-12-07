import { defineConfig } from '@playwright/test';

// PW_CHANNEL=msedge uses an installed Edge when browser downloads are blocked
const channel = process.env['PW_CHANNEL'];
const viewport = (width: number, height: number) => ({ use: { viewport: { width, height } } });

export default defineConfig({
  testDir: './tests/e2e',
  // one IP means shared rate limits and one database, so tests run one at a time
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  reporter: process.env['CI'] ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://127.0.0.1:8081',
    trace: 'retain-on-failure',
    launchOptions: {
      args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
    },
    ...(channel && { channel }),
  },
  projects: [
    { name: 'mobile', ...viewport(360, 740) },
    { name: 'tablet', ...viewport(768, 1024) },
    { name: 'desktop', ...viewport(1440, 900) },
  ],
});
