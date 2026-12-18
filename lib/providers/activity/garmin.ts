// Garmin Connect Personal API (read-only access to one's own data).
// Endpoints as used by Garmin's official client (github.com/garmin/connect-personal-api-python):
//   POST /personalapitoken-service/personal-api/personal-api-key/token   (Authorization: ApiKey <key>) → JWT (text)
//   GET  /activitylist-service/activities/search/activities?start&limit&startDate&endDate
//   GET  /download-service/files/activity/{id}  → original file as ZIP (contains the .FIT)
// The JSON fields of the activity list are not documented: only the id is required here, every
// performance figure comes from the .FIT file.
import { parseFit } from "./fit";
import type { ActivityProvider, ProviderActivity } from "./types";

export const GARMIN_BASE_URL = "https://personal.connectapi.garmin.com";
const TOKEN_PATH = "/personalapitoken-service/personal-api/personal-api-key/token";
const SEARCH_PATH = "/activitylist-service/activities/search/activities";
const PAGE_SIZE = 50;
const MAX_PAGES = 6;
/** Downloads per sync: keeps a sync within the serverless time budget. */
export const MAX_DOWNLOADS_PER_SYNC = 15;

export class GarminApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }

  get isAuthError() {
    return this.status === 401 || this.status === 403;
  }
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Reads the `exp` claim of a JWT (seconds since epoch), without verifying it. */
export function jwtExpiry(token: string): number | null {
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8"));
    return typeof payload.exp === "number" ? payload.exp : null;
  } catch {
    return null;
  }
}

export interface ListedActivity {
  id: string;
  /** Activity type key when present in the listing (e.g. "running", "trail_running"). */
  typeKey: string | null;
}

/** Tolerant reading of an activity list item (field names are not documented). */
export function readListedActivity(item: unknown): ListedActivity | null {
  if (!item || typeof item !== "object") return null;
  const o = item as Record<string, unknown>;
  const rawId = o.activityId ?? o.id;
  if (typeof rawId !== "number" && typeof rawId !== "string") return null;
  const id = String(rawId);
  if (!/^\d+$/.test(id)) return null;
  const type = (o.activityType ?? o.activityTypeDTO) as Record<string, unknown> | undefined;
  const typeKey = typeof type?.typeKey === "string" ? type.typeKey : null;
  return { id, typeKey };
}

export function mightBeRunning(a: ListedActivity): boolean {
  return a.typeKey === null || a.typeKey.includes("running");
}

export class GarminPersonalClient {
  private token: { value: string; exp: number | null } | null = null;
  private readonly fetchImpl: FetchLike;
  private readonly baseUrl: string;

  constructor(
    private readonly apiKey: string,
    opts: { fetchImpl?: FetchLike; baseUrl?: string } = {},
  ) {
    this.fetchImpl = opts.fetchImpl ?? ((input, init) => fetch(input, init));
    // Same override variable as Garmin's official client (used by the e2e tests with a fake server).
    this.baseUrl = opts.baseUrl ?? process.env.GARMIN_PERSONAL_API_BASE_URL ?? GARMIN_BASE_URL;
  }

  private async check(res: Response, what: string): Promise<Response> {
    if (res.ok) return res;
    const message =
      res.status === 401 || res.status === 403
        ? "Clé API Garmin refusée (expirée ou révoquée) : crées-en une nouvelle dans Garmin Connect."
        : res.status === 429
          ? "Trop de requêtes vers Garmin : réessaie plus tard."
          : `Garmin a répondu ${res.status} (${what}).`;
    throw new GarminApiError(res.status, message);
  }

  async bearer(): Promise<string> {
    const now = Date.now() / 1000;
    if (this.token && (this.token.exp === null || this.token.exp - now > 3600)) return this.token.value;
    const res = await this.check(
      await this.fetchImpl(`${this.baseUrl}${TOKEN_PATH}`, {
        method: "POST",
        headers: { Accept: "*/*", Authorization: `ApiKey ${this.apiKey}` },
        cache: "no-store",
      }),
      "jeton",
    );
    const value = (await res.text()).trim();
    if (!value) throw new GarminApiError(500, "Jeton Garmin vide");
    this.token = { value, exp: jwtExpiry(value) };
    return value;
  }

  private async get(path: string, accept = "application/json"): Promise<Response> {
    const token = await this.bearer();
    return this.check(
      await this.fetchImpl(`${this.baseUrl}${path}`, {
        headers: { Accept: accept, Authorization: `Bearer ${token}` },
        cache: "no-store",
      }),
      path.split("/")[1] ?? path,
    );
  }

  async searchActivities(params: { startDate: string; endDate: string; start: number; limit: number }): Promise<unknown[]> {
    const q = new URLSearchParams({
      start: String(params.start),
      limit: String(params.limit),
      startDate: params.startDate,
      endDate: params.endDate,
    });
    const data = await (await this.get(`${SEARCH_PATH}?${q}`)).json();
    return Array.isArray(data) ? data : [];
  }

  async downloadOriginal(activityId: string): Promise<Uint8Array> {
    if (!/^\d+$/.test(activityId)) throw new GarminApiError(400, "Identifiant d'activité invalide");
    const res = await this.get(
      `/download-service/files/activity/${activityId}`,
      "application/zip, application/x-zip-compressed, application/octet-stream",
    );
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length === 0) throw new GarminApiError(502, "Fichier d'activité vide");
    return bytes;
  }
}

export class GarminProvider implements ActivityProvider {
  readonly id = "garmin";

  constructor(private readonly client: GarminPersonalClient) {}

  async fetchActivities(range: { startDate: string; endDate: string }, knownIds: ReadonlySet<string>): Promise<ProviderActivity[]> {
    const listed: ListedActivity[] = [];
    for (let page = 0; page < MAX_PAGES; page++) {
      const items = await this.client.searchActivities({ ...range, start: page * PAGE_SIZE, limit: PAGE_SIZE });
      listed.push(...items.map(readListedActivity).filter((a): a is ListedActivity => a !== null));
      if (items.length < PAGE_SIZE) break;
    }
    const toDownload = listed.filter((a) => !knownIds.has(a.id) && mightBeRunning(a)).slice(0, MAX_DOWNLOADS_PER_SYNC);
    const out: ProviderActivity[] = [];
    for (const a of toDownload) {
      // Non-running activities are returned too: storing them avoids downloading them again.
      out.push({ provider: this.id, externalId: a.id, activity: parseFit(await this.client.downloadOriginal(a.id)) });
    }
    return out;
  }
}
