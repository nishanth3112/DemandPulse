import { readFileSync } from "node:fs";
import path from "node:path";
import { test as base } from "@playwright/test";

type Fixtures = { theme: "light" | "dark"; consoleErrors: string[]; demoStores: string[] };

export const test = base.extend<Fixtures>({
  theme: ["dark", { option: true }],
  page: async ({ page, theme }, use) => {
    await page.addInitScript((t) => localStorage.setItem("demandpulse-theme", t), theme);
    await use(page);
  },
  consoleErrors: async ({ page }, use) => {
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(e.message));
    await use(errors);
  },
  demoStores: async ({}, use) => {
    const manifest = JSON.parse(readFileSync(path.resolve(import.meta.dirname, "../public/data/manifest.json"), "utf8")) as {
      stores: { columns: string[]; rows: string[][] };
    };
    const i = manifest.stores.columns.indexOf("store_code");
    await use(manifest.stores.rows.map((r) => r[i] ?? ""));
  },
});

export { expect } from "@playwright/test";
