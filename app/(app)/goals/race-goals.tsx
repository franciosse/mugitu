import { CalendarClock, Trophy } from "lucide-react";
import { PhaseBadge } from "@/components/phase-badge";
import { addDays, getIsoWeek, mondayOfIsoWeek, shortDateLabel, weekdayLabel, type IsoWeek } from "@/lib/domain/dates";
import { formatPace } from "@/lib/domain/pace";
import {
  phaseForWeek,
  preparationWeeks,
  racePaceSecPerKm,
  weeksUntil,
  type RaceGoal,
} from "@/lib/domain/periodization";
import { formatRaceTime } from "@/lib/format";
import { DeleteRaceButton } from "./delete-race-button";
import { RaceGoalForm } from "./race-goal-form";

function yearLabel(date: string) {
  return date.slice(0, 4);
}

export function RaceGoals({ races, currentWeek, today }: { races: RaceGoal[]; currentWeek: IsoWeek; today: string }) {
  const current = phaseForWeek(currentWeek, races);
  const upcoming = races.filter((r) => r.date >= today);
  return (
    <section className="mb-10">
      <div className="mb-1 flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Objectifs de course</h2>
        <PhaseBadge phase={current.phase} />
      </div>
      <p className="mb-4 text-sm text-muted-foreground">
        Sans objectif proche, le programme reste en fondation. Ajouter un objectif adapte les semaines qui le précèdent
        (spécifique, pic, affûtage, semaine de course, puis récupération).
      </p>

      {upcoming.length > 0 ? (
        <ul className="mb-4 space-y-2">
          {upcoming.map((r) => {
            const wb = weeksUntil(currentWeek, r.date);
            const prepStart = addDays(mondayOfIsoWeek(getIsoWeek(r.date)), -7 * preparationWeeks(r.distanceKm));
            const pace = racePaceSecPerKm(r);
            return (
              <li key={r.id} className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-start gap-3">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                    <Trophy className="size-5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{r.name}</p>
                    <p className="text-sm text-muted-foreground">
                      <span className="inline-block first-letter:uppercase">
                        {weekdayLabel(r.date)} {shortDateLabel(r.date)} {yearLabel(r.date)}
                      </span>{" "}
                      · {String(r.distanceKm).replace(".", ",")} km
                      {r.targetTimeSec ? ` · objectif ${formatRaceTime(r.targetTimeSec)}` : ""}
                      {pace ? ` (${formatPace(pace)}/km)` : ""}
                    </p>
                    <p className="mt-1 flex items-center gap-1 text-sm">
                      <CalendarClock className="size-4 text-muted-foreground" aria-hidden />
                      {r.date === today
                        ? "C'est aujourd'hui !"
                        : wb === 0
                          ? "Cette semaine"
                          : `Dans ${wb} semaine${wb > 1 ? "s" : ""}`}
                      {prepStart > today ? ` · préparation à partir du ${shortDateLabel(prepStart)}` : ""}
                    </p>
                  </div>
                  <DeleteRaceButton id={r.id} name={r.name} />
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      <RaceGoalForm minDate={today} />
    </section>
  );
}
