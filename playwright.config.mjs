import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4173/nine-lights/";

export default defineConfig({
  testDir: "./apps/web/tests",
  use: { baseURL, viewport: { width: 1440, height: 810 } },
  webServer: {
    command: "npm run preview --workspace apps/web -- --host 127.0.0.1 --port 4173 --strictPort --base /nine-lights/",
    url: baseURL,
  },
});
