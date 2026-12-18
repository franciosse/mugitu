import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic check only (cookie presence): real authorization happens in the Data Access Layer
 * (`getCurrentUser`) and in every Server Action.
 */
export function proxy(request: NextRequest) {
  const devBypass = process.env.NODE_ENV !== "production" && process.env.DEV_AUTH_BYPASS === "true";
  if (devBypass || getSessionCookie(request)) return NextResponse.next();
  const url = new URL("/login", request.url);
  return NextResponse.redirect(url);
}

export const config = {
  // Everything except auth endpoints, the login page, cron routes, Next internals and static/PWA files.
  matcher: [
    "/((?!api/auth|api/cron|login|_next/static|_next/image|serwist|sw\\.js|manifest\\.webmanifest|icons|icon\\.png|apple-icon\\.png|favicon\\.ico|robots\\.txt).*)",
  ],
};
