import { defineConfig, devices } from '@playwright/test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = Number(process.env.E2E_PORT ?? 8790);
// E2E_BASE_URL=http://host:port tests an already-running server (e.g. the Docker container) instead of starting one.
const EXTERNAL = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'tests/e2e/.output/results',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: EXTERNAL ?? `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
    viewport: { width: 1440, height: 900 },
  },
  // E2E_CHANNEL=msedge|chrome runs against an installed browser instead of `playwright install chromium`.
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, ...(process.env.E2E_CHANNEL ? { channel: process.env.E2E_CHANNEL } : {}) },
    },
  ],
  webServer: EXTERNAL
    ? undefined
    : {
    command: 'pnpm --filter @lastlantern/web build && node --disable-warning=ExperimentalWarning --import tsx apps/server/src/index.ts',
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      PORT: String(PORT),
      HOST: '127.0.0.1',
      DB_PATH: join(tmpdir(), `ll-e2e-${Date.now()}.sqlite`),
      LOG_LEVEL: 'warn',
      PUBLIC_ROOMS: 'true',
      SPECTATOR_DELAY_SECONDS: '2',
    },
  },
});
