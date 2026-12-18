import postgres from "postgres";

export default async function globalSetup() {
  const url = process.env.E2E_DATABASE_URL ?? "postgres://postgres@127.0.0.1:5544/mugitu_e2e";
  const sql = postgres(url, { onnotice: () => {} });
  try {
    // Fresh weeks and levels for the dev user (tables may not exist yet on the very first run).
    await sql`delete from weeks where user_id = 'dev-user'`.catch(() => {});
    await sql`delete from user_goal_levels where user_id = 'dev-user'`.catch(() => {});
    await sql`delete from week_templates where user_id = 'dev-user'`.catch(() => {});
    await sql`delete from race_goals where user_id = 'dev-user'`.catch(() => {});
  } finally {
    await sql.end();
  }
}
