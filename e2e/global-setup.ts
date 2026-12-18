import postgres from "postgres";
import { startFakeGarmin } from "./fake-garmin";

export default async function globalSetup() {
  const url = process.env.E2E_DATABASE_URL ?? "postgres://postgres@127.0.0.1:5544/mugitu_e2e";
  const sql = postgres(url, { onnotice: () => {} });
  try {
    // Fresh data for the dev user (tables may not exist yet on the very first run).
    for (const table of [
      "weeks",
      "user_goal_levels",
      "week_templates",
      "race_goals",
      "activities",
      "activity_connections",
      "vma_suggestions",
      "user_settings",
    ]) {
      await sql`delete from ${sql(table)} where user_id = 'dev-user'`.catch(() => {});
    }
  } finally {
    await sql.end();
  }
  const garmin = await startFakeGarmin();
  return () => new Promise<void>((resolve) => garmin.close(() => resolve()));
}
