import type { ParsedActivity } from "@/lib/domain/activities";

/** An activity fetched from a provider, already decoded. */
export interface ProviderActivity {
  provider: string;
  externalId: string;
  activity: ParsedActivity;
}

/**
 * Source of recorded activities (Garmin personal API, manual .FIT upload; Strava could be added later).
 * Providers only read data: they never write to the watch or the remote account.
 */
export interface ActivityProvider {
  readonly id: string;
  /** Activities recorded between two dates (YYYY-MM-DD, inclusive), skipping known ids. */
  fetchActivities(range: { startDate: string; endDate: string }, knownIds: ReadonlySet<string>): Promise<ProviderActivity[]>;
}
