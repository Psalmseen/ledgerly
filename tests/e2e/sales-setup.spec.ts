import { expect, test } from "@playwright/test";

const run = Date.now().toString(36);
const email = `e2e-${run}@test.local`;
const slug = `e2e-shop-${run}`;

test("signed-out visitors are sent to sign in", async ({ page }) => {
  await page.goto(`/${slug}`);
  await expect(page).toHaveURL(/\/sign-in/);
});

test("owner sets up a business, adds a customer and a product, and adjusts stock", async ({
  page,
}) => {
  // Next keeps recently visited pages mounted but hidden, so only match visible fields and text.
  const field = (label: string | RegExp) =>
    page.getByLabel(label, { exact: typeof label === "string" }).filter({ visible: true });
  const text = (t: string, exact = false) => page.getByText(t, { exact }).filter({ visible: true });

  // Sign up
  await page.goto("/sign-up");
  await field("Name").fill("E2E Owner");
  await field("Email").fill(email);
  await field("Password").fill("correct-horse-battery");
  await page.getByRole("button", { name: "Create account" }).click();

  // Onboarding
  await expect(page).toHaveURL(/\/onboarding/);
  await field("Business name").fill("E2E Shop");
  await field("Dashboard address").fill(slug);
  await page.getByRole("button", { name: "Create organization" }).click();
  await expect(page).toHaveURL(new RegExp(`/${slug}$`));
  await expect(page.getByRole("heading", { name: "E2E Shop" })).toBeVisible();

  // Customer
  await page.getByRole("link", { name: "Customers", exact: true }).click();
  await page.getByRole("link", { name: "New customer" }).click();
  await field("Name").fill("Ada Lovelace");
  await field("Email").fill("ada@example.com");
  await page.getByRole("button", { name: "Create customer" }).click();
  await expect(page.getByRole("heading", { name: "Ada Lovelace" })).toBeVisible();
  await expect(text("Added customer Ada Lovelace")).toBeVisible();

  await page.getByRole("link", { name: "Customers" }).first().click();
  await page.getByRole("searchbox").fill("lovelace");
  await expect(page).toHaveURL(/q=lovelace/);
  await expect(page.getByRole("link", { name: "Ada Lovelace" })).toBeVisible();
  await page.getByRole("searchbox").fill("nobody");
  await expect(text('No customers match "nobody".')).toBeVisible();

  // Product
  await page.getByRole("link", { name: "Products" }).click();
  await page.getByRole("link", { name: "New product" }).click();
  await field("Name").fill("Coffee mug");
  await field("SKU").fill("mug-001");
  await field(/^Price/).fill("12.50");
  await field(/^Cost/).fill("4.00");
  await field("Opening stock").fill("3");
  await field("Low-stock alert at").fill("5");
  await page.getByRole("button", { name: "Create product" }).click();
  await expect(page.getByRole("heading", { name: "Coffee mug" })).toBeVisible();
  await expect(text("MUG-001", true)).toBeVisible();
  await expect(text("Low stock").first()).toBeVisible();

  // Stock
  await field("Quantity").fill("10");
  await page.getByRole("button", { name: "Record stock change" }).click();
  await expect(text("Stock +10 (restock) for Coffee mug")).toBeVisible();
  await expect(text("Low stock")).toHaveCount(0);

  await field("Reason").selectOption("damage");
  await field("Quantity").fill("50");
  await page.getByRole("button", { name: "Record stock change" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "in stock" })).toContainText(
    "Only 13 in stock",
  );
});
