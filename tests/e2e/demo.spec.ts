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
