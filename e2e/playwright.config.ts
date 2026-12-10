import { defineConfig, devices } from '@playwright/test';

const PORT = 4321;
const isCI = !!process.env['CI'];

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  ...(isCI ? { workers: 2 } : {}),
  reporter: isCI
    ? [['github'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORT}/optik/`,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  // Desktop y móvil: los 4 proyectos que pide OPK-7.
  projects: [
    { name: 'desktop-chrome', use: { ...devices['Desktop Chrome'] } },
    { name: 'desktop-safari', use: { ...devices['Desktop Safari'] } },
    { name: 'pixel-7', use: { ...devices['Pixel 7'] } },
    { name: 'iphone-15', use: { ...devices['iPhone 15'] } },
  ],
  // Se prueba el build de producción del sitio, no el servidor de desarrollo.
  webServer: {
    command: `pnpm --filter @optik/web build && pnpm --filter @optik/web preview --port ${PORT}`,
    url: `http://localhost:${PORT}/optik/`,
    reuseExistingServer: !isCI,
    timeout: 120_000,
  },
});
