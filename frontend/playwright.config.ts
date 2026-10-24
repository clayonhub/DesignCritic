import { defineConfig } from "@playwright/test";
export default defineConfig({
  timeout: 90000,
  use: {
    baseURL: "http://127.0.0.1:3000",
    channel: process.env.CI ? "chromium" : "chrome",
    viewport: { width: 1480, height: 940 },
  },
});
