import { defineConfig } from "@playwright/test";
import churchConfig from "./playwright.church.config";

const port = 4175;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  ...churchConfig,
  testMatch: ["kjv-reader.spec.ts"],
  use: { ...churchConfig.use, baseURL },
  webServer: {
    command: `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
    env: {
      VITE_CHURCH_RESOLVE: "stub",
      VITE_SUPABASE_URL: "https://kjv-test.supabase.invalid",
      VITE_SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
      VITE_DAILY_BIBLE_SUPABASE_URL: "",
      VITE_DAILY_BIBLE_SUPABASE_PUBLISHABLE_KEY: "",
    },
  },
});
