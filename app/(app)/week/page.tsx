import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { RaceBanner } from "@/components/race-banner";
import { SessionStatusBadge } from "@/components/session-status";
import { buttonVariants } from "@/components/ui/button";
import { getSettings } from "@/lib/data/settings";
import { getRaceGoals } from "@/lib/data/races";
import { getOrCreateWeek } from "@/lib/data/weeks";
import {
  getIsoWeek,
  mondayOfIsoWeek,
  parseWeekKey,
  shiftWeek,
  shortDateLabel,
  todayInTimezone,
  weekdayLabel,
  weekKey,
} from "@/lib/domain/dates";
import { INTERVAL_FORMATS } from "@/lib/domain/run";
import { SESSION_TYPE_LABELS } from "@/lib/domain/types";
import { formatMinutes } from "@/lib/format";
import { SESSION_ICONS } from "@/lib/session-meta";
import { getCurrentUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { RegenerateWeekButton } from "./regenerate-button";

export const metadata = { title: "Semaine" };

async function WeekContent({ searchParams }: PageProps<"/week">) {
  const user = await getCurrentUser();
  const settings = await getSettings(user.id);
  const today = todayInTimezone(new Date(), settings.timezone);
  const { w } = await searchParams;
  const requested = typeof w === "string" ? parseWeekKey(w) : null;
  const isoWeek = requested ?? getIsoWeek(today);
  const week = await getOrCreateWeek(user.id, isoWeek);
  const race = week.raceGoalId ? ((await getRaceGoals(user.id)).find((r) => r.id === week.raceGoalId) ?? null) : null;

  const prev = weekKey(shiftWeek(isoWeek, -1));
  const next = weekKey(shiftWeek(isoWeek, 1));
  const monday = mondayOfIsoWeek(isoWeek);
  const sunday = week.sessions.at(-1)?.date ?? monday;
  const doneCount = week.sessions.filter((s) => s.status === "done").length;
  const mandatory = week.sessions.filter((s) => !s.optional).length;
  const cycle = week.cycleWeek as 1 | 2 | 3 | 4;

  return (
    <>
      <PageHeader
        title={`Semaine ${week.isoWeek}`}
        subtitle={`${shortDateLabel(monday)} → ${shortDateLabel(sunday)} · cycle ${cycle}/4${week.phase === "base" ? ` · VMA ${INTERVAL_FORMATS[cycle].label}` : ""}`}
      />

      <RaceBanner phase={week.phase} race={race} week={isoWeek} />

      <nav className="mb-4 flex items-center justify-between gap-2" aria-label="Changer de semaine">
        <Link href={`/week?w=${prev}`} className={buttonVariants({ variant: "outline", size: "touch" })} aria-label="Semaine précédente">
          <ChevronLeft aria-hidden /> Préc.
        </Link>
        <span className="text-sm text-muted-foreground">
          {doneCount}/{mandatory} faites
        </span>
        <Link href={`/week?w=${next}`} className={buttonVariants({ variant: "outline", size: "touch" })} aria-label="Semaine suivante">
          Suiv. <ChevronRight aria-hidden />
        </Link>
      </nav>

      <ol className="space-y-3">
        {week.sessions.map((s) => {
          const Icon = SESSION_ICONS[s.sessionType];
          const isToday = s.date === today;
          return (
            <li key={s.id}>
              <Link
                href={`/session/${s.id}`}
                className={cn(
                  "flex min-h-20 items-center gap-4 rounded-2xl border bg-card p-4 transition-colors hover:bg-muted",
                  isToday ? "border-primary ring-1 ring-primary" : "border-border",
                  s.status === "done" && "opacity-75",
                )}
              >
                <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                  <Icon className="size-6" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {weekdayLabel(s.date)} {shortDateLabel(s.date)}
                    {isToday ? " · aujourd'hui" : ""}
                  </span>
                  <span className="block truncate font-semibold">{SESSION_TYPE_LABELS[s.sessionType]}</span>
                  <span className="block text-sm text-muted-foreground">
                    {s.optional ? "Optionnel · " : ""}≈ {formatMinutes(s.estimatedMin)}
                  </span>
                </span>
                <SessionStatusBadge status={s.status} optional={s.optional} />
              </Link>
            </li>
          );
        })}
      </ol>

      {doneCount === 0 ? (
        <div className="mt-6">
          <RegenerateWeekButton weekKey={weekKey(isoWeek)} />
        </div>
      ) : null}
    </>
  );
}

export default function WeekPage(props: PageProps<"/week">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <WeekContent {...props} />
    </Suspense>
  );
}
