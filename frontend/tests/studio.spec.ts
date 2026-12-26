import { test, expect } from "@playwright/test";
test("invalid import and interview feedback", async ({ page: p }) => {
  await p.goto("/#Playground");
  await p.locator("input[type=file]").setInputFiles({
    name: "broken.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"nodes":[]}'),
  });
  await expect(p.getByRole("status")).toBeVisible();
  await p.getByRole("button", { name: "Interview", exact: true }).click();
  await p
    .getByPlaceholder("Discuss your trade-offs")
    .fill("Use a partition key because cost matters");
  await p.getByText("Ask for a follow-up").click();
  await expect(p.getByText(/went offline/)).toBeVisible({ timeout: 30000 });
  await p.getByText("Finish interview").click();
  await expect(p.getByText(/Evidence found/)).toBeVisible();
  await p.getByRole("button", { name: "Dashboard", exact: true }).click();
  await expect(p.getByText("Open snapshot").first()).toBeVisible();
});
test("guest review, comparison, version and export", async ({ page: p }) => {
  p.on("pageerror", (e) => console.error(e.message));
  await p.goto("/");
  const btn = (name: string) => p.getByRole("button", { name, exact: true });
  await btn("Guest").click();
  await expect(p.getByRole("dialog")).toContainText("Google sign-in");
  await btn("Close").click();
  await btn("Try Playground").click();
  await expect(p.locator(".react-flow__node")).toHaveCount(5);
  await p.waitForTimeout(750);
  await p.screenshot({ path: "../docs/editor.png" });
  await btn("Validate").click();
  await expect(p.getByText("Database bottleneck")).toBeVisible();
  await btn("Simulate").click();
  await expect(p.getByText("900", { exact: true }).first()).toBeVisible();
  await btn("Free review").click();
  await expect(p.getByText("AI reviews · Coming soon")).toBeVisible();
  await btn("Preview recommendation").click({ timeout: 40000 });
  await expect(p.getByText("Trade-off detected")).toBeVisible();
  await p.screenshot({ path: "../docs/review.png" });
  await btn("Apply change").click();
  await expect(p.getByRole("status")).toContainText("Change applied");
  await btn("Simulate").click();
  await expect(p.getByText("After", { exact: true })).toBeVisible();
  await p.getByTitle("Save", { exact: true }).click();
  await expect(p.getByRole("status")).toContainText("Saved");
  const download = p.waitForEvent("download");
  await p.getByTitle("Export JSON").click();
  await p
    .locator("input[type=file]")
    .setInputFiles(await (await download).path());
  await p.getByTitle("Switch theme").click();
  await expect(p.locator("main")).toHaveClass("dark");
});
test("drag, connect, configure, undo, inject", async ({ page: p }) => {
  await p.goto("/#Playground");
  await p.locator("select[aria-label=Templates]").selectOption("1");
  await p.waitForTimeout(600);
  await p
    .getByRole("button", { name: "Web Client", exact: true })
    .dragTo(p.locator(".react-flow__pane"), {
      targetPosition: { x: 200, y: 140 },
    });
  await expect(p.locator(".react-flow__node")).toHaveCount(4);
  await p.getByLabel("RPS", { exact: true }).fill("500");
  await p.getByTitle("Undo").click();
  await p.getByTitle("Redo").click();
  await expect(p.getByLabel("RPS", { exact: true })).toHaveValue("500");
  await p
    .locator(".react-flow__node")
    .last()
    .locator(".source")
    .dragTo(p.locator(".react-flow__node").nth(1).locator(".target"));
  await expect(p.locator(".react-flow__edge")).toHaveCount(3);
  await p.locator(".react-flow__pane").click({ position: { x: 35, y: 215 } });
  await p
    .getByRole("combobox", { name: "Failure", exact: true })
    .selectOption("outage");
  await p.getByRole("button", { name: "Simulate", exact: true }).click();
  await expect(p.locator(".failed")).toHaveCount(1);
  await expect(p.locator(".recharts-wrapper")).toBeVisible();
});
