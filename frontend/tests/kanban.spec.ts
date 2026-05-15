import { expect, test, type Page } from "@playwright/test";

// The board is loaded once columns render. The "Kanban Studio" heading is NOT
// a reliable signal — the login screen shows it too.
async function waitForBoard(page: Page) {
  await expect(page.locator('[data-testid^="column-"]').first()).toBeVisible();
}

async function login(page: Page, username = "user", password = "password") {
  await page.goto("/");
  await page.fill("#username", username);
  await page.fill("#password", password);
  await page.getByRole("button", { name: "Sign In" }).click();
  await waitForBoard(page);
}

async function register(page: Page) {
  const username = `e2e_${Date.now()}_${Math.floor(Math.random() * 1e4)}`;
  await page.goto("/");
  await page.getByRole("button", { name: /create one/i }).click();
  await page.fill("#username", username);
  await page.fill("#password", "password123");
  await page.getByRole("button", { name: "Create Account" }).click();
  await waitForBoard(page);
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
  // A new board ships with the same five (empty) columns as the default board.
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
  await expect(page.getByTestId("column-col-backlog")).toBeVisible();
  await expect(page.getByTestId("column-col-done")).toBeVisible();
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

// A drag that reliably trips dnd-kit's PointerSensor: press, nudge past the
// activation distance, move to the target in steps, settle, then release.
async function dragTo(
  page: Page,
  source: { x: number; y: number },
  target: { x: number; y: number }
) {
  await page.mouse.move(source.x, source.y);
  await page.mouse.down();
  await page.mouse.move(source.x + 12, source.y + 12, { steps: 4 });
  await page.mouse.move(target.x, target.y, { steps: 16 });
  await page.mouse.move(target.x, target.y, { steps: 4 });
  await page.waitForTimeout(80);
  await page.mouse.up();
}

function center(box: { x: number; y: number; width: number; height: number }) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test("reorders cards within a column", async ({ page }) => {
  await register(page);
  const column = page.getByTestId("column-col-backlog");
  const cardIdsBefore = await column
    .locator('[data-testid^="card-"]')
    .evaluateAll((nodes) => nodes.map((n) => n.getAttribute("data-testid")));
  expect(cardIdsBefore.length).toBeGreaterThanOrEqual(2);

  const firstBox = await page.getByTestId(cardIdsBefore[0]!).boundingBox();
  const secondBox = await page.getByTestId(cardIdsBefore[1]!).boundingBox();
  if (!firstBox || !secondBox) throw new Error("Unable to resolve drag coordinates.");

  // Drag the first card onto the lower half of the second card.
  await dragTo(page, center(firstBox), {
    x: secondBox.x + secondBox.width / 2,
    y: secondBox.y + secondBox.height * 0.75,
  });

  await expect(async () => {
    const cardIdsAfter = await column
      .locator('[data-testid^="card-"]')
      .evaluateAll((nodes) => nodes.map((n) => n.getAttribute("data-testid")));
    expect(cardIdsAfter[0]).toBe(cardIdsBefore[1]);
  }).toPass();
});

test("drops a card into an empty column", async ({ page }) => {
  await register(page);

  // A new board has five empty columns — ideal for testing empty-column drops.
  await page.getByRole("button", { name: /My Board/ }).click();
  await page.getByLabel("New board name").fill("Drag Board");
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page.getByRole("button", { name: /Drag Board/ })).toBeVisible();

  const backlog = page.getByTestId("column-col-backlog");
  await backlog.getByRole("button", { name: /add a card/i }).click();
  await backlog.getByPlaceholder("Card title").fill("Movable card");
  await backlog.getByRole("button", { name: /add card/i }).click();
  await expect(backlog.getByText("Movable card")).toBeVisible();

  const emptyColumn = page.getByTestId("column-col-done");
  await expect(emptyColumn.getByText(/drop a card here/i)).toBeVisible();

  const cardBox = await backlog.getByText("Movable card").boundingBox();
  const columnBox = await emptyColumn.boundingBox();
  if (!cardBox || !columnBox) throw new Error("Unable to resolve drag coordinates.");

  await dragTo(page, center(cardBox), center(columnBox));

  await expect(emptyColumn.getByText("Movable card")).toBeVisible();
  await expect(backlog.getByText("Movable card")).toHaveCount(0);
});

test("column count badge shows a plain number, not a null", async ({ page }) => {
  await register(page);
  const badge = page.getByTestId("wip-badge-col-backlog");
  await expect(badge).toBeVisible();
  await expect(badge).not.toContainText("null");
  await expect(badge).toHaveText(/^\d+$/);
});

test("AI chat replies to a message", async ({ page }) => {
  await register(page);
  await page.getByRole("button", { name: "AI Chat" }).click();

  const input = page.getByPlaceholder("Ask me anything...");
  await input.fill("How many columns are on my board?");
  await page.getByRole("button", { name: "Send" }).click();

  // The user's message shows immediately.
  await expect(page.getByTestId("chat-message-user")).toContainText(
    "How many columns are on my board?"
  );
  // The assistant reply comes back from the AI (allow time for the API call).
  await expect(page.getByTestId("chat-message-assistant")).toBeVisible({
    timeout: 30_000,
  });
});

test("logs out back to the sign-in screen", async ({ page }) => {
  await register(page);
  await page.getByRole("button", { name: "Logout" }).click();
  await expect(page.getByRole("button", { name: "Sign In" })).toBeVisible();
});
