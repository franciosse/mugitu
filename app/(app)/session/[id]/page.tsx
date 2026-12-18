import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { ArrowLeft, ClipboardPen, Play, Wind } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { RunPlanView } from "@/components/run-plan-view";
import { SessionStatusBadge } from "@/components/session-status";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { ActivityReport } from "@/components/activity-report";
import { FitUpload } from "@/components/fit-upload";
import { getSessionActivities } from "@/lib/data/activities";
import { alternativesFor, getSessionDetail } from "@/lib/data/sessions";
import { getLevels, getSettings } from "@/lib/data/settings";
import { shortDateLabel, weekdayLabel } from "@/lib/domain/dates";
import { RATING_LABELS } from "@/lib/domain/progression";
import { BLOCK_LABELS, CATEGORY_LABELS, isRunSession, SESSION_TYPE_LABELS } from "@/lib/domain/types";
import { formatDuration, formatMinutes } from "@/lib/format";
import { getCurrentUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { SkipButton } from "./skip-button";
import { SwapButton } from "@/components/swap-button";

export const metadata = { title: "Séance" };

function blockParams(b: { kind: string; rounds: number; workSec: number; restSec: number; restBetweenRoundsSec: number }) {
  const parts: string[] = [];
  if (b.rounds > 1) parts.push(`${b.rounds} tours`);
  parts.push(b.restSec > 0 ? `${b.workSec} s / ${b.restSec} s` : `${b.workSec} s par mouvement`);
  if (b.rounds > 1 && b.restBetweenRoundsSec > 0) parts.push(`${formatDuration(b.restBetweenRoundsSec)} entre les tours`);
  return parts.join(" · ");
}

async function SessionContent({ params }: PageProps<"/session/[id]">) {
  const { id } = await params;
  const user = await getCurrentUser();
  const [detail, settings, { levels }, recorded] = await Promise.all([
    getSessionDetail(user.id, id),
    getSettings(user.id),
    getLevels(user.id),
    getSessionActivities(user.id, id),
  ]);
  if (!detail) notFound();

  const alternatives = alternativesFor(detail, { equipment: settings.equipment, levels });
  const ratings = new Map(detail.log?.feedback.map((f) => [f.sessionItemId, f.rating]) ?? []);
  const isRun = isRunSession(detail.sessionType);
  const hasBlocks = detail.blocks.some((b) => b.items.length > 0);
  const weekParam = `${detail.week.isoYear}-W${String(detail.week.isoWeek).padStart(2, "0")}`;

  return (
    <>
      <Link
        href={`/week?w=${weekParam}`}
        className="mb-3 inline-flex min-h-12 items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> Semaine {detail.week.isoWeek}
      </Link>
      <PageHeader
        title={SESSION_TYPE_LABELS[detail.sessionType]}
        subtitle={
          <span className="inline-block first-letter:uppercase">
            {weekdayLabel(detail.date)} {shortDateLabel(detail.date)} · ≈ {formatMinutes(detail.estimatedMin)}
          </span>
        }
        action={<SessionStatusBadge status={detail.status} optional={detail.optional} />}
      />

      <div className="mb-6 grid gap-3">
        <Link href={`/session/${detail.id}/play`} className={cn(buttonVariants({ size: "xl" }), "w-full")} prefetch={false}>
          <Play aria-hidden /> {detail.status === "done" ? "Refaire la séance" : isRun ? "Démarrer (minuteur)" : "Démarrer"}
        </Link>
        <div className="grid grid-cols-2 gap-3">
          <Link href={`/session/${detail.id}/log`} className={cn(buttonVariants({ variant: "outline", size: "touch" }), "w-full")}>
            <ClipboardPen aria-hidden /> {detail.log ? "Modifier" : isRun ? "Saisir le réalisé" : "Saisir"}
          </Link>
          {detail.status !== "done" ? <SkipButton sessionId={detail.id} skipped={detail.status === "skipped"} /> : null}
        </div>
      </div>

      {detail.log ? (
        <section className="mb-6 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm">
          <h2 className="mb-2 font-semibold">Réalisé</h2>
          <ul className="space-y-1">
            {detail.log.rpe ? <li>RPE : {detail.log.rpe}/10</li> : null}
            {detail.log.durationSec ? <li>Durée : {formatDuration(detail.log.durationSec)}</li> : null}
            {detail.log.distanceM ? <li>Distance : {(detail.log.distanceM / 1000).toFixed(2).replace(".", ",")} km</li> : null}
            {detail.log.avgHr ? <li>FC moyenne : {detail.log.avgHr} bpm</li> : null}
            {detail.log.notes ? <li className="italic">« {detail.log.notes} »</li> : null}
          </ul>
        </section>
      ) : null}

      {isRun ? (
        <div className="mb-6 space-y-3">
          {recorded.map((a) => (
            <ActivityReport
              key={a.id}
              activity={a}
              timeZone={settings.timezone}
              expectsIntervals={Boolean(detail.runPlan?.steps.some((st) => st.kind === "intervals" || st.kind === "threshold"))}
            />
          ))}
          {recorded.length === 0 ? <FitUpload sessionId={detail.id} label="Importer la course (.FIT)" /> : null}
        </div>
      ) : null}

      {detail.runPlan ? (
        <section className="mb-8">
          <h2 className="mb-3 text-lg font-semibold">{detail.runPlan.title}</h2>
          <RunPlanView plan={detail.runPlan} vma={settings.vmaKmh} />
        </section>
      ) : null}

      {hasBlocks ? (
        <div className="space-y-8">
          {detail.blocks.map((b) =>
            b.items.length === 0 ? null : (
              <section key={b.id} aria-labelledby={`block-${b.id}`}>
                <h2 id={`block-${b.id}`} className="text-lg font-semibold">
                  {BLOCK_LABELS[b.kind]}
                </h2>
                <p className="mb-3 text-sm text-muted-foreground">{blockParams(b)}</p>
                <ol className="space-y-2">
                  {b.items.map((it, idx) => (
                    <li key={it.id} className="rounded-xl border border-border bg-card p-3">
                      <div className="flex items-start gap-3">
                        <span className="mt-0.5 w-5 shrink-0 text-sm font-mono text-muted-foreground">{idx + 1}</span>
                        <div className="min-w-0 flex-1">
                          <Link href={`/exercises/${it.exercise.slug}`} className="font-medium hover:underline">
                            {it.exercise.name}
                          </Link>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            <Badge variant="secondary">{CATEGORY_LABELS[it.exercise.category]}</Badge>
                            <Badge variant="outline">Niv. {it.exercise.level}</Badge>
                            {it.exercise.unilateral ? <Badge variant="outline">Unilatéral</Badge> : null}
                            {ratings.get(it.id) ? <Badge>{RATING_LABELS[ratings.get(it.id)!]}</Badge> : null}
                          </div>
                          {b.kind === "circuit" || b.kind === "mobility" ? (
                            <ul className="mt-2 space-y-0.5 text-sm text-muted-foreground">
                              {it.exercise.cues.map((c) => (
                                <li key={c}>• {c}</li>
                              ))}
                              <li className="flex items-start gap-1">
                                <Wind className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {it.exercise.breathing}
                              </li>
                            </ul>
                          ) : null}
                        </div>
                        {alternatives[it.id]?.length ? (
                          <SwapButton itemId={it.id} currentName={it.exercise.name} alternatives={alternatives[it.id]} />
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            ),
          )}
        </div>
      ) : null}
    </>
  );
}

export default function SessionPage(props: PageProps<"/session/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SessionContent {...props} />
    </Suspense>
  );
}
