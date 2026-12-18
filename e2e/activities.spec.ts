import { expect, test, type Page } from "@playwright/test";
import { buildFit, type FixtureLap } from "../lib/providers/activity/fit-fixture";
import { FAKE_GARMIN_KEY } from "./fake-garmin";

// Default VMA 15 km/h. Week 51 of 2026 is cycle week 4 (1 min / 1 min at 95 % → 14.25 km/h),
// week 52 is cycle week 1 (15 s / 15 s at 105–110 % → 16.1 km/h).
function intervalsFit(start: string, workSec: number, workM: number, restM: number, reps: number) {
  const laps: FixtureLap[] = [{ durationSec: 900, distanceM: 2600, avgHr: 135, intensity: "warmup" }];
  for (let i = 0; i < reps; i++) {
    laps.push({ durationSec: workSec, distanceM: workM, avgHr: 165, intensity: "active" });
    laps.push({ durationSec: workSec, distanceM: restM, avgHr: 150, intensity: "rest" });
  }
  laps.push({ durationSec: 480, distanceM: 1300, avgHr: 130, intensity: "cooldown" });
  return Buffer.from(buildFit({ start: new Date(start), avgHr: 155, laps }));
}

/** File input of the visible import button (visited pages stay mounted but hidden). */
const fileInput = (page: Page) =>
  page.locator("label", { hasText: /Importer/ }).filter({ visible: true }).first().locator('input[type="file"]');

async function uploadOnSession(page: Page, week: string, sessionLink: RegExp, file: Buffer, name: string) {
  await page.goto(`/week?w=${week}`);
  await page.getByRole("link", { name: sessionLink }).click();
  await page.waitForURL(/\/session\/[0-9a-f-]+$/);
  await fileInput(page).setInputFiles({ name, mimeType: "application/octet-stream", buffer: file });
  await expect(page.getByText(/Réalisé \(\.FIT/)).toBeVisible();
}

test("imports .FIT runs, compares the intervals and suggests a VMA increase", async ({ page }) => {
  // 1 min reps at 15 km/h (250 m) vs a 14.25 km/h target: +5.3 %.
  await uploadOnSession(page, "2026-W51", /Course — VMA/, intervalsFit("2026-12-15T07:00:00Z", 60, 250, 110, 10), "vma1.fit");
  await expect(page.getByText("Fractions").first()).toBeVisible();
  await expect(page.getByText("+5,3 %").first()).toBeVisible();
  await expect(page.getByText("Fait", { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText("Distance : 7,", { exact: false })).toBeVisible(); // réalisé filled automatically

  // Same file again: no duplicate.
  await page.goto("/settings");
  await fileInput(page).setInputFiles({
    name: "again.fit",
    mimeType: "application/octet-stream",
    buffer: intervalsFit("2026-12-15T07:00:00Z", 60, 250, 110, 10),
  });
  await expect(page.getByText("Cette activité est déjà importée")).toBeVisible();

  // Second fast interval session → "repeatedly faster" → suggestion.
  await uploadOnSession(page, "2026-W52", /Course — VMA/, intervalsFit("2026-12-22T07:00:00Z", 15, 71, 25, 20), "vma2.fit");

  await page.goto("/");
  const card = page.getByRole("region", { name: "Suggestion de VMA" });
  await expect(card).toContainText("VMA 15,0 → 15,5 km/h");
  await card.getByRole("button", { name: "Accepter" }).click();
  await expect(page.getByText("VMA passée à 15,5 km/h")).toBeVisible();
  await page.goto("/settings");
  await expect(page.getByLabel("VMA (km/h)")).toHaveValue("15.5");
  await expect(page.getByRole("region", { name: "Suggestion de VMA" })).toHaveCount(0);
});

test("connects Garmin with a personal API key and syncs activities", async ({ page, request }) => {
  await page.goto("/settings");
  await page.getByLabel("Clé API personnelle Garmin").fill("wrong-key-123");
  await page.getByRole("button", { name: "Connecter Garmin" }).click();
  await expect(page.getByText(/Clé API Garmin refusée/)).toBeVisible();

  await page.getByLabel("Clé API personnelle Garmin").fill(FAKE_GARMIN_KEY);
  await page.getByRole("button", { name: "Connecter Garmin" }).click();
  await expect(page.getByText("Garmin connecté")).toBeVisible();
  await expect(page.getByText(/jamais synchronisé/)).toBeVisible();

  await page.getByRole("button", { name: "Synchroniser" }).click();
  await expect(page.getByText("1 activité importée, 1 rattachée à une séance")).toBeVisible();

  await page.goto("/week?w=2026-W51");
  await page.getByRole("link", { name: /Sortie longue/ }).click();
  await expect(page.getByText(/Réalisé \(Garmin/)).toBeVisible();
  await expect(page.getByText("9,60 km", { exact: true })).toBeVisible();

  // Second sync: nothing new.
  await page.goto("/settings");
  await page.getByRole("button", { name: "Synchroniser" }).click();
  await expect(page.getByText("Aucune nouvelle activité")).toBeVisible();

  // Daily cron: protected by CRON_SECRET.
  expect((await request.get("/api/cron/garmin-sync")).status()).toBe(401);
  const cron = await request.get("/api/cron/garmin-sync", { headers: { Authorization: "Bearer e2e-cron-secret" } });
  expect(cron.status()).toBe(200);
  expect(await cron.json()).toMatchObject({ users: 1, results: [{ ok: true, imported: 0 }] });
});
