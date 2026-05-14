import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, username = "user", password = "password") {
  await page.goto("/");
  await page.fill("#username", username);
  await page.fill("#password", password);
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page.getByRole("heading", { name: "Kanban Studio" })).toBeVisible();
}

async function register(page: Page) {
  const username = `e2e_${Date.now()}_${Math.floor(Math.random() * 1e4)}`;
  await page.goto("/");
  await page.getByRole("button", { name: /create one/i }).click();
  await page.fill("#username", username);
  await page.fill("#password", "password123");
  await page.getByRole("button", { name: "Create Account" }).click();
  await expect(page.getByRole("heading", { name: "Kanban Studio" })).toBeVisible();
  return username;
}

test("loads the kanban board after login", async ({ page }) => {
  await login(page);
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
});

test("registers a new account and lands on a seeded board", async ({ page }) => {
  await register(page);
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
  await expect(page.getByRole("button", { name: /My Board/ })).toBeVisible();
});

test("adds a card to a column", async ({ page }) => {
  await register(page);
  const firstColumn = page.locator('[data-testid^="column-"]').first();
  await firstColumn.getByRole("button", { name: /add a card/i }).click();
  await firstColumn.getByPlaceholder("Card title").fill("Playwright card");
  await firstColumn.getByPlaceholder("Details").fill("Added via e2e.");
  await firstColumn.getByRole("button", { name: /add card/i }).click();
  await expect(firstColumn.getByText("Playwright card")).toBeVisible();
});

test("edits a card through the modal", async ({ page }) => {
  await register(page);
  const card = page.getByTestId("card-card-1");
  await card.getByRole("button", { name: /edit/i }).click();

  const dialog = page.getByRole("dialog", { name: /edit card/i });
  await dialog.getByLabel("Title").fill("Edited via e2e");
  await dialog.getByLabel("Priority").selectOption("high");
  await dialog.getByRole("button", { name: /save changes/i }).click();

  await expect(page.getByText("Edited via e2e")).toBeVisible();
});

test("creates and switches between boards", async ({ page }) => {
  await register(page);
  await page.getByRole("button", { name: /My Board/ }).click();
  await page.getByLabel("New board name").fill("Sprint Board");
  await page.getByRole("button", { name: "Create" }).click();

  await expect(page.getByRole("button", { name: /Sprint Board/ })).toBeVisible();
  // A freshly created board ships with three empty columns.
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(3);
});

test("adds a new column", async ({ page }) => {
  await register(page);
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
  await page.getByRole("button", { name: "Add column" }).click();
  await page.getByLabel("New column name").fill("QA");
  await page.getByRole("button", { name: "Add column" }).click();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(6);
});

test("filters cards by search text", async ({ page }) => {
  await register(page);
  await expect(page.getByText("Align roadmap themes")).toBeVisible();
  await page.getByLabel("Search cards").fill("analytics");
  await expect(page.getByText("Prototype analytics view")).toBeVisible();
  await expect(page.getByText("Align roadmap themes")).toHaveCount(0);
  await page.getByRole("button", { name: /clear filters/i }).click();
  await expect(page.getByText("Align roadmap themes")).toBeVisible();
});

test("moves a card between columns", async ({ page }) => {
  await register(page);
  const card = page.getByTestId("card-card-1");
  const targetColumn = page.getByTestId("column-col-review");
  const cardBox = await card.boundingBox();
  const columnBox = await targetColumn.boundingBox();
  if (!cardBox || !columnBox) {
    throw new Error("Unable to resolve drag coordinates.");
  }

  await page.mouse.move(
    cardBox.x + cardBox.width / 2,
    cardBox.y + cardBox.height / 2
  );
  await page.mouse.down();
  await page.mouse.move(
    columnBox.x + columnBox.width / 2,
    columnBox.y + 120,
    { steps: 12 }
  );
  await page.mouse.up();
  await expect(targetColumn.getByTestId("card-card-1")).toBeVisible();
});

test("logs out back to the sign-in screen", async ({ page }) => {
  await register(page);
  await page.getByRole("button", { name: "Logout" }).click();
  await expect(page.getByRole("button", { name: "Sign In" })).toBeVisible();
});
