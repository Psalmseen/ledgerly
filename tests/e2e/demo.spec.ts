import { expect, test } from "@playwright/test";

test("demo: one click into a read-only dashboard full of data", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /demo/i }).click();
  await expect(page).toHaveURL(/\/demo$/);
  await expect(page.getByRole("heading", { name: "Northwind Supplies" })).toBeVisible();
  await expect(page.getByText(/read-only demo/).filter({ visible: true })).toBeVisible();
  await expect(page.getByText("Cash received per month")).toBeVisible();
  await expect(page.locator("svg[role=img] path").first()).toBeVisible();

  // Writes are refused with a clear message.
  await page.goto("/demo/customers/new");
  await page.getByLabel("Name", { exact: true }).filter({ visible: true }).fill("Not allowed");
  await page.getByRole("button", { name: "Create customer" }).click();
  await expect(
    page
      .getByText(/read-only demo/)
      .filter({ visible: true })
      .last(),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/customers\/new$/);
});

test("demo: Cmd+K search, dark mode and the mobile menu", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /demo/i }).click();
  await expect(page).toHaveURL(/\/demo$/);

  await page.getByRole("button", { name: "Toggle dark mode" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);

  // Retry until the page has hydrated and the shortcut is listening.
  await expect(async () => {
    await page.keyboard.press("ControlOrMeta+k");
    await expect(page.getByRole("combobox", { name: "Search" })).toBeVisible({ timeout: 500 });
  }).toPass();
  await page.keyboard.type("overdue");
  await expect(page.getByRole("option", { name: "Overdue invoices" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/demo\/invoices\?status=overdue$/);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("dialog").getByRole("link", { name: "Products" }).click();
  await expect(page).toHaveURL(/\/demo\/products$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const api = await page.request.get("/api/v1/orgs/demo/products?sort=-stock");
  expect(api.status()).toBe(200);
  expect((await api.json()).meta.total).toBeGreaterThan(0);
});

test("demo: money out and profit", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /demo/i }).click();
  await expect(page).toHaveURL(/\/demo$/);
  await expect(page.getByText(/Net (profit|loss) this month/)).toBeVisible();

  await page.getByRole("link", { name: "Profit & loss" }).filter({ visible: true }).click();
  await expect(page.getByRole("heading", { name: "Profit and loss statement" })).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "Cost of goods sold" })).toBeVisible();

  await page.getByRole("link", { name: "Expenses" }).filter({ visible: true }).click();
  await expect(page.getByText("To pay", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Overdue" }).click();
  await expect(page.locator("tbody tr").first()).toBeVisible();

  await page.getByRole("link", { name: "Purchases" }).filter({ visible: true }).click();
  await page.getByRole("link", { name: "On order" }).click();
  await page.locator("tbody a").first().click();
  await expect(page.getByRole("button", { name: "Mark received" })).toBeVisible();
});
