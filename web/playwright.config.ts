import { defineConfig, devices } from "@playwright/test";

const widths = [390, 820, 1440, 1920] as const;
const themes = ["dark", "light"] as const;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { baseURL: "http://localhost:4173", trace: "retain-on-failure" },
  // Runs against the production build, with the vercel.json headers (vite.config.ts preview).
  webServer: {
    command: "npm run preview -- --port 4173 --strictPort",
    url: "http://localhost:4173",
    reuseExistingServer: !process.env.CI,
  },
  projects: widths.flatMap((width) =>
    themes.map((theme) => ({
      name: `${width}-${theme}`,
      use: { ...devices["Desktop Chrome"], viewport: { width, height: width < 768 ? 844 : 900 }, theme },
    })),
  ),
});
