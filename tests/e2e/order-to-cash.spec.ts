import { expect, test } from "@playwright/test";

const run = `${Date.now().toString(36)}b`;
const slug = `e2e-o2c-${run}`;

test("order to cash: order, confirm, invoice, partial and full payment, PDF", async ({ page }) => {
  const field = (label: string | RegExp) =>
    page.getByLabel(label, { exact: typeof label === "string" }).filter({ visible: true });
  const text = (t: string | RegExp, exact = false) =>
    page.getByText(t, { exact }).filter({ visible: true });

  // Account + business
  await page.goto("/sign-up");
  await field("Name").fill("Cash Flow");
  await field("Email").fill(`o2c-${run}@test.local`);
  await field("Password").fill("correct-horse-battery");
  await page.getByRole("button", { name: "Create account" }).click();
  await field("Business name").fill("O2C Shop");
  await field("Dashboard address").fill(slug);
  await page.getByRole("button", { name: "Create organization" }).click();
  await expect(page).toHaveURL(new RegExp(`/${slug}$`));

  // A customer and a product
  await page.goto(`/${slug}/customers/new`);
  await field("Name").fill("Grace Hopper");
  await page.getByRole("button", { name: "Create customer" }).click();
  await expect(page.getByRole("heading", { name: "Grace Hopper" })).toBeVisible();

  await page.goto(`/${slug}/products/new`);
  await field("Name").fill("Notebook");
  await field("SKU").fill("NB-1");
  await field(/^Price/).fill("8.00");
  await field("Opening stock").fill("5");
  await page.getByRole("button", { name: "Create product" }).click();
  await expect(page.getByRole("heading", { name: "Notebook" })).toBeVisible();

  // Draft order from the customer page
  await page.goto(`/${slug}/customers`);
  await page.getByRole("link", { name: "Grace Hopper" }).click();
  await page.getByRole("link", { name: "New order" }).click();
  await expect(field("Customer")).toHaveValue(/.+/);
  await field("Product 1").selectOption({ label: "Notebook · NB-1 · $8.00 (5 in stock)" });
  await field("Quantity 1").fill("3");
  await expect(text("$24.00").first()).toBeVisible();
  await page.getByRole("button", { name: "Save draft order" }).click();

  // Confirm: stock goes down
  await expect(page.getByRole("heading", { name: /Order #0001/ })).toBeVisible();
  await expect(text("Draft")).toBeVisible();
  await page.getByRole("button", { name: "Confirm order" }).click();
  await expect(text("Confirmed").first()).toBeVisible();

  // Invoice
  await page.getByRole("button", { name: "Create invoice" }).click();
  await expect(page.getByRole("heading", { name: "Invoice INV-0001" })).toBeVisible();
  await expect(text("Open")).toBeVisible();

  // Partial payment
  await field(/^Amount/).fill("10");
  await page.getByRole("button", { name: "Record payment" }).click();
  await expect(text("Partially paid")).toBeVisible();
  await expect(text("$14.00").first()).toBeVisible();

  // PDF
  const pdf = await page.request.get(
    page.url().replace(/\/[^/]+\/invoices\//, "/api/v1/invoices/") + "/pdf",
  );
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect((await pdf.body()).subarray(0, 4).toString()).toBe("%PDF");

  // Pay the rest (form pre-fills the balance)
  await expect(field(/^Amount/)).toHaveValue("14.00");
  await page.getByRole("button", { name: "Record payment" }).click();
  await expect(text("Paid", true).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Record payment" })).toHaveCount(0);

  // Stock reflects the sale
  await page.goto(`/${slug}/products`);
  await expect(page.getByRole("row", { name: /Notebook/ })).toContainText("2");
});
