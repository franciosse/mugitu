import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { getRecentActivities } from "@/lib/data/activities";
import { getHistory } from "@/lib/data/sessions";
import { getSettings } from "@/lib/data/settings";
import { formatPace, actualPaceSecPerKm } from "@/lib/domain/pace";
import { shortDateLabel, weekdayLabel } from "@/lib/domain/dates";
import { SESSION_TYPE_LABELS } from "@/lib/domain/types";
import { formatDuration } from "@/lib/format";
import { getCurrentUser } from "@/lib/session";

export const metadata = { title: "Historique" };

async function HistoryContent() {
  const user = await getCurrentUser();
  const [logs, settings, recorded] = await Promise.all([getHistory(user.id), getSettings(user.id), getRecentActivities(user.id, 15)]);
  const dateTime = new Intl.DateTimeFormat("fr-FR", { timeZone: settings.timezone, dateStyle: "medium", timeStyle: "short" });
  const dayFormat = new Intl.DateTimeFormat("fr-FR", { timeZone: settings.timezone, hour: "2-digit", minute: "2-digit" });

  return (
    <>
      <PageHeader title="Historique" subtitle={`${logs.length} séance${logs.length > 1 ? "s" : ""} réalisée${logs.length > 1 ? "s" : ""}`} />
      {logs.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-muted-foreground">
          Aucune séance enregistrée pour l&apos;instant.
        </p>
      ) : (
        <ul className="space-y-2">
          {logs.map((l) => {
            const pace = l.distanceM && l.durationSec ? actualPaceSecPerKm(l.distanceM, l.durationSec) : null;
            const counts = { easy: 0, ok: 0, hard: 0 };
            for (const f of l.feedback) counts[f.rating]++;
            return (
              <li key={l.id}>
                <Link
                  href={`/session/${l.sessionId}`}
                  className="flex min-h-16 items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 hover:bg-muted"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs uppercase tracking-wide text-muted-foreground">
                      {weekdayLabel(l.session.date)} {shortDateLabel(l.session.date)} · {dayFormat.format(l.completedAt)}
                    </span>
                    <span className="block font-semibold">{SESSION_TYPE_LABELS[l.session.sessionType]}</span>
                    <span className="block text-sm text-muted-foreground">
                      {[
                        l.rpe ? `RPE ${l.rpe}` : null,
                        l.durationSec ? formatDuration(l.durationSec) : null,
                        l.distanceM ? `${(l.distanceM / 1000).toFixed(2).replace(".", ",")} km` : null,
                        pace ? `${formatPace(pace)}/km` : null,
                        l.avgHr ? `${l.avgHr} bpm` : null,
                        l.feedback.length ? `😌 ${counts.easy} · 👌 ${counts.ok} · 🥵 ${counts.hard}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {recorded.length > 0 ? (
        <section className="mt-10">
          <h2 className="mb-3 text-lg font-semibold">Activités importées</h2>
          <ul className="space-y-2">
            {recorded.map((a) => {
              const pace = a.distanceM && a.durationSec ? actualPaceSecPerKm(a.distanceM, a.durationSec) : null;
              const body = (
                <>
                  <span className="block text-xs uppercase tracking-wide text-muted-foreground">
                    {dateTime.format(a.startAt)} · {a.provider === "garmin" ? "Garmin" : ".FIT"}
                  </span>
                  <span className="block font-medium">
                    {a.type.startsWith("running") ? "Course" : a.type} · {((a.distanceM ?? 0) / 1000).toFixed(2).replace(".", ",")} km
                    {pace ? ` · ${formatPace(pace)}/km` : ""}
                    {a.avgHr ? ` · ${a.avgHr} bpm` : ""}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {a.matchedSessionId ? "Rattachée à la séance prévue" : "Non rattachée (pas de séance de course ce jour-là)"}
                  </span>
                </>
              );
              return (
                <li key={a.id}>
                  {a.matchedSessionId ? (
                    <Link href={`/session/${a.matchedSessionId}`} className="block rounded-xl border border-border bg-card px-4 py-3 hover:bg-muted">
                      {body}
                    </Link>
                  ) : (
                    <div className="rounded-xl border border-dashed border-border px-4 py-3">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </>
  );
}

export default function HistoryPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <HistoryContent />
    </Suspense>
  );
}
