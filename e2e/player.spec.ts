import { expect, test, type Page } from "@playwright/test";

// Week 51 of 2026: Monday 14 Dec. Strength A starts with a 5 min warm-up (10 × 30 s, no rest),
// a 2 min breathing block, then the 3 × 5 HIIT circuit (30 s / 30 s). A 10 s transition precedes each block.

async function openMondayPlayer(page: Page) {
  await page.goto("/week?w=2026-W51");
  await page.getByRole("link", { name: /Renfo haut du corps A/ }).click();
  await page.getByRole("link", { name: /Démarrer/ }).first().click();
  await expect(page.getByTestId("player-ready")).toBeVisible();
}

const phase = (page: Page) => page.getByTestId("player-phase");
const countdown = (page: Page) => page.getByTestId("player-countdown");

test("plays a strength session: phases, pause, rest preview, finish and feedback", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-14T08:00:00+01:00") });
  await openMondayPlayer(page);

  await page.getByTestId("player-start").click();
  await expect(phase(page)).toHaveText("Prépare-toi");
  await expect(countdown(page)).toHaveText("10");
  await expect(page.getByTestId("player")).toHaveAttribute("data-phase", "transition");

  // Transition → first warm-up effort.
  await page.clock.runFor(10_000);
  await expect(phase(page)).toHaveText("Effort");
  await expect(page.getByTestId("player")).toHaveAttribute("data-phase", "work");
  await expect(countdown(page)).toHaveText("30");
  const firstExercise = (await page.getByTestId("player-exercise").textContent()) ?? "";

  await page.clock.runFor(12_000);
  await expect(countdown(page)).toHaveText("18");

  // Pause freezes the countdown.
  await page.getByTestId("player-pause").click();
  await expect(phase(page)).toHaveText("Pause");
  await page.clock.runFor(20_000);
  await expect(countdown(page)).toHaveText("18");
  await page.getByTestId("player-resume").click();
  await expect(phase(page)).toHaveText("Effort");

  // Next warm-up movement: no rest in the warm-up.
  await page.clock.runFor(18_000);
  await expect(page.getByTestId("player-exercise")).not.toHaveText(firstExercise);
  await expect(page.getByTestId("player-progress")).toContainText("Exo 2/10");

  // Big jump (like a throttled background tab): warm-up moves 2–10 (270 s) + transition (10 s)
  // + breathing (120 s) + transition (10 s) + first circuit effort (30 s) = 440 s → first rest, no drift.
  await page.clock.fastForward(440_000);
  await page.clock.runFor(200);
  await expect(page.getByTestId("player")).toHaveAttribute("data-phase", "rest");
  await expect(phase(page)).toHaveText("Repos");
  await expect(countdown(page)).toHaveText("30");
  await expect(page.getByTestId("player-next")).toContainText("Ensuite");
  await expect(page.getByTestId("player-progress")).toContainText("Tour 1/3 · Exo 1/5");

  // Rest → second circuit exercise.
  await page.clock.runFor(30_000);
  await expect(phase(page)).toHaveText("Effort");
  await expect(page.getByTestId("player-progress")).toContainText("Tour 1/3 · Exo 2/5");

  // "Suivant" skips to the next step immediately.
  await page.getByTestId("player-next-step").click();
  await expect(phase(page)).toHaveText("Repos");

  // Run to the end of the session.
  await page.clock.fastForward(60 * 60_000);
  await page.clock.runFor(200);
  await expect(page.getByTestId("player-finished")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Bravo !" })).toBeVisible();

  // End-of-session feedback.
  await page.getByRole("radio", { name: "7", exact: true }).click();
  await page.getByRole("radiogroup").nth(1).getByRole("radio", { name: "Trop facile" }).click();
  await page.getByLabel("Note libre").fill("Test e2e");
  await page.getByRole("button", { name: "Enregistrer" }).click();

  await expect(page).toHaveURL(/\/session\/[0-9a-f-]+$/);
  await expect(page.getByText("RPE : 7/10")).toBeVisible();
  await expect(page.getByText("Fait", { exact: true }).filter({ visible: true })).toBeVisible();
});

test("shows pace targets in a running session", async ({ page }) => {
  await page.goto("/week?w=2026-W51");
  await page.getByRole("link", { name: /Course — VMA/ }).click();
  await expect(page.getByRole("heading", { name: "VMA fractionnée" })).toBeVisible();
  await expect(page.getByText("Distance / rép.").first()).toBeVisible();
  await expect(page.getByText(/\/km/).first()).toBeVisible();
});
