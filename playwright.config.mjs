import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.mjs",
  workers: 2,
  globalSetup: "./tests/serve-site.mjs",
  use: {
    baseURL: `http://127.0.0.1:${process.env.AVALANCHE_TEST_PORT ?? 4173}/Blog_Vuepress/`,
    launchOptions: process.env.AVALANCHE_CHROMIUM ? { executablePath: process.env.AVALANCHE_CHROMIUM } : {},
  },
});
