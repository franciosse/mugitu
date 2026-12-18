import { Watch } from "lucide-react";
import type { ActivityRow } from "@/lib/data/activities";
import { actualPaceSecPerKm, formatPace } from "@/lib/domain/pace";
import { formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";

const pace = (kmh: number) => `${formatPace(3600 / kmh)}/km`;
const pct = (d: number) => `${d >= 0 ? "+" : "−"}${Math.abs(d * 100).toFixed(1).replace(".", ",")} %`;

/** Planned vs actual for one recorded activity. */
export function ActivityReport({
  activity,
  timeZone,
  expectsIntervals,
}: {
  activity: ActivityRow;
  timeZone: string;
  expectsIntervals: boolean;
}) {
  const p = activity.distanceM && activity.durationSec ? actualPaceSecPerKm(activity.distanceM, activity.durationSec) : null;
  const a = activity.analysis;
  const time = new Intl.DateTimeFormat("fr-FR", { timeZone, hour: "2-digit", minute: "2-digit" }).format(activity.startAt);
  return (
    <section className="rounded-2xl border border-border bg-card p-4" aria-label="Activité enregistrée">
      <h2 className="flex items-center gap-2 font-semibold">
        <Watch className="size-5 text-primary" aria-hidden /> Réalisé ({activity.provider === "garmin" ? "Garmin" : ".FIT"}, {time})
      </h2>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted-foreground">Distance</dt>
        <dd className="font-mono">{((activity.distanceM ?? 0) / 1000).toFixed(2).replace(".", ",")} km</dd>
        <dt className="text-muted-foreground">Durée</dt>
        <dd className="font-mono">{formatDuration(activity.durationSec ?? 0)}</dd>
        {p ? (
          <>
            <dt className="text-muted-foreground">Allure moyenne</dt>
            <dd className="font-mono">{formatPace(p)}/km</dd>
          </>
        ) : null}
        {activity.avgHr ? (
          <>
            <dt className="text-muted-foreground">FC moyenne / max</dt>
            <dd className="font-mono">
              {activity.avgHr}
              {activity.maxHr ? ` / ${activity.maxHr}` : ""} bpm
            </dd>
          </>
        ) : null}
      </dl>

      {a ? (
        <div className="mt-4">
          <p className="mb-2 text-sm">
            <span className="font-semibold">{a.kind === "threshold" ? "Seuil" : "Fractions"}</span> : {a.reps.length}/{a.plannedReps} reconnues ·
            écart médian{" "}
            <span className={cn("font-mono font-semibold", a.medianDeltaPct > 0.03 ? "text-emerald-300" : a.medianDeltaPct < -0.03 ? "text-red-300" : "")}>
              {pct(a.medianDeltaPct)}
            </span>
            {a.hrDriftPct !== null ? ` · dérive FC ${pct(a.hrDriftPct)}` : ""}
          </p>
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th className="py-1 font-medium">#</th>
                <th className="py-1 font-medium">Cible</th>
                <th className="py-1 font-medium">Réel</th>
                <th className="py-1 font-medium">Écart</th>
                <th className="py-1 text-right font-medium">FC</th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {a.reps.map((r) => (
                <tr key={r.index} className="border-t border-border">
                  <td className="py-1">{r.index}</td>
                  <td className="py-1">{pace(r.targetSpeedKmh)}</td>
                  <td className="py-1">{pace(r.actualSpeedKmh)}</td>
                  <td className={cn("py-1", r.deltaPct > 0.03 ? "text-emerald-300" : r.deltaPct < -0.03 ? "text-red-300" : "")}>{pct(r.deltaPct)}</td>
                  <td className="py-1 text-right">{r.avgHr ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : expectsIntervals ? (
        <p className="mt-3 text-xs text-muted-foreground">
          Pas de comparaison fraction par fraction : lance la séance comme entraînement sur la montre ou appuie sur « Lap » à chaque
          fraction.
        </p>
      ) : null}
    </section>
  );
}
