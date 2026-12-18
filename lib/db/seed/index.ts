// `pnpm db:seed`: upserts the shared exercise library and the default weekly template of existing users.
import { config } from "dotenv";

config({ path: [".env.local", ".env"], quiet: true });

async function main() {
  // Imported after dotenv so DATABASE_URL is set before the client is created.
  const { db } = await import("../index");
  const { seedExercises, ensureUserSetup } = await import("./run");
  const { user } = await import("../schema");

  const count = await seedExercises(db);
  console.log(`✔ ${count} exercices synchronisés`);

  const users = await db.select({ id: user.id }).from(user);
  for (const u of users) await ensureUserSetup(db, u.id);
  console.log(`✔ gabarit hebdo vérifié pour ${users.length} utilisateur(s)`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
