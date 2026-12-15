import { defineConfig, devices } from '@playwright/test';
import { unlockedState } from './e2e/unlocked';

const port = 4173;

export default defineConfig({
  testDir: 'e2e',
  // Text snapshots of exported documents are the same on every platform.
  snapshotPathTemplate: '{testDir}/__snapshots__/{arg}{ext}',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${port}/`,
    trace: 'off',
    acceptDownloads: true,
    // Past the password gate; the gate itself is tested with an empty browser.
    storageState: unlockedState(`http://127.0.0.1:${port}`),
  },
  // Tests run against the production build, including the service worker and the split exporter chunk.
  webServer: {
    command: `npm run build && npx vite preview --host 127.0.0.1 --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
