import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { ChevronRight, History, Play, Target } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { RaceBanner } from "@/components/race-banner";
import { RunPlanView } from "@/components/run-plan-view";
import { SessionStatusBadge } from "@/components/session-status";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getSettings } from "@/lib/data/settings";
import { VmaSuggestionCard } from "@/components/vma-suggestion-card";
import { getPendingSuggestion } from "@/lib/data/activities";
import { getRaceGoals } from "@/lib/data/races";
import { getOrCreateWeek } from "@/lib/data/weeks";
import { addDays, getIsoWeek, shortDateLabel, todayInTimezone, weekdayLabel } from "@/lib/domain/dates";
import { SESSION_TYPE_LABELS, SESSION_TYPE_SHORT } from "@/lib/domain/types";
import { formatMinutes } from "@/lib/format";
import { SESSION_ICONS } from "@/lib/session-meta";
import { getCurrentUser } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata = { title: "Aujourd'hui" };

async function TodayContent() {
  const user = await getCurrentUser();
  const settings = await getSettings(user.id);
  const today = todayInTimezone(new Date(), settings.timezone);
  const week = await getOrCreateWeek(user.id, getIsoWeek(today));
  const session = week.sessions.find((s) => s.date === today);
  const suggestion = await getPendingSuggestion(user.id);
  const race = week.raceGoalId ? ((await getRaceGoals(user.id)).find((r) => r.id === week.raceGoalId) ?? null) : null;
  const tomorrowDate = addDays(today, 1);
  const tomorrowWeek = week.sessions.some((s) => s.date === tomorrowDate)
    ? week
    : await getOrCreateWeek(user.id, getIsoWeek(tomorrowDate));
  const tomorrow = tomorrowWeek.sessions.find((s) => s.date === tomorrowDate);

  const Icon = session ? SESSION_ICONS[session.sessionType] : null;
  const isRest = session?.sessionType === "REST_MOBILITY";

  return (
    <>
      <PageHeader
        title="Aujourd'hui"
        subtitle={
          <span className="inline-block first-letter:uppercase">
            {weekdayLabel(today)} {shortDateLabel(today)} · Semaine {week.isoWeek} · cycle {week.cycleWeek}/4
          </span>
        }
      />

      <RaceBanner phase={week.phase} race={race} week={getIsoWeek(today)} />

      {suggestion ? (
        <VmaSuggestionCard
          id={suggestion.id}
          currentVma={suggestion.currentVma}
          suggestedVma={suggestion.suggestedVma}
          reason={suggestion.reason}
        />
      ) : null}

      {session && Icon ? (
        <Card className="mb-6">
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
                <Icon className="size-6" aria-hidden />
              </span>
              <SessionStatusBadge status={session.status} optional={session.optional} />
            </div>
            <CardTitle className="mt-3 text-xl font-bold">{SESSION_TYPE_LABELS[session.sessionType]}</CardTitle>
            <p className="text-sm text-muted-foreground">
              {isRest ? "Repos, ou mobilité douce si l'envie est là" : `≈ ${formatMinutes(session.estimatedMin)}`}
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            {session.runPlan ? <RunPlanView plan={session.runPlan} vma={settings.vmaKmh} /> : null}
            <div className="grid gap-3">
              {session.status !== "done" ? (
                <Link
                  href={`/session/${session.id}/play`}
                  className={cn(buttonVariants({ size: "xl" }), "w-full")}
                  prefetch={false}
                >
                  <Play aria-hidden />
                  {isRest ? `Faire une séance mobilité (${formatMinutes(session.estimatedMin)})` : "Démarrer"}
                </Link>
              ) : null}
              <Link href={`/session/${session.id}`} className={cn(buttonVariants({ variant: "outline", size: "touch" }), "w-full")}>
                Voir le détail
                <ChevronRight aria-hidden />
              </Link>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="mb-6">
          <CardContent>
            <p>Pas de séance prévue aujourd&apos;hui.</p>
          </CardContent>
        </Card>
      )}

      {tomorrow ? (
        <Link
          href={`/session/${tomorrow.id}`}
          className="mb-6 flex min-h-14 items-center justify-between rounded-xl border border-border px-4 py-3 text-sm hover:bg-muted"
        >
          <span>
            <span className="text-muted-foreground">Demain : </span>
            <span className="font-medium">{SESSION_TYPE_SHORT[tomorrow.sessionType]}</span>
          </span>
          <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
        </Link>
      ) : null}

      <div className="grid grid-cols-2 gap-3">
        <Link href="/goals" className={cn(buttonVariants({ variant: "secondary", size: "touch" }), "w-full")}>
          <Target aria-hidden /> Objectifs
        </Link>
        <Link href="/history" className={cn(buttonVariants({ variant: "secondary", size: "touch" }), "w-full")}>
          <History aria-hidden /> Historique
        </Link>
      </div>
    </>
  );
}

export default function TodayPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TodayContent />
    </Suspense>
  );
}
