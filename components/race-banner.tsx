import { Trophy } from "lucide-react";
import Link from "next/link";
import { PhaseBadge } from "@/components/phase-badge";
import { weeksUntil, type Phase, type RaceGoal } from "@/lib/domain/periodization";
import type { IsoWeek } from "@/lib/domain/dates";

/** Phase of the week and countdown to the race driving it. */
export function RaceBanner({ phase, race, week }: { phase: Phase; race: RaceGoal | null; week: IsoWeek }) {
  if (phase === "base" && !race) return null;
  const wb = race ? weeksUntil(week, race.date) : null;
  return (
    <Link
      href="/goals"
      className="mb-4 flex min-h-12 items-center gap-3 rounded-xl border border-border bg-card px-4 py-2 text-sm hover:bg-muted"
    >
      <Trophy className="size-5 shrink-0 text-primary" aria-hidden />
      <span className="min-w-0 flex-1 truncate">
        {race ? (
          <>
            <span className="font-medium">{race.name}</span>
            <span className="text-muted-foreground">
              {wb === null || wb < 0 ? " · terminée" : wb === 0 ? " · cette semaine" : ` · dans ${wb} sem.`}
            </span>
          </>
        ) : (
          "Objectif de course"
        )}
      </span>
      <PhaseBadge phase={phase} />
    </Link>
  );
}
