import { garminUserIds, syncGarmin } from "@/lib/data/activities";

/**
 * Daily Garmin sync (Vercel Cron, see vercel.json). Vercel sends `Authorization: Bearer $CRON_SECRET`.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const results = [];
  for (const userId of await garminUserIds()) {
    const r = await syncGarmin(userId);
    results.push({ ok: r.ok, imported: r.imported, matched: r.matched });
  }
  return Response.json({ users: results.length, results });
}
