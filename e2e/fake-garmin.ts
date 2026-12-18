// Minimal fake of the Garmin Personal API for e2e tests (same paths as the real one).
import { zipSync } from "fflate";
import { createServer, type Server } from "node:http";
import { buildFit } from "../lib/providers/activity/fit-fixture";

export const FAKE_GARMIN_PORT = 3199;
export const FAKE_GARMIN_KEY = "e2e-garmin-key";

function jwt() {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none" })}.${b64({ exp: Math.floor(Date.now() / 1000) + 86400 })}.sig`;
}

// Sunday 20 Dec 2026 (week 51): the long run, 9.6 km in 55 min.
const longRun = buildFit({
  start: new Date("2026-12-20T08:00:00Z"),
  avgHr: 142,
  laps: Array.from({ length: 10 }, (_, i) => ({ durationSec: 330, distanceM: 960, avgHr: 142 })),
});

export function startFakeGarmin(): Promise<Server> {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", `http://localhost:${FAKE_GARMIN_PORT}`);
    if (req.method === "POST" && url.pathname === "/personalapitoken-service/personal-api/personal-api-key/token") {
      if (req.headers.authorization !== `ApiKey ${FAKE_GARMIN_KEY}`) {
        res.writeHead(401).end("invalid key");
        return;
      }
      res.writeHead(200, { "content-type": "text/plain" }).end(jwt());
      return;
    }
    if (!req.headers.authorization?.startsWith("Bearer ")) {
      res.writeHead(401).end();
      return;
    }
    if (url.pathname === "/activitylist-service/activities/search/activities") {
      const list =
        url.searchParams.get("start") === "0"
          ? [
              { activityId: 501, activityType: { typeKey: "running" } },
              { activityId: 502, activityType: { typeKey: "cycling" } },
            ]
          : [];
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(list));
      return;
    }
    if (url.pathname === "/download-service/files/activity/501") {
      res.writeHead(200, { "content-type": "application/zip" }).end(Buffer.from(zipSync({ "501_ACTIVITY.fit": longRun })));
      return;
    }
    res.writeHead(404).end();
  });
  return new Promise((resolve) => server.listen(FAKE_GARMIN_PORT, "127.0.0.1", () => resolve(server)));
}
