import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { eq } from "drizzle-orm";
import { PageHeader } from "@/components/page-header";
import { db } from "@/lib/db";
import { goalMilestones } from "@/lib/db/schema";
import { getRaceGoals } from "@/lib/data/races";
import { getLevels, getSettings } from "@/lib/data/settings";
import { addDays, getIsoWeek, mondayOfIsoWeek, todayInTimezone } from "@/lib/domain/dates";
import { DEFAULT_LEVEL } from "@/lib/domain/generator";
import { MUSCLE_UP_MILESTONES } from "@/lib/domain/progression";
import { CATEGORY_LABELS, PROGRESSION_CATEGORIES } from "@/lib/domain/types";
import { getCurrentUser } from "@/lib/session";
import { LevelStepper } from "./level-stepper";
import { MilestoneToggle } from "./milestone-toggle";
import { RaceGoals } from "./race-goals";

export const metadata = { title: "Objectifs" };

async function GoalsContent() {
  const user = await getCurrentUser();
  const settings = await getSettings(user.id);
  const today = todayInTimezone(new Date(), settings.timezone);
  const [{ levels }, achieved, races] = await Promise.all([
    getLevels(user.id),
    db.select().from(goalMilestones).where(eq(goalMilestones.userId, user.id)),
    // From last week: a race just run puts the current week in recovery.
    getRaceGoals(user.id, addDays(mondayOfIsoWeek(getIsoWeek(today)), -7)),
  ]);
  const done = new Map(achieved.map((a) => [a.key, a.achievedAt]));
  const count = MUSCLE_UP_MILESTONES.filter((m) => done.has(m.key)).length;

  return (
    <>
      <PageHeader title="Objectifs" subtitle="Courses, paliers muscle-up et niveaux de progression" />

      <RaceGoals races={races} currentWeek={getIsoWeek(today)} today={today} />

      <section className="mb-10">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-lg font-semibold">Paliers muscle-up</h2>
          <span className="text-sm text-muted-foreground">
            {count}/{MUSCLE_UP_MILESTONES.length}
          </span>
        </div>
        <div className="mb-4 h-3 overflow-hidden rounded-full bg-muted" aria-hidden>
          <div className="h-full rounded-full bg-primary" style={{ width: `${(count / MUSCLE_UP_MILESTONES.length) * 100}%` }} />
        </div>
        <ul className="space-y-2">
          {MUSCLE_UP_MILESTONES.map((m) => (
            <li key={m.key}>
              <MilestoneToggle milestoneKey={m.key} label={m.label} detail={m.detail} achieved={done.has(m.key)} />
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="mb-1 text-lg font-semibold">Niveaux par catégorie</h2>
        <p className="mb-4 text-sm text-muted-foreground">
          Ajustés automatiquement : 2 séances « trop facile » de suite → +1, 2 « trop dur » → −1. Tu peux aussi les corriger.
        </p>
        <ul className="space-y-2">
          {PROGRESSION_CATEGORIES.map((c) => (
            <li key={c} className="flex min-h-16 items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-2">
              <span className="font-medium">{CATEGORY_LABELS[c]}</span>
              <LevelStepper category={c} level={levels[c] ?? DEFAULT_LEVEL} />
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

export default function GoalsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <GoalsContent />
    </Suspense>
  );
}
