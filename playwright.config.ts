import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e", workers: 4, fullyParallel: true, timeout: 30000,
  // Safari's engine stands in for iPhone and iPad.
  projects: [{ name: "chrome", use: { channel: "chrome" } }, { name: "safari", use: { browserName: "webkit" } }],
  use: { baseURL: "http://localhost:4180", viewport: { width: 390, height: 844 } },
  webServer: { command: "npm run preview", url: "http://localhost:4180", reuseExistingServer: true },
});
