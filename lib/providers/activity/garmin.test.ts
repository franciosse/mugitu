import { zipSync } from "fflate";
import { describe, expect, it, vi } from "vitest";
import { buildFit } from "./fit-fixture";
import { GarminApiError, GarminPersonalClient, GarminProvider, jwtExpiry, mightBeRunning, readListedActivity } from "./garmin";

function jwt(exp: number) {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none" })}.${b64({ exp })}.sig`;
}

const fit = buildFit({ start: new Date("2026-12-15T07:30:00Z"), avgHr: 140, laps: [{ durationSec: 1800, distanceM: 5000, avgHr: 140 }] });

function fakeGarmin(opts: { list?: unknown[]; tokenStatus?: number } = {}) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    if (url.endsWith("/personal-api-key/token")) {
      return new Response(opts.tokenStatus ? "nope" : `${jwt(Date.now() / 1000 + 86400)}\n`, { status: opts.tokenStatus ?? 200 });
    }
    if (url.includes("/activitylist-service/activities/search/activities")) {
      const start = Number(new URL(url).searchParams.get("start"));
      return Response.json(start === 0 ? (opts.list ?? []) : []);
    }
    if (url.includes("/download-service/files/activity/")) {
      return new Response(zipSync({ "a.fit": fit }));
    }
    return new Response("not found", { status: 404 });
  });
  return { fetchImpl, calls };
}

describe("Garmin personal API client", () => {
  it("exchanges the API key for a bearer token and reuses it", async () => {
    const { fetchImpl, calls } = fakeGarmin();
    const client = new GarminPersonalClient("my-key", { fetchImpl });
    await client.searchActivities({ startDate: "2026-12-01", endDate: "2026-12-18", start: 0, limit: 50 });
    await client.searchActivities({ startDate: "2026-12-01", endDate: "2026-12-18", start: 50, limit: 50 });
    const tokenCalls = calls.filter((c) => c.url.endsWith("/token"));
    expect(tokenCalls).toHaveLength(1);
    expect(tokenCalls[0].init).toMatchObject({ method: "POST", headers: { Authorization: "ApiKey my-key" } });
    const search = calls.find((c) => c.url.includes("search"))!;
    expect((search.init?.headers as Record<string, string>).Authorization).toMatch(/^Bearer ey/);
    expect(search.url).toContain("startDate=2026-12-01");
    expect(search.url).toContain("limit=50");
  });

  it("reports an expired or revoked key clearly", async () => {
    const { fetchImpl } = fakeGarmin({ tokenStatus: 401 });
    const client = new GarminPersonalClient("old", { fetchImpl });
    await expect(client.bearer()).rejects.toMatchObject({ status: 401, isAuthError: true });
    await expect(client.bearer()).rejects.toBeInstanceOf(GarminApiError);
  });

  it("reads list items tolerantly", () => {
    expect(readListedActivity({ activityId: 123, activityType: { typeKey: "trail_running" } })).toEqual({ id: "123", typeKey: "trail_running" });
    expect(readListedActivity({ id: "456" })).toEqual({ id: "456", typeKey: null });
    expect(readListedActivity({ activityId: "../etc" })).toBeNull();
    expect(readListedActivity(null)).toBeNull();
    expect(mightBeRunning({ id: "1", typeKey: "cycling" })).toBe(false);
    expect(mightBeRunning({ id: "1", typeKey: null })).toBe(true);
  });

  it("decodes JWT expiry", () => {
    expect(jwtExpiry(jwt(1234))).toBe(1234);
    expect(jwtExpiry("garbage")).toBeNull();
  });
});

describe("GarminProvider", () => {
  it("downloads new running activities only", async () => {
    const { fetchImpl, calls } = fakeGarmin({
      list: [
        { activityId: 1, activityType: { typeKey: "running" } },
        { activityId: 2, activityType: { typeKey: "cycling" } },
        { activityId: 3, activityType: { typeKey: "running" } },
      ],
    });
    const provider = new GarminProvider(new GarminPersonalClient("k", { fetchImpl }));
    const got = await provider.fetchActivities({ startDate: "2026-12-01", endDate: "2026-12-18" }, new Set(["3"]));
    expect(got.map((a) => a.externalId)).toEqual(["1"]);
    expect(got[0].activity).toMatchObject({ sport: "running", distanceM: 5000, avgHr: 140 });
    expect(calls.filter((c) => c.url.includes("/download-service/")).map((c) => c.url)).toEqual([
      "https://personal.connectapi.garmin.com/download-service/files/activity/1",
    ]);
  });
});
