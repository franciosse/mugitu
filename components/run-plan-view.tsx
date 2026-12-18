import { distanceM, formatDistance, formatPct, paceTarget, resolveTarget } from "@/lib/domain/pace";
import type { RunPlan, RunStep } from "@/lib/domain/run";
import { formatMinutes } from "@/lib/format";

function StepLine({ step, vma }: { step: RunStep; vma: number }) {
  const target = resolveTarget(vma, step.pct, step.fixedPaceSecPerKm);
  const isReps = Boolean(step.reps && step.workSec);
  const dist =
    isReps && step.kind === "intervals"
      ? step.fixedPaceSecPerKm
        ? (step.workSec! / step.fixedPaceSecPerKm) * 1000
        : distanceM(vma, (step.pct.pctMin + step.pct.pctMax) / 2, step.workSec!)
      : null;
  return (
    <li className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-semibold">{step.label}</p>
        <p className="shrink-0 text-sm text-muted-foreground">{formatMinutes(Math.round(step.durationSec / 60))}</p>
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted-foreground">Allure</dt>
        <dd className="font-mono font-semibold text-primary">{target.paceLabel}</dd>
        <dt className="text-muted-foreground">Vitesse</dt>
        <dd className="font-mono">{target.speedLabel}</dd>
        <dt className="text-muted-foreground">% VMA</dt>
        <dd className="font-mono">
          {step.fixedPaceSecPerKm ? `${Math.round(target.pctMax * 100)} % (temps visé)` : formatPct(step.pct)}
        </dd>
        {dist !== null ? (
          <>
            <dt className="text-muted-foreground">Distance / rép.</dt>
            <dd className="font-mono font-semibold">≈ {formatDistance(dist)}</dd>
          </>
        ) : null}
        {isReps ? (
          <>
            <dt className="text-muted-foreground">Récup</dt>
            <dd>
              {step.recoverSec} s — {step.recoverLabel}
              {step.recoverPct ? ` (${paceTarget(vma, step.recoverPct).paceLabel})` : ""}
            </dd>
          </>
        ) : null}
      </dl>
      {step.note ? <p className="mt-2 text-sm text-muted-foreground">{step.note}</p> : null}
    </li>
  );
}

export function RunPlanView({ plan, vma }: { plan: RunPlan; vma: number }) {
  return (
    <section aria-label={plan.title} className="space-y-3">
      <ol className="space-y-3">
        {plan.steps.map((s, i) => (
          <StepLine key={i} step={s} vma={vma} />
        ))}
      </ol>
      {plan.notes.length > 0 ? (
        <ul className="space-y-1 text-sm text-muted-foreground">
          {plan.notes.map((n) => (
            <li key={n}>• {n}</li>
          ))}
        </ul>
      ) : null}
      <p className="text-xs text-muted-foreground">Calculé pour une VMA de {vma.toString().replace(".", ",")} km/h. La montre reste la référence.</p>
    </section>
  );
}
