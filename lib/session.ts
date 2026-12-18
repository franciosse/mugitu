import "server-only";
import { eq } from "drizzle-orm";
import { io } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { isDevBypassEnabled, isEmailAllowed } from "@/lib/allowlist";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { ensureUserSetup } from "@/lib/db/seed/run";

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
}

const DEV_USER_ID = "dev-user";
let devUserReady: Promise<CurrentUser> | null = null;

async function getDevUser(): Promise<CurrentUser> {
  const email = process.env.DEV_AUTH_EMAIL || "dev@localhost";
  devUserReady ??= (async () => {
    await db
      .insert(user)
      .values({ id: DEV_USER_ID, name: "Dev", email, emailVerified: true })
      .onConflictDoNothing();
    await ensureUserSetup(db, DEV_USER_ID);
    const [u] = await db.select().from(user).where(eq(user.id, DEV_USER_ID));
    return { id: u.id, name: u.name, email: u.email, image: u.image };
  })().catch((err) => {
    devUserReady = null;
    throw err;
  });
  return devUserReady;
}

/** Current signed-in, allow-listed user. Redirects to /login otherwise. */
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  // Reading headers first marks the render as request-time (required with Cache Components).
  const requestHeaders = await headers();
  // Everything after this is database I/O (postgres.js uses Math.random() to pick pooled
  // connections): keep it out of prerendering.
  await io();
  if (isDevBypassEnabled()) return getDevUser();

  const result = await auth.api.getSession({ headers: requestHeaders });
  if (!result || !isEmailAllowed(result.user.email)) redirect("/login");
  return {
    id: result.user.id,
    name: result.user.name,
    email: result.user.email,
    image: result.user.image ?? null,
  };
});

/** For Server Actions: authorizes the call and returns the user id. */
export async function requireUserId(): Promise<string> {
  return (await getCurrentUser()).id;
}
