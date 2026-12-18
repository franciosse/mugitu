// Email allowlist (ALLOWED_EMAILS, comma-separated). Pure helpers, no I/O.

export function parseAllowlist(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(/[,;\s]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isEmailAllowed(email: string | null | undefined, raw = process.env.ALLOWED_EMAILS): boolean {
  if (!email) return false;
  const list = parseAllowlist(raw);
  return list.includes(email.trim().toLowerCase());
}

/** Dev-only login without OAuth. Never active in production builds. */
export function isDevBypassEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.NODE_ENV !== "production" && env.DEV_AUTH_BYPASS === "true";
}
