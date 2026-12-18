import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

// postgres.js works with Neon (pooled connection string) and any local PostgreSQL.
// The client connects lazily: importing this module never opens a connection.
const globalForDb = globalThis as unknown as { pgClient?: postgres.Sql };

function createClient() {
  return postgres(process.env.DATABASE_URL ?? "", {
    // Neon's pooler (PgBouncer) does not support prepared statements.
    prepare: false,
    max: process.env.VERCEL ? 1 : 10,
    onnotice: () => {},
  });
}

const client = globalForDb.pgClient ?? createClient();
if (process.env.NODE_ENV !== "production") globalForDb.pgClient = client;

export const db = drizzle({ client, schema, casing: "snake_case" });
export type Db = typeof db;
export { schema };
