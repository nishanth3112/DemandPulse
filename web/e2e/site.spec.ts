import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const routes = ["/", "/stores", "/forecasts", "/risk", "/customers", "/compare", "/methodology", "/no-such-page"];
const kpiRoutes = ["/", "/forecasts", "/risk", "/customers"];

// Routes with no labelled section in <main>: stores (a plain table), compare with no stores picked, and not-found.
const noSection = new Set(["/stores", "/compare", "/no-such-page"]);

async function ready(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator("h1").first()).toBeVisible();
  if (!noSection.has(path)) {
    await expect(page.locator('main section[aria-label]').first()).toBeVisible();
  }
  await expect(page.locator('[data-slot="skeleton"]')).toHaveCount(0);
}

for (const path of routes) {
  test(`route ${path}: loads, no errors, no overflow`, async ({ page, consoleErrors }) => {
    await ready(page, path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    expect(consoleErrors).toEqual([]);
  });
}

for (const path of kpiRoutes) {
  test(`KPI cards in a row share a height on ${path}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await ready(page, path);
    const boxes = await page.locator('[data-slot="kpi-card"]').evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect();
        return { top: Math.round(r.top + window.scrollY), h: r.height };
      }),
    );
    expect(boxes.length).toBeGreaterThan(0);
    const rows = Map.groupBy(boxes, (b) => b.top);
    for (const row of rows.values()) {
      const hs = row.map((b) => b.h);
      expect(Math.max(...hs) - Math.min(...hs)).toBeLessThanOrEqual(1);
    }
  });
}

test.describe("interactions", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(!/^(390|1440)-/.test(testInfo.project.name), "interactions run at phone and desktop widths only");
  });

  test("store drawer opens and closes", async ({ page, demoStores }) => {
    const code = demoStores[0] ?? "";
    await ready(page, "/stores");
    await page.getByRole("button", { name: `Open ${code}` }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText(code);
    await expect(page).toHaveURL(/store=/);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page).not.toHaveURL(/store=/);
  });

  test("command palette jumps to a store", async ({ page, demoStores }) => {
    const code = demoStores[0] ?? "";
    await ready(page, "/");
    await page.keyboard.press("Control+K");
    await page.getByPlaceholder("Search pages, stores and actions").fill(code);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`store=${code}`));
  });

  test("guided story steps and ends", async ({ page }) => {
    await ready(page, "/stores");
    await page.getByRole("button", { name: "Start the guided story" }).click();
    await expect(page).toHaveURL(/\/\?story=1/);
    const card = page.locator('[role="dialog"][aria-modal="false"]');
    await expect(card).toContainText("Step 1 of 6");
    await card.getByRole("button", { name: "Next" }).click();
    await expect(card).toContainText("Step 2 of 6");
    await page.keyboard.press("Escape");
    await expect(card).toBeHidden();
  });

  test("compare shows both stores side by side", async ({ page, demoStores }, testInfo) => {
    await ready(page, `/compare?stores=${demoStores[0]},${demoStores[1]}`);
    if (testInfo.project.name.startsWith("1440")) {
      await expect(page.getByRole("table", { name: "Side by side" })).toBeVisible();
    } else {
      await expect(page.locator('section[aria-label="Side by side"]')).toBeVisible();
    }
    await expect(page.locator('section[aria-label="Weekly revenue"]')).toBeVisible();
    await expect(page.locator('section[aria-label="Forecast error"]')).toBeVisible();
  });
});

test.describe("accessibility", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(!/^1440-/.test(testInfo.project.name), "axe runs at 1440 in both themes");
  });

  for (const path of routes) {
    test(`axe ${path}`, async ({ page }) => {
      await ready(page, path);
      // Stops CSS transitions so axe does not sample a colour mid-fade; static contrast problems still fail.
      await page.addStyleTag({ content: "*,*::before,*::after{transition:none!important;animation:none!important}" });
      await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => done())));
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
      const bad = violations
        .filter((v) => v.impact === "serious" || v.impact === "critical")
        .map((v) => `${v.id}: ${v.help} (${v.nodes[0]?.target.join(" ")}) x${v.nodes.length}`);
      expect(bad).toEqual([]);
    });
  }
});
