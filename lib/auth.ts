import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { nextCookies } from "better-auth/next-js";
import { isEmailAllowed } from "@/lib/allowlist";
import { db } from "@/lib/db";
import { account, authSession, user, verification } from "@/lib/db/schema";
import { ensureUserSetup } from "@/lib/db/seed/run";

const googleConfigured = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

export const auth = betterAuth({
  appName: "Mugitu",
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { user, session: authSession, account, verification },
  }),
  socialProviders: googleConfigured
    ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID as string,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
          prompt: "select_account",
        },
      }
    : {},
  session: {
    expiresIn: 60 * 60 * 24 * 60, // 60 days: personal app, used at the gym
    updateAge: 60 * 60 * 24,
  },
  databaseHooks: {
    user: {
      create: {
        before: async (newUser) => {
          if (!isEmailAllowed(newUser.email)) {
            throw new APIError("FORBIDDEN", { message: "Adresse e-mail non autorisée" });
          }
          return { data: newUser };
        },
        after: async (created) => {
          await ensureUserSetup(db, created.id);
        },
      },
    },
    session: {
      create: {
        before: async (session) => {
          // Defense in depth: an account removed from ALLOWED_EMAILS can no longer sign in.
          const [u] = await db.select({ email: user.email }).from(user).where(eq(user.id, session.userId));
          if (!u || !isEmailAllowed(u.email)) {
            throw new APIError("FORBIDDEN", { message: "Adresse e-mail non autorisée" });
          }
          return { data: session };
        },
      },
    },
  },
  plugins: [nextCookies()],
});

export const isGoogleConfigured = googleConfigured;
