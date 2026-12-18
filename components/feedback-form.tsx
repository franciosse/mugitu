"use client";

import { CloudOff, Save } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveSessionLog } from "@/lib/actions";
import { RATING_LABELS, type Rating } from "@/lib/domain/progression";
import { CATEGORY_LABELS } from "@/lib/domain/types";
import { enqueue } from "@/lib/offline-queue";
import { cn } from "@/lib/utils";
import type { SessionLogInput } from "@/lib/validation";

export interface RatableItem {
  itemId: string;
  name: string;
}

export interface FeedbackInitial {
  rpe?: number | null;
  notes?: string | null;
  durationSec?: number | null;
  distanceM?: number | null;
  avgHr?: number | null;
  ratings?: Record<string, Rating>;
}

const RATINGS: Rating[] = ["easy", "ok", "hard"];

function parseNum(v: string): number | null {
  const n = Number(v.replace(",", "."));
  return v.trim() === "" || !Number.isFinite(n) ? null : n;
}

export function FeedbackForm({
  sessionId,
  items,
  isRun,
  initial,
  redirectTo,
}: {
  sessionId: string;
  items: RatableItem[];
  isRun: boolean;
  initial?: FeedbackInitial;
  redirectTo?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [queued, setQueued] = useState(false);
  const [rpe, setRpe] = useState<number | null>(initial?.rpe ?? null);
  const [ratings, setRatings] = useState<Record<string, Rating>>(
    () => initial?.ratings ?? Object.fromEntries(items.map((i) => [i.itemId, "ok" as Rating])),
  );
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [durationMin, setDurationMin] = useState(initial?.durationSec ? String(Math.round(initial.durationSec / 60)) : "");
  const [distanceKm, setDistanceKm] = useState(initial?.distanceM ? String(initial.distanceM / 1000).replace(".", ",") : "");
  const [avgHr, setAvgHr] = useState(initial?.avgHr ? String(initial.avgHr) : "");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const minutes = parseNum(durationMin);
    const km = parseNum(distanceKm);
    const hr = parseNum(avgHr);
    const entry: SessionLogInput = {
      sessionId,
      rpe,
      notes: notes.trim() || null,
      durationSec: minutes !== null ? Math.round(minutes * 60) : null,
      distanceM: km !== null ? Math.round(km * 1000) : null,
      avgHr: hr !== null ? Math.round(hr) : null,
      feedback: Object.entries(ratings).map(([itemId, rating]) => ({ itemId, rating })),
      completedAt: new Date().toISOString(),
    };

    const queueIt = () => {
      enqueue(localStorage, entry);
      setQueued(true);
      toast("Hors ligne : ton retour sera envoyé au retour du réseau", { icon: <CloudOff className="size-4" /> });
    };

    start(async () => {
      if (!navigator.onLine) return queueIt();
      try {
        const res = await saveSessionLog(entry);
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        toast.success("Séance enregistrée 💪");
        for (const c of res.data.levelChanges) {
          toast(`${CATEGORY_LABELS[c.category]} : niveau ${c.from} → ${c.to}`, { description: c.reason });
        }
        router.push(redirectTo ?? `/session/${sessionId}`);
      } catch {
        queueIt();
      }
    });
  }

  if (queued) {
    return (
      <div className="space-y-4 rounded-2xl border border-border p-6 text-center">
        <CloudOff className="mx-auto size-10 text-muted-foreground" aria-hidden />
        <p className="font-semibold">Enregistré sur ce téléphone</p>
        <p className="text-sm text-muted-foreground">Il sera envoyé automatiquement dès que le réseau revient.</p>
        <Link href="/" className={cn(buttonVariants({ variant: "outline", size: "touch" }), "w-full")}>
          Retour à l&apos;accueil
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-8">
      <fieldset>
        <legend className="mb-1 text-lg font-semibold">Effort perçu (RPE)</legend>
        <p className="mb-3 text-sm text-muted-foreground">1 = très facile · 10 = maximal</p>
        <div className="grid grid-cols-5 gap-2" role="radiogroup" aria-label="RPE">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={rpe === n}
              onClick={() => setRpe(n)}
              className={cn(
                "h-14 rounded-xl border text-lg font-bold tabular-nums transition-colors",
                rpe === n ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted",
              )}
            >
              {n}
            </button>
          ))}
        </div>
      </fieldset>

      {items.length > 0 ? (
        <fieldset className="space-y-3">
          <legend className="mb-2 text-lg font-semibold">Ressenti par exercice</legend>
          {items.map((it) => (
            <div key={it.itemId} className="rounded-xl border border-border bg-card p-3">
              <p className="mb-2 font-medium">{it.name}</p>
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={it.name}>
                {RATINGS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    role="radio"
                    aria-checked={ratings[it.itemId] === r}
                    onClick={() => setRatings((prev) => ({ ...prev, [it.itemId]: r }))}
                    className={cn(
                      "h-12 rounded-lg border text-sm font-semibold transition-colors",
                      ratings[it.itemId] === r
                        ? r === "easy"
                          ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                          : r === "hard"
                            ? "border-red-400 bg-red-500/20 text-red-200"
                            : "border-primary bg-primary/20 text-foreground"
                        : "border-border hover:bg-muted",
                    )}
                  >
                    {RATING_LABELS[r]}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </fieldset>
      ) : null}

      {isRun ? (
        <fieldset className="grid grid-cols-3 gap-3">
          <legend className="mb-2 text-lg font-semibold">Réalisé</legend>
          <div className="space-y-1">
            <Label htmlFor="distance">Distance (km)</Label>
            <Input id="distance" inputMode="decimal" className="h-12 text-base" value={distanceKm} onChange={(e) => setDistanceKm(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="duration">Durée (min)</Label>
            <Input id="duration" inputMode="numeric" className="h-12 text-base" value={durationMin} onChange={(e) => setDurationMin(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="hr">FC moy.</Label>
            <Input id="hr" inputMode="numeric" className="h-12 text-base" value={avgHr} onChange={(e) => setAvgHr(e.target.value)} />
          </div>
        </fieldset>
      ) : null}

      <div className="space-y-2">
        <Label htmlFor="notes" className="text-lg font-semibold">
          Note libre
        </Label>
        <Textarea id="notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Sensations, douleurs, contexte…" />
      </div>

      <Button type="submit" size="xl" className="w-full" disabled={pending}>
        <Save aria-hidden /> {pending ? "Enregistrement…" : "Enregistrer"}
      </Button>
    </form>
  );
}
