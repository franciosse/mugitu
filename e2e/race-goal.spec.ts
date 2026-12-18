import { expect, test } from "@playwright/test";

/** A Sunday about 10 weeks from now (server time), as YYYY-MM-DD. */
function futureSunday(): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 70);
  d.setUTCDate(d.getUTCDate() + ((7 - d.getUTCDay()) % 7));
  return d.toISOString().slice(0, 10);
}

function isoWeekKey(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((d.getTime() - yearStart) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

test("adding a race goal adapts the weeks, removing it restores foundation", async ({ page }) => {
  const raceDate = futureSunday();
  const raceWeek = isoWeekKey(raceDate);

  await page.goto("/goals");
  await page.getByRole("button", { name: "Ajouter un objectif de course" }).click();
  await page.getByLabel("Nom").fill("20 km test");
  await page.getByLabel("Date").fill(raceDate);
  await page.getByRole("button", { name: "20 km", exact: true }).click();
  await page.getByLabel("Temps visé (optionnel)").fill("1:45:00");
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(page.getByText("20 km test", { exact: true })).toBeVisible();
  await expect(page.getByText("objectif 1:45:00 (5:15/km)", { exact: false })).toBeVisible();

  // Race week: the race replaces the Sunday long run, Saturday is rest.
  await page.goto(`/week?w=${raceWeek}`);
  await expect(page.getByText("Semaine de course").first()).toBeVisible();
  await page.getByRole("link", { name: /Course objectif/ }).click();
  await expect(page.getByRole("heading", { name: "20 km test" })).toBeVisible();
  await expect(page.getByText("5:15/km").first()).toBeVisible();

  // Peak week (3 weeks before a 20 km): threshold on Tuesday.
  const [y, w] = raceWeek.split("-W").map(Number);
  const peak = new Date(Date.UTC(y, 0, 4 + (w - 1) * 7 - 21));
  await page.goto(`/week?w=${isoWeekKey(peak.toISOString().slice(0, 10))}`);
  await expect(page.getByText("Pic").first()).toBeVisible();

  // Remove the goal: the race week is regenerated as foundation.
  await page.goto("/goals");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Supprimer 20 km test" }).click();
  await expect(page.getByText("20 km test", { exact: true })).toHaveCount(0);
  await page.goto(`/week?w=${raceWeek}`);
  await expect(page.getByRole("link", { name: /Sortie longue/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Course objectif/ })).toHaveCount(0);
});
